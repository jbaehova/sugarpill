import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  AGREEMENT_MIN_ITEMS,
  TRUST_KAPPA,
  TRUST_RATE,
  combineJudgeReadings,
  encodeBallot,
  judgeAgreement,
  judgePrompt,
  parseBallots,
  parseJudgeReply,
  replyToChoice,
  tally,
  verifyTrial,
} from '../core';
import type { AgreementResult, Ballot, JudgeReply, Trial, TrialResult, Verdict } from '../core';
import { randomBase32 } from '../core/util';
import { AnswerCache, createArm, median, runArm } from '../runner';
import type { AnswerResult } from '../runner';
import { type CliIO, UsageError, parseIntFlag, parseNumberFlag, readText } from './io';
import { formatReport, summarizeRejected } from './report';
import { loadTrial, unsealWithCode } from './tally';

const MAX_RUNS = 100;

export const JUDGE_HELP = `Usage: sugarpill judge <envelope.html | trial.json> --judge <arm> [options]

Let a model vote on a sealed trial like one more voter, and check it against people.
Every question is read twice, with the answers in both orders. A pick only counts when
the judge makes the same pick both times (model judges tend to favour a position).

Judge arm
  --judge <arm>                 cmd:<shell command>, <shell command>, http(s)://host/path or openai:<model>
                                (the judge prompt is sent where a question would go; file: is not accepted)
  --judge-field <path>          JSON field holding the reply for http arms, e.g. data.answer
  --judge-base-url <url>        openai arms; default $OPENAI_BASE_URL or https://api.openai.com/v1
  --judge-api-key-env <NAME>    openai arms; env var holding the key (default OPENAI_API_KEY)
  --judge-system <text>         openai arms; system prompt (default none)

Options
  --humans <file>               human ballot lines to compare the judge with (repeatable;
                                extra files after the trial file are read as human ballots too)
  --code <reveal code>          required for trials sealed with --reveal creator
  --runs <n>                    judge every question n times, one judge ballot per run (default 1)
  --out <file>                  write the judge's ballot lines (SP1.…) to a file, one per line
  --json                        print { result, consistency, agreement, ballots } as JSON
  --concurrency <n>             calls in flight (default 4)
  --timeout <seconds>           per call (default 120)
  --retries <n>                 extra attempts per call (default 2)
  --no-cache                    ignore cached replies in .sugarpill/cache (fresh replies are still saved)
  -h, --help

CI gates
  --require treatment           the judge must find that your AI beats the sugar pill
  --require not-placebo         the judge must not find that the sugar pill wins
  --min-agreement <0..1>        with --humans: the judge must match the human majority on at
                                least this share of questions, e.g. 0.8

Exit codes
  0  done; every gate passed
  1  error (unreadable file, wrong reveal code, the judge gave no usable reply, ...)
  2  usage error
  3  --require failed
  4  the judge is not trustworthy: agreement is below --min-agreement, or --require is used
     with --humans and the judge is not at the trust level (at least ${AGREEMENT_MIN_ITEMS} questions,
     ${pct(TRUST_RATE)} agreement and kappa ${TRUST_KAPPA.toFixed(2)}). 4 wins when 3 also applies.
`;

