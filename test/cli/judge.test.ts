import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { encodeBallot, injectTrial, parseBallots, sealTrial, unsealMapping } from '../../src/core';
import type { Choice, Mapping, RevealMode, Trial } from '../../src/core';
import { main } from '../../src/cli/main';

const FIXTURES = resolve(__dirname, '../fixtures/cli');
const JUDGE = join(FIXTURES, 'judge.mjs');
const TEMPLATE = join(FIXTURES, 'template.html');
const KEY = 'sk-test-SECRET-4f1c9e';
const judgeCmd = (mode: string) => `cmd:node "${JUDGE}" ${mode}`;

/** What the judge should see per question: which arm's answer is the good one. */
type Kind = 'T' | 'P' | 'both' | 'neither';
const MOSTLY_T: Kind[] = [...Array<Kind>(12).fill('T'), 'both', 'neither'];
const MOSTLY_P: Kind[] = [...Array<Kind>(12).fill('P'), 'both', 'neither'];

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'sugarpill-judge-'));
});

// ------------------------------------------------------------ fake OpenAI-compatible judge

let server: Server;
let base: string;
const requests: { model: string; auth?: string; system?: string; team?: string }[] = [];

/** Same rule as test/fixtures/cli/judge.mjs "fair": use the answer that contains GOOD. */
function fairVerdict(prompt: string): string {
  const section = (tag: string) => prompt.match(new RegExp(`<(${tag}_[a-z0-9]+)>\\n([\\s\\S]*?)\\n</\\1>`))?.[2] ?? '';
  const one = section('answer_1').includes('GOOD');
  const two = section('answer_2').includes('GOOD');
  return one && two ? 'BOTH' : one ? '1' : two ? '2' : 'NEITHER';
}

beforeAll(async () => {
  server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw) as { model: string; messages: { role: string; content: string }[] };
    const prompt = body.messages.at(-1)?.content ?? '';
    requests.push({
      model: body.model,
      auth: req.headers.authorization,
      system: body.messages.find((m) => m.role === 'system')?.content,
      team: req.headers['x-team'] as string | undefined,
    });
    res.setHeader('content-type', 'application/json');
    if (req.url === '/broken/v1/chat/completions') {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: `bad key ${req.headers.authorization ?? ''}` }));
      return;
    }
    const verdict = body.model === 'biased' ? '1' : fairVerdict(prompt);
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: `Weighing answer 1 and answer 2.\n**${verdict}**` } }] }));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((r) => server.close(() => r())));

const openaiArgs = (model = 'fair', path = '') => [
  '--judge',
  `openai:${model}`,
  '--judge-base-url',
  `${base}${path}/v1`,
  '--judge-api-key-env',
  'MY_JUDGE_KEY',
];

// ------------------------------------------------------------ helpers

async function run(argv: string[], opts: { env?: Record<string, string> } = {}) {
  let stdout = '';
  let stderr = '';
  const code = await main(argv, {
    stdout: (t) => (stdout += t),
    stderr: (t) => (stderr += t),
    readStdin: async () => '',
    stdinIsTTY: true,
    stderrIsTTY: false,
    cwd: dir,
    env: { ...process.env, OPENAI_API_KEY: undefined, OPENAI_BASE_URL: undefined, MY_JUDGE_KEY: KEY, ...opts.env },
    retryDelayMs: 1,
  });
  return { code, stdout, stderr };
}

