import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { detectTells, injectTrial, sealTrial } from '../core';
import type { ArmInfo, RevealMode, TrialDraft, TrialDraftItem } from '../core';
import { AnswerCache, createArm, median, readList, runArm } from '../runner';
import type { AnswerResult, Arm, ArmOptions, ArmRole } from '../runner';
import { type CliIO, UsageError, parseIntFlag, parseNumberFlag } from './io';
import { blindingRisksBlock } from './tells';
import { loadTemplate } from './template';

export const SEAL_HELP = `Usage: sugarpill seal --questions <file> --treatment <arm> --placebo <arm> [options]

Ask every question to your AI (treatment) and to a cheap plain model (placebo),
shuffle the answers, and seal them into one self-contained HTML envelope.

Arms
  cmd:<shell command>      question on stdin (and $SUGARPILL_QUESTION), answer on stdout
  <shell command>          same as cmd: when no other prefix matches
  http(s)://host/path      POST {"question": "..."}; answer from a text body or a JSON field
  openai:<model>           OpenAI-compatible chat completions (OpenAI, Ollama, vLLM, ...)
  file:<path>              precomputed answers, aligned with the questions

Required
  --questions <file>       .txt (one per line, or blocks separated by ---), .json, .jsonl
  --treatment <arm>        the AI being tested
  --placebo <arm>          the sugar pill, e.g. openai:<cheap-model>

Trial
  --title <text>           default "<treatment label> vs <placebo label>"
  --treatment-label <text> default "Your AI"
  --placebo-label <text>   default: the model name for openai arms, else "Sugar pill"
  --treatment-cost <n>     cost of one answer (for the cost comparison)
  --placebo-cost <n>
  --currency <code>        default USD
  --predict <n>            your sealed prediction: on how many questions will your AI win?
  --reveal <mode>          immediate (voters see the answer key after voting, default)
                           creator (results stay sealed until you share a reveal code)

Per-arm options (replace <arm> with treatment or placebo)
  --<arm>-field <path>         JSON field holding the answer for http arms, e.g. data.answer
  --<arm>-base-url <url>       openai arms; default $OPENAI_BASE_URL or https://api.openai.com/v1
  --<arm>-api-key-env <NAME>   openai arms; env var holding the key (default OPENAI_API_KEY)
  --<arm>-system <text>        openai arms; system prompt (default none)

Running
  --out <file.html>        default sugarpill-<title>.html
  --json <file.json>       also write the sealed trial as JSON
  --concurrency <n>        calls in flight per arm (default 4)
  --timeout <seconds>      per call (default 120)
  --retries <n>            extra attempts per question (default 2)
  --no-cache               ignore cached answers in .sugarpill/cache (fresh answers are still saved)
  --skip-failed            drop questions that failed instead of aborting
  -h, --help
`;

const ROLES: ArmRole[] = ['treatment', 'placebo'];