const OPTIONS = {
  judge: { type: 'string' },
  'judge-field': { type: 'string' },
  'judge-base-url': { type: 'string' },
  'judge-api-key-env': { type: 'string' },
  'judge-system': { type: 'string' },
  humans: { type: 'string', multiple: true },
  code: { type: 'string' },
  runs: { type: 'string' },
  out: { type: 'string', short: 'o' },
  json: { type: 'boolean' },
  require: { type: 'string' },
  'min-agreement': { type: 'string' },
  concurrency: { type: 'string' },
  timeout: { type: 'string' },
  retries: { type: 'string' },
  'no-cache': { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
} as const;

type Requirement = 'treatment' | 'not-placebo';

/** Position-consistency counts over every (question, run). consistent + inconsistent + failed = items × runs. */
export interface JudgeConsistency {
  items: number;
  runs: number;
  /** Same pick in both orders: the pick counts. */
  consistent: number;
  /** Different picks in the two orders: skipped. */
  inconsistent: number;
  /** A reading errored or had no verdict: skipped. */
  failed: number;
  /** Inconsistent questions where the judge picked the same position both times (answer 1 / answer 2). */
  positionBias: { first: number; second: number };
  /** Calls that failed after retries. */
  callErrors: number;
  /** Replies without a 1 / 2 / BOTH / NEITHER verdict. */
  unreadable: number;
}

export async function judgeCommand(argv: string[], io: CliIO): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  } catch (err) {
    throw new UsageError((err as Error).message);
  }
  const { values: v, positionals } = parsed;
  if (v.help) {
    io.stdout(JUDGE_HELP);
    return 0;
  }

  const [trialFile, ...extraHumanFiles] = positionals;
  if (!trialFile) throw new UsageError('Missing the envelope (.html) or trial (.json) file (see sugarpill judge --help)');
  const spec = v.judge?.trim();
  if (!spec) throw new UsageError('--judge is required (see sugarpill judge --help)');
  if (/^file:/i.test(spec)) {
    throw new UsageError('--judge file:… is not accepted: a judge has to read each pair of answers. Use cmd:, http(s):// or openai:');
  }
  const requirement = v.require?.trim();
  if (requirement !== undefined && requirement !== 'treatment' && requirement !== 'not-placebo') {
    throw new UsageError('--require must be treatment or not-placebo');
  }
  const minAgreement = parseNumberFlag('min-agreement', v['min-agreement'], { min: 0 });
  if (minAgreement !== undefined && minAgreement > 1) throw new UsageError('--min-agreement must be between 0 and 1, e.g. 0.8');
  const humanFiles = [...(v.humans ?? []), ...extraHumanFiles];
  if (minAgreement !== undefined && humanFiles.length === 0) {
    throw new UsageError('--min-agreement needs human ballots to compare with: pass --humans <file>');
  }
  const runs = parseIntFlag('runs', v.runs, 1) ?? 1;
  if (runs > MAX_RUNS) throw new UsageError(`--runs must be at most ${MAX_RUNS}`);
  const concurrency = parseIntFlag('concurrency', v.concurrency, 1) ?? 4;
  const timeoutSec = parseNumberFlag('timeout', v.timeout, { min: 0, exclusive: true }) ?? 120;
  const retries = parseIntFlag('retries', v.retries, 0) ?? 2;

  // Everything that can fail cheaply happens before the first judge call.
  const trial = await loadTrial(resolve(io.cwd, trialFile));
  if (!(await verifyTrial(trial))) {
    io.stderr('⚠️  This trial does not match its fingerprint: the file was edited after it was sealed.\n');
  }
  const humanText =
    humanFiles.length > 0
      ? (await Promise.all(humanFiles.map((f) => readText(resolve(io.cwd, f), 'Ballot file')))).join('\n')
      : undefined;
  const mapping = await unsealWithCode(trial, v.code);
  const n = trial.items.length;
  const fp = trial.fingerprint.slice(0, 6);
  const arm = await createArm({
    spec,
    role: 'judge',
    options: { field: v['judge-field'], baseUrl: v['judge-base-url'], apiKeyEnv: v['judge-api-key-env'], system: v['judge-system'] },
    env: io.env,
    cwd: io.cwd,
    questionCount: 2 * n,
  });

  // Readings 0..n-1 show A first, n..2n-1 show B first.
  const prompts = [
    ...trial.items.map((item) => judgePrompt(item.question, item.answers.A, item.answers.B)),
    ...trial.items.map((item) => judgePrompt(item.question, item.answers.B, item.answers.A)),
  ];
  io.stderr(`Judging ${n} questions in both orders${runs > 1 ? ` × ${runs} runs` : ''} with ${arm.source}…\n`);
  const cache = new AnswerCache(resolve(io.cwd, '.sugarpill', 'cache'), !v['no-cache']);
  const progress = makeProgress(io, prompts.length * runs);
  const perRun: AnswerResult[][] = [];
  for (let r = 0; r < runs; r++) {
    // Each run has its own cache entries (the key also holds the full prompt), so reruns stay independent.
    const runArmInstance = { ...arm, identity: `${arm.identity}\njudge run ${r + 1}` };
    perRun.push(
      await runArm(runArmInstance, prompts, {
        concurrency,
        timeoutMs: Math.round(timeoutSec * 1000),
        retries,
        retryDelayMs: io.retryDelayMs,
        cache,
        onProgress: (done) => progress(r * prompts.length + done),
      }),
    );
  }
  progress.end();

  const { ballots, consistency, firstError, sampleReply } = readBallots(trial, perRun, fp);
  const readings = 2 * n * runs;
  if (consistency.callErrors + consistency.unreadable === readings) {
    if (consistency.callErrors > 0) throw new Error(`The judge failed on every call (${arm.source}): ${firstError}`);
    throw new Error(
      `None of the judge's ${readings} replies ended with a verdict (1, 2, BOTH or NEITHER). ` +
        `First reply: "${clip(sampleReply ?? '', 120)}"`,
    );
  }
  io.stderr(summarizeCalls(arm.source, arm.live, perRun.flat()));
  if (consistency.callErrors > 0) {
    io.stderr(`  ✗ ${plural(consistency.callErrors, 'judge call')} failed (first error: ${firstError}); those questions are skipped.\n`);
  }
  if (consistency.unreadable > 0) {
    io.stderr(`  ⚠️  ${plural(consistency.unreadable, 'reply', 'replies')} had no 1 / 2 / BOTH / NEITHER verdict; those questions are skipped.\n`);
  }

  const result = tally(trial, mapping, ballots);
  let agreement: AgreementResult | undefined;
  let humans: ReturnType<typeof parseBallots> | undefined;
  if (humanText !== undefined) {
    humans = parseBallots(humanText, { fp, itemCount: n });
    agreement = judgeAgreement(trial, mapping, humans.ballots, ballots);
  }
  const codes = ballots.map(encodeBallot);

  if (v.json) {
    io.stdout(`${JSON.stringify({ result, consistency, ...(agreement ? { agreement } : {}), ballots: codes }, null, 2)}\n`);
  } else {
    const parts = [
      judgeHeader(arm.source, consistency),
      formatReport(trial, result, { rejected: [], duplicates: 0 }, { judge: true }),
    ];
    if (agreement && humans) parts.push(agreementSection(agreement, humans));
    io.stdout(parts.join('\n'));
  }
  if (humans && humans.ballots.length === 0) {
    io.stderr(`No valid human ballots for this trial (fingerprint ${fp}) were found.\n`);
  }

  if (v.out?.trim()) {
    const outPath = resolve(io.cwd, v.out.trim());
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, `${codes.join('\n')}\n`, 'utf8');
    io.stderr(`Wrote ${plural(codes.length, 'judge ballot line')} to ${shown(io.cwd, outPath)}\n`);
  }

  return gate(io, result, agreement, requirement as Requirement | undefined, minAgreement);
}