/** Seal a trial where GOOD marks the usable answers, and write it as trial.html and trial.json. */
async function makeTrial(kinds: Kind[], reveal: RevealMode = 'immediate', opts: { longTreatment?: boolean } = {}) {
  const pad = opts.longTreatment ? ' with a lot of extra detail that makes this answer much longer than the other one' : '';
  const { trial, revealCode } = await sealTrial({
    title: 'Judge test',
    treatment: { label: 'HR bot' },
    placebo: { label: 'Sugar pill' },
    reveal,
    items: kinds.map((kind, i) => ({
      question: `Question ${i + 1}?`,
      treatment: `${kind === 'T' || kind === 'both' ? 'GOOD' : 'meh'} answer from the bot for ${i + 1}${pad}`,
      placebo: `${kind === 'P' || kind === 'both' ? 'GOOD' : 'meh'} answer from the pill for ${i + 1}`,
    })),
  });
  const template = await readFile(TEMPLATE, 'utf8');
  await writeFile(join(dir, 'trial.html'), injectTrial(template, trial));
  await writeFile(join(dir, 'trial.json'), JSON.stringify(trial));
  const mapping = await unsealMapping(trial, revealCode);
  return { trial, mapping, revealCode };
}

/** The canonical choice a judge following `fairVerdict` makes for each kind. */
function expectedChoice(kind: Kind, i: number, mapping: Mapping): Choice {
  const t = mapping.treatment[i]!;
  if (kind === 'T') return t;
  if (kind === 'P') return t === 'A' ? 'B' : 'A';
  return kind === 'both' ? 'tie' : 'neither';
}

/** Human ballot lines. Each row has one entry per item: 'T' / 'P' / 'tie' / 'neither' / null (skipped). */
function humanBallots(trial: Trial, mapping: Mapping, rows: ('T' | 'P' | 'tie' | 'neither' | null)[][]): string {
  return rows
    .map((row, v) =>
      encodeBallot({
        version: 1,
        fp: trial.fingerprint.slice(0, 6),
        voter: `hum${'abcdefghijklmnopqrstuvwxyz'[v]}`,
        choices: row.map((want, i): Choice | null => {
          if (want === null || want === 'tie' || want === 'neither') return want;
          const t = mapping.treatment[i]!;
          return want === 'T' ? t : t === 'A' ? 'B' : 'A';
        }),
      }),
    )
    .join('\n');
}

/** What people who agree with the fair judge vote. */
const agreeing = (kinds: Kind[]) => kinds.map((k) => (k === 'both' ? 'tie' : k === 'neither' ? 'neither' : k));

// ------------------------------------------------------------ tests

describe('sugarpill judge: arguments', () => {
  it('documents the command and its exit codes', async () => {
    expect((await run(['--help'])).stdout).toMatch(/sugarpill judge <envelope\.html> --judge <arm>/);
    const help = await run(['judge', '--help']);
    expect(help.code).toBe(0);
    for (const text of [
      '--humans <file>',
      '--require treatment',
      '--require not-placebo',
      '--min-agreement',
      '--judge-api-key-env',
      '--judge-header',
      '--save-calibration <file>',
      '--calibration <file>',
      '--cache',
      'Exit codes',
    ]) {
      expect(help.stdout).toContain(text);
    }
    expect(help.stdout).toMatch(/^ {2}3 {2}--require failed$/m);
    expect(help.stdout).toMatch(/^ {2}4 {2}the judge is not trustworthy/m);
  });

  it('rejects bad arguments with exit code 2', async () => {
    await makeTrial(MOSTLY_T, 'creator');
    await writeFile(join(dir, 'h.txt'), '');
    const cases: [string[], RegExp][] = [
      [['judge'], /Missing the envelope/],
      [['judge', 'trial.html'], /--judge is required/],
      [['judge', 'trial.html', '--judge', 'file:answers.txt'], /file:… is not accepted/],
      [['judge', 'trial.html', '--judge', 'cmd:x', '--require', 'maybe'], /--require must be treatment or not-placebo/],
      [['judge', 'trial.html', '--judge', 'cmd:x', '--min-agreement', '0.8'], /needs human ballots/],
      [['judge', 'trial.html', '--judge', 'cmd:x', '--humans', 'h.txt', '--min-agreement', '1.5'], /between 0 and 1/],
      [['judge', 'trial.html', '--judge', 'cmd:x', '--runs', '0'], /--runs must be at least 1/],
      [['judge', 'trial.html', '--judge', 'cmd:x', '--save-calibration', 'c.json'], /--save-calibration needs human ballots/],
      [['judge', 'trial.html', '--judge', 'cmd:x', '--cache', '--no-cache'], /either --cache or --no-cache/],
      [['judge', 'trial.html', '--judge', 'cmd:x', '--bogus'], /bogus/],
      [['judge', 'trial.html', '--judge', 'cmd:x'], /sealed by its creator: pass --code/],
    ];
    for (const [argv, message] of cases) {
      const res = await run(argv);
      expect(res.code, argv.join(' ')).toBe(2);
      expect(res.stderr, argv.join(' ')).toMatch(message);
    }
    const wrongCode = await run(['judge', 'trial.html', '--judge', 'cmd:x', '--code', 'AAAA-BBBB-CCCC']);
    expect(wrongCode.code).toBe(1);
    expect(wrongCode.stderr).toMatch(/Wrong reveal code/);
  });
});