const OPTIONS = {
  questions: { type: 'string' },
  treatment: { type: 'string' },
  placebo: { type: 'string' },
  title: { type: 'string' },
  'treatment-label': { type: 'string' },
  'placebo-label': { type: 'string' },
  'treatment-cost': { type: 'string' },
  'placebo-cost': { type: 'string' },
  currency: { type: 'string' },
  predict: { type: 'string' },
  reveal: { type: 'string' },
  out: { type: 'string', short: 'o' },
  json: { type: 'string' },
  concurrency: { type: 'string' },
  timeout: { type: 'string' },
  retries: { type: 'string' },
  'no-cache': { type: 'boolean' },
  'skip-failed': { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  'treatment-field': { type: 'string' },
  'treatment-base-url': { type: 'string' },
  'treatment-api-key-env': { type: 'string' },
  'treatment-system': { type: 'string' },
  'placebo-field': { type: 'string' },
  'placebo-base-url': { type: 'string' },
  'placebo-api-key-env': { type: 'string' },
  'placebo-system': { type: 'string' },
} as const;

export async function sealCommand(argv: string[], io: CliIO): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: false, strict: true });
  } catch (err) {
    throw new UsageError((err as Error).message);
  }
  const v = parsed.values;
  if (v.help) {
    io.stdout(SEAL_HELP);
    return 0;
  }
  for (const name of ['questions', 'treatment', 'placebo'] as const) {
    if (!v[name]?.trim()) throw new UsageError(`--${name} is required (see sugarpill seal --help)`);
  }
  const reveal = (v.reveal ?? 'immediate') as RevealMode;
  if (reveal !== 'immediate' && reveal !== 'creator') throw new UsageError('--reveal must be immediate or creator');
  const concurrency = parseIntFlag('concurrency', v.concurrency, 1) ?? 4;
  const timeoutSec = parseNumberFlag('timeout', v.timeout, { min: 0, exclusive: true }) ?? 120;
  const retries = parseIntFlag('retries', v.retries, 0) ?? 2;
  let prediction = parseIntFlag('predict', v.predict, 0);
  const costs = {
    treatment: parseNumberFlag('treatment-cost', v['treatment-cost'], { min: 0 }),
    placebo: parseNumberFlag('placebo-cost', v['placebo-cost'], { min: 0 }),
  };
  const currency = v.currency?.trim() || 'USD';

  const questionsPath = resolve(io.cwd, v.questions!);
  const questions = await readList(questionsPath, 'question');
  const emptyAt = questions.findIndex((q) => !q.trim());
  if (emptyAt >= 0) throw new Error(`Question ${emptyAt + 1} in ${v.questions} is empty`);
  if (questions.length < 2) throw new Error(`Need at least 2 questions, found ${questions.length}`);
  if (prediction !== undefined && prediction > questions.length) {
    throw new UsageError(`--predict ${prediction} is more than the ${questions.length} questions`);
  }

  const arms = {} as Record<ArmRole, Arm>;
  for (const role of ROLES) {
    const options: ArmOptions = {
      field: v[`${role}-field`],
      baseUrl: v[`${role}-base-url`],
      apiKeyEnv: v[`${role}-api-key-env`],
      system: v[`${role}-system`],
    };
    arms[role] = await createArm({ spec: v[role]!, role, options, env: io.env, cwd: io.cwd, questionCount: questions.length });
  }
  const labels: Record<ArmRole, string> = {
    treatment: v['treatment-label']?.trim() || 'Your AI',
    placebo: v['placebo-label']?.trim() || arms.placebo.defaultLabel || 'Sugar pill',
  };
  const title = v.title?.trim() || `${labels.treatment} vs ${labels.placebo}`;

  io.stderr(`Asking ${questions.length} questions to ${labels.treatment} and ${labels.placebo}…\n`);
  const cache = new AnswerCache(resolve(io.cwd, '.sugarpill', 'cache'), !v['no-cache']);
  const progress = makeProgress(io, questions.length, labels);
  const [treatmentResults, placeboResults] = await Promise.all(
    ROLES.map((role) =>
      runArm(arms[role], questions, {
        concurrency,
        timeoutMs: Math.round(timeoutSec * 1000),
        retries,
        retryDelayMs: io.retryDelayMs,
        cache,
        onProgress: (done) => progress(role, done),
      }),
    ),
  );
  progress.end();
  const results: Record<ArmRole, AnswerResult[]> = { treatment: treatmentResults!, placebo: placeboResults! };
  for (const role of ROLES) io.stderr(summarizeArm(labels[role], arms[role], results[role]));

  const failed = questions
    .map((question, i) => ({ question, i, errors: ROLES.flatMap((role) => failureOf(results[role][i], labels[role])) }))
    .filter((f) => f.errors.length > 0);
  if (failed.length > 0) {
    const lines = failed.map((f) => `  ${f.i + 1}. ${clip(f.question, 60)}\n${f.errors.map((e) => `       ${e}`).join('\n')}`);
    if (!v['skip-failed']) {
      throw new Error(
        `${failed.length} of ${questions.length} questions failed:\n${lines.join('\n')}\n` +
          `Successful answers are cached; rerun to retry, or pass --skip-failed to drop these questions.`,
      );
    }
    io.stderr(`Skipping ${failed.length} failed question${failed.length === 1 ? '' : 's'}:\n${lines.join('\n')}\n`);
  }
  const failedSet = new Set(failed.map((f) => f.i));
  const items: TrialDraftItem[] = [];
  questions.forEach((question, i) => {
    if (failedSet.has(i)) return;
    const t = results.treatment[i];
    const p = results.placebo[i];
    if (t?.ok && p?.ok) items.push({ question, treatment: t.answer, placebo: p.answer });
  });
  if (items.length < 2) throw new Error(`Only ${items.length} question${items.length === 1 ? '' : 's'} left after skipping failures; need at least 2`);
  if (prediction !== undefined && prediction > items.length) {
    io.stderr(`Note: --predict ${prediction} lowered to ${items.length} because failed questions were dropped.\n`);
    prediction = items.length;
  }

  const draft: TrialDraft = {
    title,
    treatment: armInfo(labels.treatment, arms.treatment, results.treatment, costs.treatment, failedSet),
    placebo: armInfo(labels.placebo, arms.placebo, results.placebo, costs.placebo, failedSet),
    currency,
    reveal,
    items,
  };
  if (prediction !== undefined) draft.prediction = prediction;

  // Style differences can unblind voters; warn before sealing, never fail.
  const risks = blindingRisksBlock(detectTells(items), labels.treatment, labels.placebo);
  if (risks.length > 0) io.stderr(`\n${risks.join('\n')}\n`);

  const template = await loadTemplate(io.env, io.cwd);
  const { trial, revealCode } = await sealTrial(draft);
  const html = injectTrial(template, trial);
  const outPath = resolve(io.cwd, v.out?.trim() || `sugarpill-${slugify(title) || trial.id}.html`);
  await writeOut(outPath, html);
  let jsonPath: string | undefined;
  if (v.json?.trim()) {
    jsonPath = resolve(io.cwd, v.json.trim());
    await writeOut(jsonPath, `${JSON.stringify(trial, null, 2)}\n`);
  }

  const shown = (p: string) => {
    const rel = relative(io.cwd, p);
    return rel && !rel.startsWith('..') ? rel : p;
  };
  const out: string[] = [];
  out.push(`\n💊🍬 Sealed ${items.length} questions.\n`);
  out.push(`  Trial        ${trial.title}`);
  out.push(`  Fingerprint  ${trial.fingerprint.slice(0, 8)}`);
  out.push(`  Envelope     ${shown(outPath)}`);
  if (jsonPath) out.push(`  JSON         ${shown(jsonPath)}`);
  if (revealCode) {
    out.push(`  Reveal code  ${revealCode}`);
    out.push(`               ↑ save this now: it is not stored anywhere, and results stay sealed without it.`);
  }
  out.push('');
  out.push('Next');
  out.push(`  1. Send ${shown(outPath)} to people who use this AI. You have seen the answers, so don't vote yourself.`);
  out.push('  2. They open it in a browser, pick the answer they would actually use, and send back their ballot line (it starts with SP).');
  out.push(
    `  3. Save the ballot lines (or the whole chat) to a file and run:\n       sugarpill tally ${shown(outPath)} ballots.txt${revealCode ? ' --code <reveal code>' : ''}\n     or open the envelope and use its Tally screen.`,
  );
  io.stdout(`${out.join('\n')}\n`);
  return 0;
}