/** Turn the raw replies of every run into one judge ballot per run, counting position consistency. */
function readBallots(
  trial: Trial,
  perRun: AnswerResult[][],
  fp: string,
): { ballots: Ballot[]; consistency: JudgeConsistency; firstError?: string; sampleReply?: string } {
  const n = trial.items.length;
  const consistency: JudgeConsistency = {
    items: n,
    runs: perRun.length,
    consistent: 0,
    inconsistent: 0,
    failed: 0,
    positionBias: { first: 0, second: 0 },
    callErrors: 0,
    unreadable: 0,
  };
  let firstError: string | undefined;
  let sampleReply: string | undefined;
  const read = (res: AnswerResult | undefined): JudgeReply | null => {
    if (!res?.ok) {
      consistency.callErrors++;
      firstError ??= res ? res.error : 'no reply';
      return null;
    }
    sampleReply ??= res.answer;
    const reply = parseJudgeReply(res.answer);
    if (reply === null) consistency.unreadable++;
    return reply;
  };
  const used = new Set<string>();
  const ballots = perRun.map((results): Ballot => {
    const aFirst = trial.items.map((_, i) => read(results[i]));
    const bFirst = trial.items.map((_, i) => read(results[n + i]));
    const combined = combineJudgeReadings(
      aFirst.map((reply) => replyToChoice(reply, 'A')),
      bFirst.map((reply) => replyToChoice(reply, 'B')),
    );
    consistency.consistent += combined.consistent;
    consistency.inconsistent += combined.inconsistent;
    consistency.failed += combined.failed;
    combined.choices.forEach((choice, i) => {
      const a = aFirst[i];
      const b = bFirst[i];
      if (choice !== null || a == null || b == null) return;
      if (a === 'first' && b === 'first') consistency.positionBias.first++;
      else if (a === 'second' && b === 'second') consistency.positionBias.second++;
    });
    return { version: 1, fp, voter: newJudgeVoter(used), choices: combined.choices };
  });
  return { ballots, consistency, firstError, sampleReply };
}