describe('sugarpill judge: command judge', () => {
  it('reads every question in both orders, votes once per run and writes the ballot lines', async () => {
    const { trial, mapping } = await makeTrial(MOSTLY_T);
    const res = await run(['judge', 'trial.html', '--judge', judgeCmd('fair'), '--out', 'out/judge-ballots.txt', '--require', 'treatment']);
    expect(res.code, res.stderr).toBe(0);
    expect(res.stdout).toMatch(/^⚖️ {2}Model judge · cmd:node · 1 run\n/);
    expect(res.stdout).toMatch(/Position check {2}14 consistent · 0 inconsistent · 0 failed {3}\(14 questions, each read in both orders\)/);
    expect(res.stdout).toMatch(/💊🍬 sugarpill · Judge test/);
    expect(res.stdout).toMatch(/💊 HR bot beats the sugar pill\.\n {3}The judge reliably preferred HR bot/);
    expect(res.stdout).toMatch(/Votes\s+14 from 1 run · 12 decisive \(86%\) · 1 both fine · 1 neither usable/);
    expect(res.stdout).toMatch(/95% CI\s+\d+% – 100% {3}\(exact, valid for one look; 50% = no difference\)/);
    expect(res.stdout).toMatch(/p-value\s+.*\(sign test, valid for one look/);
    // Answers of equal length: nothing to say about a length bias.
    expect(res.stdout).not.toMatch(/Length check/);
    // No people to compare with: a warning, not a failure.
    expect(res.stderr).toMatch(/This judge has not been checked against people/);
    expect(res.stdout).not.toMatch(/Blinding/);
    expect(res.stdout).not.toMatch(/Judge vs humans/);
    expect(res.stderr).toMatch(/✓ Judge \(cmd:node\): 28 replies/);
    expect(res.stderr).toMatch(/✓ --require treatment: the judge's verdict is "beats the sugar pill"/);
    expect(res.stderr).toMatch(/Wrote 1 judge ballot line to out\/judge-ballots\.txt/);

    const out = await readFile(join(dir, 'out/judge-ballots.txt'), 'utf8');
    expect(out).toMatch(/^SP1\.[0-9a-f]{6}\.j[a-z2-7]{3}\.[abtn-]{14}\.[0-9a-z]{2}\n$/);
    const parsed = parseBallots(out, { fp: trial.fingerprint.slice(0, 6), itemCount: 14 });
    expect(parsed.ballots[0]!.choices).toEqual(MOSTLY_T.map((k, i) => expectedChoice(k, i, mapping)));

    // The judge's ballot lines are ordinary ballots: tally counts them too.
    const tallied = await run(['tally', 'trial.html', 'out/judge-ballots.txt']);
    expect(tallied.code).toBe(0);
    expect(tallied.stdout).toMatch(/HR bot beats the sugar pill/);
  });

  it('skips position-biased picks, refuses to gate on too few picks (exit 4), and caches with --cache', async () => {
    await makeTrial(MOSTLY_T);
    const count = join(dir, 'calls.txt');
    const env = { COUNT_FILE: count };
    const biased = await run(['judge', 'trial.html', '--judge', judgeCmd('biased'), '--require', 'treatment'], { env });
    expect(biased.code).toBe(4);
    expect(biased.stdout).toMatch(/Position check {2}0 consistent · 14 inconsistent · 0 failed/);
    expect(biased.stdout).toMatch(/14× it took whichever answer came first/);
    expect(biased.stdout).toMatch(/The judge mostly chose by position/);
    expect(biased.stdout).toMatch(/Not enough votes yet/);
    expect(biased.stderr).toMatch(/✗ --require treatment: the judge's verdict is "not enough decisive picks"/);
    expect(biased.stderr).toMatch(
      /✗ --require treatment: only 0 consistent picks of one answer over the other \(at least 10 needed\): most of its picks changed when the answers swapped places/,
    );
    expect((await readFile(count, 'utf8')).length).toBe(28);

    // A broken judge no longer passes the regression guard either.
    const again = await run(['judge', 'trial.html', '--judge', judgeCmd('biased'), '--require', 'not-placebo', '--json', '--cache'], { env });
    expect(again.code).toBe(4);
    expect(again.stderr).toMatch(/✓ --require not-placebo/);
    expect(again.stderr).toMatch(/28 replies, 28 cached \(oldest under a minute old\)/);
    expect(JSON.parse(again.stdout).consistency).toEqual({
      items: 14,
      runs: 1,
      consistent: 0,
      inconsistent: 14,
      failed: 0,
      positionBias: { first: 14, second: 0 },
      callErrors: 0,
      unreadable: 0,
      lengthBias: { longer: 0, of: 0 },
    });
    expect((await readFile(count, 'utf8')).length).toBe(28);

    // Command judges are asked again by default: their code can change behind the same command.
    await run(['judge', 'trial.html', '--judge', judgeCmd('biased')], { env });
    expect((await readFile(count, 'utf8')).length).toBe(56);
    await run(['judge', 'trial.html', '--judge', judgeCmd('biased'), '--no-cache'], { env });
    expect((await readFile(count, 'utf8')).length).toBe(84);
  });

  it('reports a judge that always picks the longer answer', async () => {
    await makeTrial(MOSTLY_T, 'immediate', { longTreatment: true });
    const res = await run(['judge', 'trial.html', '--judge', judgeCmd('longer'), '--json']);
    expect(res.code, res.stderr).toBe(0);
    expect(JSON.parse(res.stdout).consistency.lengthBias).toEqual({ longer: 14, of: 14 });
    const text = await run(['judge', 'trial.html', '--judge', judgeCmd('longer')]);
    expect(text.stdout).toMatch(/Length check {4}picked the longer answer 14 of 14 times/);
    expect(text.stdout).toMatch(/nearly always picked the longer answer: it may favour length/);
  });

  it('uses the exact interval: 15 of 20 is enough for a one-look CI gate', async () => {
    const kinds: Kind[] = [...Array<Kind>(15).fill('T'), ...Array<Kind>(5).fill('P')];
    await makeTrial(kinds);
    const res = await run(['judge', 'trial.html', '--judge', judgeCmd('fair'), '--require', 'treatment', '--json']);
    expect(res.code, res.stderr).toBe(0);
    const json = JSON.parse(res.stdout);
    expect(json.result).toMatchObject({ verdict: 'treatment', mode: 'fixed', decisive: 20 });
    expect(json.result.ci.method).toBe('exact');
  });

  it('fails with exit 1 when no reply has a verdict', async () => {
    await makeTrial(MOSTLY_T);
    const res = await run(['judge', 'trial.html', '--judge', judgeCmd('garbage')]);
    expect(res.code).toBe(1);
    expect(res.stderr).toMatch(/None of the judge's 28 replies ended with a verdict/);
  });
});

describe('sugarpill judge: OpenAI-compatible judge vs humans', () => {
  it('trusts a judge that matches the people, and passes every gate', async () => {
    const { trial, mapping } = await makeTrial(MOSTLY_T);
    await writeFile(join(dir, 'humans.txt'), humanBallots(trial, mapping, [agreeing(MOSTLY_T), agreeing(MOSTLY_T), agreeing(MOSTLY_T)]));
    const before = requests.length;
    const res = await run([
      'judge',
      'trial.html',
      ...openaiArgs('fair'),
      '--judge-system',
      'You are strict.',
      '--humans',
      'humans.txt',
      '--require',
      'treatment',
      '--min-agreement',
      '0.8',
    ]);
    expect(res.code, res.stderr).toBe(0);
    const mine = requests.slice(before);
    expect(mine).toHaveLength(28);
    expect(mine.every((r) => r.auth === `Bearer ${KEY}` && r.system === 'You are strict.' && r.model === 'fair')).toBe(true);
    expect(res.stdout).toMatch(/Model judge · openai-compatible:fair · 1 run/);
    expect(res.stdout).toMatch(/Judge vs humans {2}\(3 human ballots\)/);
    expect(res.stdout).toMatch(/Questions {2}14 with a clear human majority and a judge pick/);
    expect(res.stdout).toMatch(/Agreement {2}100% {3}\(14 of 14 questions match the human majority\)/);
    expect(res.stdout).toMatch(/Kappa {6}1\.00/);
    expect(res.stdout).toMatch(/Votes {6}100% of individual human votes match the judge/);
    expect(res.stdout).toMatch(/Status {5}✅ trust: safe to use this judge for this kind of question/);
    expect(res.stderr).toMatch(/✓ --min-agreement 0\.8: the judge agrees with the human majority on 100%/);
    expect(res.stdout + res.stderr).not.toContain(KEY);
  });

  it('exits 4 when the judge disagrees with people, even if its verdict passes', async () => {
    const { trial, mapping } = await makeTrial(MOSTLY_T);
    // People prefer the sugar pill on 5 of the 12 questions where the judge picks HR bot.
    const row = agreeing(MOSTLY_T).map((k, i) => (i < 5 ? 'P' : k));
    await writeFile(join(dir, 'humans.txt'), humanBallots(trial, mapping, [row, row, row]));

    const min = await run(['judge', 'trial.html', ...openaiArgs('fair'), '--humans', 'humans.txt', '--min-agreement', '0.8']);
    expect(min.code).toBe(4);
    expect(min.stdout).toMatch(/Agreement {2}64% {3}\(9 of 14/);
    expect(min.stdout).toMatch(/Status {5}⚠️ {2}weak: don't rely on it yet \(trust needs 80% agreement and kappa 0\.60\)/);
    expect(min.stderr).toMatch(/✗ --min-agreement 0\.8: the judge agrees with the human majority on 64%/);

    const req = await run(['judge', 'trial.html', ...openaiArgs('fair'), '--humans', 'humans.txt', '--require', 'treatment', '--json']);
    expect(req.code).toBe(4);
    expect(req.stderr).toMatch(/✓ --require treatment/);
    expect(req.stderr).toMatch(/✗ the judge is not trusted yet \(status weak\)/);
    const json = JSON.parse(req.stdout);
    expect(Object.keys(json)).toEqual(['result', 'consistency', 'agreement', 'ballots']);
    expect(json.result.verdict).toBe('treatment');
    expect(json.agreement).toMatchObject({ items: 14, agree: 9, status: 'weak' });
    expect(json.ballots).toHaveLength(1);

    // Without --require or --min-agreement there is nothing to gate.
    expect((await run(['judge', 'trial.html', ...openaiArgs('fair'), '--humans', 'humans.txt'])).code).toBe(0);
  });

  it('says "too few" when people voted on too few questions, and 4 wins over 3', async () => {
    const { trial, mapping } = await makeTrial(MOSTLY_T);
    const row = agreeing(MOSTLY_T).map((k, i) => (i < 6 ? k : null));
    await writeFile(join(dir, 'humans.txt'), humanBallots(trial, mapping, [row, row]));
    const few = await run(['judge', 'trial.html', ...openaiArgs('fair'), '--humans', 'humans.txt', '--require', 'treatment']);
    expect(few.code).toBe(4);
    expect(few.stdout).toMatch(/Status {5}⏳ too few: don't rely on it yet \(6 of the 10 questions needed/);

    // A position-biased judge: --require fails (3) and the judge is not trusted (4).
    const biased = await run(['judge', 'trial.html', ...openaiArgs('biased'), '--humans', 'humans.txt', '--require', 'treatment']);
    expect(biased.code).toBe(4);
    expect(biased.stderr).toMatch(/✗ --require treatment/);
    expect(biased.stdout).toMatch(/Questions {2}0 with a clear human majority/);
    expect(biased.stdout).toMatch(/Agreement {2}—/);
  });

  it('exits 3 on --require not-placebo when a trusted judge prefers the sugar pill', async () => {
    const { trial, mapping } = await makeTrial(MOSTLY_P);
    await writeFile(join(dir, 'humans.txt'), humanBallots(trial, mapping, [agreeing(MOSTLY_P), agreeing(MOSTLY_P)]));
    const res = await run(['judge', 'trial.json', 'humans.txt', ...openaiArgs('fair'), '--require', 'not-placebo']);
    expect(res.code).toBe(3);
    expect(res.stdout).toMatch(/🍬 The sugar pill wins\.\n {3}The judge reliably preferred the sugar pill over HR bot/);
    expect(res.stdout).toMatch(/✅ trust/);
    expect(res.stderr).toMatch(/✗ --require not-placebo: the judge's verdict is "the sugar pill wins"/);
  });

  it('runs the judge several times with separate cache entries and distinct judge voters', async () => {
    const { revealCode } = await makeTrial(MOSTLY_T, 'creator');
    {
      const argv = ['judge', 'trial.html', ...openaiArgs('fair'), '--runs', '3', '--code', revealCode!, '--json', '--out', 'j.txt'];
      const before = requests.length;
      const first = await run(argv);
      expect(first.code, first.stderr).toBe(0);
      expect(requests.length - before).toBe(84);
      const json = JSON.parse(first.stdout);
      expect(json.result).toMatchObject({ ballots: 3, verdict: 'treatment' });
      expect(json.consistency).toMatchObject({ items: 14, runs: 3, consistent: 42 });
      const voters = (json.ballots as string[]).map((code) => code.split('.')[2] ?? '');
      expect(new Set(voters).size).toBe(3);
      expect(voters.every((v) => /^j[a-z2-7]{3}$/.test(v))).toBe(true);
      expect((await readFile(join(dir, 'j.txt'), 'utf8')).trim().split('\n')).toEqual(json.ballots);

      const second = await run(argv);
      expect(second.code).toBe(0);
      expect(requests.length - before).toBe(84);
      expect(second.stderr).toMatch(/84 replies, 84 cached/);

      const text = await run(argv.filter((a) => a !== '--json'));
      expect(text.stdout).toMatch(/Model judge · .* · 3 runs/);
      expect(text.stdout).toMatch(/42 consistent · 0 inconsistent · 0 failed {3}\(14 questions × 3 runs, each read in both orders\)/);
      expect(text.stdout).toMatch(/from 3 runs/);
    }
  });

  it('saves a calibration with people, and trusts only a matching, trusted judge in CI', async () => {
    const { trial, mapping } = await makeTrial(MOSTLY_T);
    await writeFile(join(dir, 'humans.txt'), humanBallots(trial, mapping, [agreeing(MOSTLY_T), agreeing(MOSTLY_T)]));
    const judge = [...openaiArgs('fair'), '--judge-system', 'Be strict.', '--judge-header', 'X-Team: ${TEAM}'];
    const env = { TEAM: 'red' };
    const saved = await run(['judge', 'trial.html', ...judge, '--humans', 'humans.txt', '--save-calibration', 'cal/judge.json'], { env });
    expect(saved.code, saved.stderr).toBe(0);
    expect(saved.stderr).toMatch(/Saved the judge's calibration \(trust\) to cal\/judge\.json/);
    expect(requests.at(-1)?.team).toBe('red');
    const cal = JSON.parse(await readFile(join(dir, 'cal/judge.json'), 'utf8'));
    expect(cal).toMatchObject({
      format: 'sugarpill-judge-calibration',
      version: 1,
      promptVersion: 2,
      judgeSource: 'openai-compatible:fair',
      trialFingerprint: trial.fingerprint,
      agreement: { status: 'trust', items: 14 },
    });
    expect(cal.judgeKey).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(cal)).not.toContain(KEY);
    expect(JSON.stringify(cal)).not.toContain('red');

    // CI: a fresh trial, no people. The same judge with a different header value is still the same judge.
    await makeTrial(MOSTLY_T);
    const ci = await run(['judge', 'trial.html', ...judge, '--calibration', 'cal/judge.json', '--require', 'treatment'], {
      env: { TEAM: 'blue' },
    });
    expect(ci.code, ci.stderr).toBe(0);
    expect(ci.stderr).toMatch(/✓ --calibration: this judge was checked against people and is trusted/);
    expect(ci.stderr).not.toMatch(/has not been checked against people/);

    // A different system prompt makes it a different judge.
    const other = await run(
      ['judge', 'trial.html', ...openaiArgs('fair'), '--judge-system', 'Be lenient.', '--judge-header', 'X-Team: x', '--calibration', 'cal/judge.json'],
    );
    expect(other.code).toBe(4);
    expect(other.stderr).toMatch(/✗ --calibration: the calibration does not vouch for this judge: it was made with a different judge/);

    // A calibration that never reached trust does not vouch either.
    await writeFile(join(dir, 'weak.json'), JSON.stringify({ ...cal, agreement: { ...cal.agreement, status: 'weak' } }));
    const weak = await run(['judge', 'trial.html', ...judge, '--calibration', 'weak.json'], { env });
    expect(weak.code).toBe(4);
    expect(weak.stderr).toMatch(/it shows the judge at "weak", not "trust"/);

    // An older judge prompt needs a new calibration.
    await writeFile(join(dir, 'old.json'), JSON.stringify({ ...cal, promptVersion: 1 }));
    const old = await run(['judge', 'trial.html', ...judge, '--calibration', 'old.json'], { env });
    expect(old.code).toBe(4);
    expect(old.stderr).toMatch(/judge prompt version 1, and this sugarpill uses version 2: calibrate again/);

    await writeFile(join(dir, 'junk.json'), '{"hello": 1}');
    const junk = await run(['judge', 'trial.html', ...judge, '--calibration', 'junk.json'], { env });
    expect(junk.code).toBe(1);
    expect(junk.stderr).toMatch(/is not a judge calibration file/);
  });

  it('fails with exit 1 without printing the key when every call fails', async () => {
    await makeTrial(MOSTLY_T);
    const res = await run(['judge', 'trial.html', ...openaiArgs('fair', '/broken'), '--retries', '0']);
    expect(res.code).toBe(1);
    expect(res.stderr).toMatch(/The judge failed on every call \(openai-compatible:fair\): HTTP 500/);
    expect(res.stdout + res.stderr).not.toContain(KEY);
  });
});