function armInfo(
  label: string,
  arm: Arm,
  results: AnswerResult[],
  cost: number | undefined,
  failed: Set<number>,
): ArmInfo {
  const info: ArmInfo = { label, source: arm.source };
  if (cost !== undefined) info.costPerAnswer = cost;
  const latencies = results.flatMap((r, i) => (r.ok && !failed.has(i) && typeof r.latencyMs === 'number' ? [r.latencyMs] : []));
  const med = arm.live ? median(latencies) : undefined;
  if (med !== undefined) info.medianLatencyMs = med;
  return info;
}

function failureOf(result: AnswerResult | undefined, label: string): string[] {
  if (!result) return [`${label}: no answer`];
  if (result.ok) return [];
  return [`${label}: ${result.error}${result.attempts > 1 ? ` (after ${result.attempts} attempts)` : ''}`];
}

function summarizeArm(label: string, arm: Arm, results: AnswerResult[]): string {
  const ok = results.filter((r) => r.ok) as Extract<AnswerResult, { ok: true }>[];
  const cached = ok.filter((r) => r.cached).length;
  const failed = results.length - ok.length;
  const med = arm.live ? median(ok.flatMap((r) => (typeof r.latencyMs === 'number' ? [r.latencyMs] : []))) : undefined;
  const parts = [`${ok.length} answers`];
  if (cached) parts.push(`${cached} cached`);
  if (failed) parts.push(`${failed} failed`);
  if (med !== undefined) parts.push(`median ${(med / 1000).toFixed(1)}s`);
  return `  ${failed ? '✗' : '✓'} ${label} (${arm.source}): ${parts.join(', ')}\n`;
}

function makeProgress(io: CliIO, total: number, labels: Record<ArmRole, string>) {
  const done: Record<ArmRole, number> = { treatment: 0, placebo: 0 };
  let drawn = false;
  const update = (role: ArmRole, n: number) => {
    done[role] = n;
    if (!io.stderrIsTTY) return;
    drawn = true;
    io.stderr(`\r  ${labels.treatment} ${done.treatment}/${total} · ${labels.placebo} ${done.placebo}/${total}   `);
  };
  return Object.assign(update, {
    end: () => {
      if (drawn) io.stderr('\r\x1b[2K');
    },
  });
}

async function writeOut(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content, 'utf8');
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

function clip(text: string, max: number): string {
  const one = text.replace(/\s+/g, ' ').trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}