/** Judge voter ids: "j" + 3 random base32 chars, unique within this command. */
function newJudgeVoter(used: Set<string>): string {
  for (;;) {
    const id = `j${randomBase32(3)}`;
    if (!used.has(id)) {
      used.add(id);
      return id;
    }
  }
}

function judgeHeader(source: string, c: JudgeConsistency): string {
  const lines: string[] = [];
  lines.push(`⚖️  Model judge · ${source} · ${plural(c.runs, 'run')}`);
  const scope = `${plural(c.items, 'question')}${c.runs > 1 ? ` × ${c.runs} runs` : ''}, each read in both orders`;
  lines.push(`   Position check  ${c.consistent} consistent · ${c.inconsistent} inconsistent · ${c.failed} failed   (${scope})`);
  if (c.inconsistent > 0) {
    const bias = c.positionBias;
    const detail =
      bias.first + bias.second > 0
        ? ` (${[bias.first ? `${bias.first}× it took whichever answer came first` : '', bias.second ? `${bias.second}× whichever came second` : '']
            .filter(Boolean)
            .join(', ')})`
        : '';
    lines.push(`   Inconsistent: the pick changed when the answers swapped places${detail}; those count as skipped.`);
  }
  if (c.failed > 0) lines.push('   Failed: a call errored or the reply had no verdict; those count as skipped.');
  const judged = c.consistent + c.inconsistent;
  if (judged > 0 && c.inconsistent > c.consistent) {
    lines.push('   ⚠️  The judge mostly chose by position, not by content: its picks say little. Try a stronger judge model.');
  }
  return `${lines.join('\n')}\n`;
}

function agreementSection(a: AgreementResult, humans: ReturnType<typeof parseBallots>): string {
  const lines: string[] = [];
  lines.push(`Judge vs humans  (${plural(humans.ballots.length, 'human ballot')})`);
  const rows: [string, string][] = [
    ['Questions', `${a.items} with a clear human majority and a judge pick`],
    ['Agreement', a.rate === null ? '—' : `${pct(a.rate)}   (${a.agree} of ${a.items} questions match the human majority)`],
    [
      'Kappa',
      a.kappa !== null
        ? `${a.kappa.toFixed(2)}   (agreement beyond chance: 1 = perfect, 0 = chance)`
        : a.items > 0
          ? '—   (undefined: every question got the same kind of answer)'
          : '—',
    ],
    ['Votes', a.voteRate === null ? '—' : `${pct(a.voteRate)} of individual human votes match the judge`],
    ['Status', statusText(a)],
  ];
  for (const [k, value] of rows) lines.push(`  ${k.padEnd(9)}  ${value}`);
  const ignored = summarizeRejected(humans.rejected);
  if (ignored || humans.duplicates > 0) {
    const notes: string[] = [];
    if (ignored) notes.push(ignored);
    if (humans.duplicates > 0) notes.push(`${plural(humans.duplicates, 'duplicate paste')} counted once`);
    lines.push(`  ${notes.join(' · ')}`);
  }
  return `${lines.join('\n')}\n`;
}

function statusText(a: AgreementResult): string {
  switch (a.status) {
    case 'trust':
      return '✅ trust: safe to use this judge for this kind of question';
    case 'weak':
      return `⚠️  weak: don't rely on it yet (trust needs ${pct(TRUST_RATE)} agreement and kappa ${TRUST_KAPPA.toFixed(2)})`;
    case 'too-few':
    default:
      return `⏳ too few: don't rely on it yet (${a.items} of the ${AGREEMENT_MIN_ITEMS} questions needed have a clear human majority and a judge pick)`;
  }
}

/** CI gates. Returns the exit code and explains every failed gate on stderr. */
function gate(
  io: CliIO,
  result: TrialResult,
  agreement: AgreementResult | undefined,
  requirement: Requirement | undefined,
  minAgreement: number | undefined,
): number {
  let code = 0;
  if (requirement) {
    const ok = requirement === 'treatment' ? result.verdict === 'treatment' : result.verdict !== 'placebo';
    io.stderr(`${ok ? '✓' : '✗'} --require ${requirement}: the judge's verdict is "${VERDICT_WORDS[result.verdict]}"\n`);
    if (!ok) code = 3;
  }
  if (agreement) {
    if (minAgreement !== undefined) {
      const ok = agreement.rate !== null && agreement.rate >= minAgreement;
      const rate = agreement.rate === null ? 'not measurable' : pct(agreement.rate);
      io.stderr(`${ok ? '✓' : '✗'} --min-agreement ${minAgreement}: the judge agrees with the human majority on ${rate}\n`);
      if (!ok) code = 4;
    }
    if (requirement && agreement.status !== 'trust') {
      io.stderr(`✗ the judge is not trusted yet (status ${agreement.status}), so its verdict cannot gate this check\n`);
      code = 4;
    }
  }
  return code;
}

const VERDICT_WORDS: Record<Verdict, string> = {
  treatment: 'beats the sugar pill',
  placebo: 'the sugar pill wins',
  'cant-tell': "can't tell them apart",
  'not-enough': 'not enough decisive picks',
};

function summarizeCalls(source: string, live: boolean, results: AnswerResult[]): string {
  const ok = results.filter((r) => r.ok) as Extract<AnswerResult, { ok: true }>[];
  const cached = ok.filter((r) => r.cached).length;
  const failed = results.length - ok.length;
  const med = live ? median(ok.flatMap((r) => (!r.cached && typeof r.latencyMs === 'number' ? [r.latencyMs] : []))) : undefined;
  const parts = [plural(ok.length, 'reply', 'replies')];
  if (cached) parts.push(`${cached} cached`);
  if (failed) parts.push(`${failed} failed`);
  if (med !== undefined) parts.push(`median ${(med / 1000).toFixed(1)}s`);
  return `  ${failed ? '✗' : '✓'} Judge (${source}): ${parts.join(', ')}\n`;
}

function makeProgress(io: CliIO, total: number) {
  let drawn = false;
  const update = (done: number) => {
    if (!io.stderrIsTTY) return;
    drawn = true;
    io.stderr(`\r  Judging ${done}/${total}   `);
  };
  return Object.assign(update, {
    end: () => {
      if (drawn) io.stderr('\r\x1b[2K');
    },
  });
}

function shown(cwd: string, path: string): string {
  const rel = relative(cwd, path);
  return rel && !rel.startsWith('..') ? rel : path;
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

function clip(text: string, max: number): string {
  const one = text.replace(/\s+/g, ' ').trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}
