import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { encodeBallot, extractTrial, unsealMapping, verifyTrial } from '../../src/core';
import type { Choice, Guess, Mapping, Trial } from '../../src/core';
import { main } from '../../src/cli/main';

const FIXTURES = resolve(__dirname, '../fixtures/cli');
const AGENT = join(FIXTURES, 'agent.mjs');
const TEMPLATE = join(FIXTURES, 'template.html');
const QUESTIONS = ['How do I file travel expenses?', 'What is the parental leave policy?', 'Who approves overtime?', 'How do I reset my VPN token?', 'Where is the brand style guide?'];

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'sugarpill-cli-'));
  await writeFile(join(dir, 'q.txt'), `${QUESTIONS.join('\n')}\n`);
});

async function run(argv: string[], opts: { env?: Record<string, string>; stdin?: string } = {}) {
  let stdout = '';
  let stderr = '';
  const code = await main(argv, {
    stdout: (t) => (stdout += t),
    stderr: (t) => (stderr += t),
    readStdin: async () => opts.stdin ?? '',
    stdinIsTTY: opts.stdin === undefined,
    stderrIsTTY: false,
    cwd: dir,
    env: { ...process.env, SUGARPILL_TEMPLATE: TEMPLATE, OPENAI_API_KEY: undefined, ...opts.env },
    retryDelayMs: 1,
  });
  return { code, stdout, stderr };
}

const sealArgs = (...extra: string[]) => [
  'seal',
  '--questions',
  'q.txt',
  '--treatment',
  `cmd:node "${AGENT}" REAL`,
  '--placebo',
  `node "${AGENT}" PILL`,
  ...extra,
];

async function readTrial(file: string): Promise<Trial> {
  const trial = extractTrial(await readFile(join(dir, file), 'utf8'));
  if (!trial) throw new Error('no trial');
  return trial;
}

/**
 * Ballot lines where each voter picks the treatment with the given choices per item.
 * With `guess`, ballots are SP2 and carry each voter's guesses ('right' / 'wrong' / 'unsure', null = not asked).
 */
function ballots(
  trial: Trial,
  mapping: Mapping,
  voters: ('T' | 'P' | Choice)[][],
  guess?: (voter: number, item: number) => 'right' | 'wrong' | 'unsure' | null,
): string {
  const toGuess = (g: 'right' | 'wrong' | 'unsure' | null, i: number): Guess | null => {
    if (g === null || g === 'unsure') return g;
    const t = mapping.treatment[i]!;
    return g === 'right' ? t : t === 'A' ? 'B' : 'A';
  };
  const pick = (want: 'T' | 'P' | Choice, i: number): Choice => {
    const t = mapping.treatment[i]!;
    if (want === 'T') return t;
    if (want === 'P') return t === 'A' ? 'B' : 'A';
    return want;
  };
  return voters
    .map((row, v) =>
      encodeBallot({
        version: guess ? 2 : 1,
        fp: trial.fingerprint.slice(0, 6),
        voter: `vot${'abcdefghijklmnopqrstuvwxyz'[v]}`,
        choices: row.map(pick),
        ...(guess ? { guesses: row.map((_, i) => toGuess(guess(v, i), i)) } : {}),
      }),
    )
    .join('\n');
}

describe('sugarpill CLI', () => {
  it('prints help and version, and rejects unknown commands', async () => {
    const help = await run(['--help']);
    expect(help.code).toBe(0);
    expect(help.stdout).toMatch(/sugarpill seal/);
    expect((await run(['seal', '--help'])).stdout).toMatch(/--questions <file>/);
    expect((await run(['tally', '-h'])).stdout).toMatch(/--code/);
    expect((await run(['--version'])).stdout).toMatch(/^\d+\.\d+\.\d+\n$/);
    const bad = await run(['frobnicate']);
    expect(bad.code).toBe(2);
    expect(bad.stderr).toMatch(/Unknown command/);
  });

  it('reports usage errors with exit code 2', async () => {
    expect((await run(['seal', '--questions', 'q.txt'])).code).toBe(2);
    expect((await run(['seal', '--bogus'])).code).toBe(2);
    expect((await run(sealArgs('--reveal', 'later'))).code).toBe(2);
    expect((await run(sealArgs('--predict', '9'))).code).toBe(2);
    expect((await run(['tally'])).code).toBe(2);
  });

  it('seals an envelope and tallies it end to end', async () => {
    const sealed = await run(
      sealArgs('--title', 'HR bot trial', '--treatment-label', 'HR bot', '--treatment-cost', '0.12', '--placebo-cost', '0.001', '--predict', '4', '--json', 'trial.json'),
    );
    expect(sealed.code, sealed.stderr).toBe(0);
    expect(sealed.stdout).toMatch(/Sealed 5 questions/);
    expect(sealed.stdout).toMatch(/sugarpill-hr-bot-trial\.html/);
    expect(sealed.stdout).not.toMatch(/Reveal code/);
    expect(sealed.stderr).toMatch(/Read 5 questions from q\.txt \(one per line\)\./);
    expect(sealed.stderr).not.toMatch(/colon/);
    // How strong a preference this trial can show, by number of voters.
    expect(sealed.stdout).toMatch(/Voters {7}with 5 questions, one side needs at least \d+% with 5, \d+% with 8, \d+% with 12 voters/);
    expect(sealed.stdout).toMatch(/use its Count votes screen/);

    const trial = await readTrial('sugarpill-hr-bot-trial.html');
    expect(sealed.stdout).toContain(trial.fingerprint.slice(0, 8));
    expect(await verifyTrial(trial)).toBe(true);
    expect(trial.title).toBe('HR bot trial');
    expect(trial.items.map((i) => i.question)).toEqual(QUESTIONS);
    expect(trial.treatment).toMatchObject({ label: 'HR bot', costPerAnswer: 0.12, source: 'cmd:node' });
    expect(trial.placebo).toMatchObject({ label: 'Sugar pill', costPerAnswer: 0.001 });
    expect(typeof trial.treatment.medianLatencyMs).toBe('number');
    expect(trial.prediction).toBe(4);
    const json = JSON.parse(await readFile(join(dir, 'trial.json'), 'utf8')) as Trial;
    expect(json.fingerprint).toBe(trial.fingerprint);

    const mapping = await unsealMapping(trial);
    trial.items.forEach((item, i) => {
      const t = item.answers[mapping.treatment[i]!];
      expect(t).toBe(`REAL: answer to ${QUESTIONS[i]}`);
    });

    // 4 voters always pick the real answer -> 20 decisive votes for the treatment.
    const lines = ballots(trial, mapping, Array.from({ length: 4 }, () => ['T', 'T', 'T', 'T', 'T']));
    await writeFile(join(dir, 'chat.txt'), `Alice: here you go\n${lines}\nBob: dup ${lines.split('\n')[0]}\n`);
    const human = await run(['tally', 'sugarpill-hr-bot-trial.html', 'chat.txt']);
    expect(human.code, human.stderr).toBe(0);
    expect(human.stdout).toMatch(/HR bot beats the sugar pill/);
    expect(human.stdout).toMatch(/Cost\s+HR bot costs 120× the sugar pill/);
    expect(human.stdout).toMatch(/predicted HR bot wins 4 of 5 · actual 5/);
    expect(human.stdout).toMatch(/1 duplicate paste counted once/);
    expect(human.stdout).toMatch(/anytime-valid/);
    expect(human.stdout).toMatch(/0 both fine · 0 neither usable/);
    expect(human.stdout).toMatch(/Usable answers/);
    expect(human.stdout).toMatch(/HR bot\s+100%\n/);
    expect(human.stdout).toMatch(/Sugar pill\s+0% – 100%/);
    expect(human.stdout).toMatch(/Cost per usable answer\n\s+HR bot\s+\$0\.12\n\s+Sugar pill\s+\$0\.001 or more/);
    expect(human.stdout).toMatch(/\(\$0\.12 vs \$0\.001 per answer\)/);
    expect(human.stdout).toMatch(/20 decisive \(100%\)/);
    expect(human.stdout).toMatch(/Blinding {2}⏳ not checked/);
    expect(human.stdout).not.toMatch(/Style tells/);

    const asJson = await run(['tally', 'trial.json', 'chat.txt', '--json']);
    const result = JSON.parse(asJson.stdout);
    expect(result).toMatchObject({ verdict: 'treatment', ballots: 4, decisive: 20 });
    expect(result.costMultiple).toBeCloseTo(120, 6);
  });

  it('reads ballots from stdin and reports a not-enough verdict', async () => {
    expect((await run(sealArgs('--out', 'out/t.html'))).code).toBe(0);
    const trial = await readTrial('out/t.html');
    const mapping = await unsealMapping(trial);
    const stdin = ballots(trial, mapping, [['T', 'P', 'tie', 'neither', 'T']]) + '\nSP1.000000.zzzz.aaaaa.00\n';
    const res = await run(['tally', 'out/t.html'], { stdin });
    expect(res.code).toBe(0);
    expect(res.stdout).toMatch(/Not enough votes yet/);
    expect(res.stdout).toMatch(/3 decisive \(60%\)/);
    expect(res.stdout).toMatch(/Ignored 1 code/);
    expect(res.stdout).toMatch(/1 both fine · 1 neither usable/);
    expect(res.stdout).toMatch(/Both fine/);
    expect(res.stdout).toMatch(/too close/);
  });

  it('reports blinding from SP2 guesses and flags a broken blind', async () => {
    expect((await run(sealArgs('--treatment-label', 'HR bot', '--out', 'g.html'))).code).toBe(0);
    const trial = await readTrial('g.html');
    const mapping = await unsealMapping(trial);
    // 4 voters, each asked on 3 items and always right: 12 correct guesses.
    const lines = ballots(
      trial,
      mapping,
      Array.from({ length: 4 }, () => ['T', 'T', 'P', 'tie', 'neither']),
      (_v, i) => (i < 3 ? 'right' : null),
    );
    expect(lines.split('\n').every((l) => l.startsWith('SP2.'))).toBe(true);
    await writeFile(join(dir, 'g.txt'), lines);

    const res = await run(['tally', 'g.html', 'g.txt']);
    expect(res.code, res.stderr).toBe(0);
    expect(res.stdout).toMatch(/Blinding {2}⚠️ {2}broken/);
    expect(res.stdout).toMatch(/guessed which answer was HR bot's right 12 of 12 times \(100%, 95% range/);
    expect(res.stdout).toMatch(/blinding index \+1\.00/);
    expect(res.stdout).toMatch(/Voters could tell which answer was which/);
    expect(res.stdout).toMatch(/Voters could tell which answer came from which system/);

    const json = JSON.parse((await run(['tally', 'g.html', 'g.txt', '--json'])).stdout);
    expect(json.blinding).toMatchObject({ status: 'broken', correct: 12, named: 12, unsure: 0 });
    expect(json.warnings).toContain('unblinded');

    // Mostly unsure or wrong guesses: not enough evidence that voters could tell.
    const mixed = ballots(
      trial,
      mapping,
      Array.from({ length: 4 }, () => ['T', 'P', 'T', 'P', 'tie']),
      (v, i) => (i >= 3 ? null : (['right', 'wrong', 'unsure'] as const)[(v + i) % 3]!),
    );
    await writeFile(join(dir, 'm.txt'), mixed);
    // 12 guesses, 4 of them named right: no evidence they could tell, but too few to show they couldn't.
    const unclear = await run(['tally', 'g.html', 'm.txt']);
    expect(unclear.stdout).toMatch(/Blinding {2}❔ unclear/);
    expect(unclear.stdout).toMatch(/4 unsure/);
    expect(unclear.stdout).toMatch(/the 95% range reaches 70% or more/);
    expect(JSON.parse((await run(['tally', 'g.html', 'm.txt', '--json'])).stdout).blinding.status).toBe('unclear');

    // 10 voters guess on all 5 questions, right half the time: the blind held.
    const ten = Array.from({ length: 10 }, (): ('T' | 'P' | Choice)[] => ['T', 'P', 'T', 'P', 'tie']);
    await writeFile(join(dir, 'h.txt'), ballots(trial, mapping, ten, (v, i) => ((v + i) % 2 === 0 ? 'right' : 'wrong')));
    const held = await run(['tally', 'g.html', 'h.txt']);
    expect(held.stdout).toMatch(/Blinding {2}✅ held/);
    expect(held.stdout).toMatch(/the 95% range stays below 70%/);

    // Every guess "can't tell": held.
    await writeFile(join(dir, 'u.txt'), ballots(trial, mapping, ten, () => 'unsure'));
    const unsure = await run(['tally', 'g.html', 'u.txt']);
    expect(unsure.stdout).toMatch(/Blinding {2}✅ held/);
    expect(unsure.stdout).toMatch(/Every guess was "can't tell"/);
  });

  it('says when right guesses may come from judging quality rather than style', async () => {
    expect((await run(sealArgs('--treatment-label', 'HR bot', '--out', 'q.html'))).code).toBe(0);
    const trial = await readTrial('q.html');
    const mapping = await unsealMapping(trial);
    // Every voter picks HR bot and then names the answer they picked: all guesses right, all follow the pick.
    const lines = ballots(trial, mapping, Array.from({ length: 4 }, () => ['T', 'T', 'T', 'T', 'T']), () => 'right');
    await writeFile(join(dir, 'q.txt'), lines);
    const res = await run(['tally', 'q.html', 'q.txt']);
    expect(res.stdout).toMatch(/Blinding {2}⚠️ {2}broken/);
    expect(res.stdout).toMatch(/they named the one they picked 20 of 20 times \(100%\)/);
    expect(res.stdout).toMatch(/may simply have guessed that the better answer came from HR bot/);
    const json = JSON.parse((await run(['tally', 'q.html', 'q.txt', '--json'])).stdout);
    expect(json.blinding).toMatchObject({ followsPick: { matched: 20, of: 20 }, byQuality: true });
  });

  it('explains "can\'t tell yet", shows "about the same", and hides early numbers', async () => {
    expect((await run(sealArgs('--treatment-label', 'HR bot', '--treatment-cost', '0.1', '--placebo-cost', '0.001', '--predict', '3', '--out', 'v.html'))).code).toBe(0);
    const trial = await readTrial('v.html');
    const mapping = await unsealMapping(trial);

    // One ballot: too early for the prediction and the cost per usable answer.
    await writeFile(join(dir, 'one.txt'), ballots(trial, mapping, [['T', 'P', 'T', 'tie', 'T']]));
    const early = await run(['tally', 'v.html', 'one.txt']);
    expect(early.stdout).toMatch(/Not enough votes yet/);
    expect(early.stdout).toMatch(/Prediction {2}predicted HR bot wins 3 of 5 · too early to compare/);
    expect(early.stdout).toMatch(/Cost per usable answer {2}too early/);
    expect(early.stdout).not.toMatch(/actual \d/);

    // Four ballots split evenly: no verdict yet, and how much one side would need.
    const split = Array.from({ length: 4 }, (_, v): ('T' | 'P')[] => ['T', 'P', 'T', 'P', v % 2 ? 'T' : 'P']);
    await writeFile(join(dir, 'split.txt'), ballots(trial, mapping, split));
    const cant = await run(['tally', 'v.html', 'split.txt']);
    expect(cant.stdout).toMatch(/🤷 Can't tell yet\./);
    expect(cant.stdout).toMatch(/With 20 decisive votes, one side needs at least \d+% of them for a verdict; HR bot has 50%\./);
    expect(cant.stdout).toMatch(/not that the two are equal/);
    expect(cant.stdout).toMatch(/actual \d/);

    // Hundreds of evenly split votes: about the same.
    const ids = new Set<string>();
    const many: string[] = [];
    for (let v = 0; ids.size < 160; v++) {
      const voter = (v.toString(32).padStart(4, 'a').replace(/[0-9]/g, (d) => 'abcdefghij'[Number(d)]!) + 'aaaa').slice(0, 4).replace(/[^a-z2-7]/g, 'a');
      if (ids.has(voter)) continue;
      ids.add(voter);
      many.push(
        encodeBallot({
          version: 1,
          fp: trial.fingerprint.slice(0, 6),
          voter,
          choices: trial.items.map((_, i) => ((v + i) % 2 === 0 ? mapping.treatment[i]! : mapping.treatment[i] === 'A' ? 'B' : 'A')),
        }),
      );
    }
    await writeFile(join(dir, 'many.txt'), many.join('\n'));
    const same = await run(['tally', 'v.html', 'many.txt', '--json']);
    expect(JSON.parse(same.stdout).verdict).toBe('similar');
    const sameText = await run(['tally', 'v.html', 'many.txt']);
    expect(sameText.stdout).toMatch(/🟰 About the same\./);
    expect(sameText.stdout).toMatch(/between 40% and 60%/);
  });

  it('warns about ballot codes it cannot read instead of dropping them silently', async () => {
    expect((await run(sealArgs('--out', 'w.html'))).code).toBe(0);
    const trial = await readTrial('w.html');
    const mapping = await unsealMapping(trial);
    const good = ballots(trial, mapping, [['T', 'P', 'T', 'P', 'T']]);
    // A code cut short by a chat client (no checksum) still starts like a ballot.
    const cut = `SP1.${trial.fingerprint.slice(0, 6)}.zzzz.ab`;
    await writeFile(join(dir, 'w.txt'), `${good}\nBob: ${cut}\n`);
    const res = await run(['tally', 'w.html', 'w.txt']);
    expect(res.code).toBe(0);
    expect(res.stdout).toMatch(/1 ballot code could not be read and is not counted \(e\.g\. "SP1\./);
    expect(res.stdout).toMatch(/copy the code again, as one unbroken line/);
  });

  it('warns about style tells when sealing and in the report', async () => {
    const long = (q: string) =>
      `**Short answer:** see section 5.1 of the handbook [1].\n\n- First, open the portal and find "${q}".\n- Then fill in every field and attach the receipts.\n- Finally submit it for approval; your manager is notified automatically.\n\nAccording to the policy, requests are reviewed within five business days.`;
    await writeFile(join(dir, 'real.json'), JSON.stringify(QUESTIONS.map((q) => long(q))));
    await writeFile(join(dir, 'plain.json'), JSON.stringify(QUESTIONS.map((q) => `Ask HR about ${q.toLowerCase()}`)));
    const sealed = await run([
      'seal', '--questions', 'q.txt', '--treatment', 'file:real.json', '--treatment-label', 'Acme',
      '--placebo', 'file:plain.json', '--out', 't.html',
    ]);
    expect(sealed.code, sealed.stderr).toBe(0);
    expect(sealed.stderr).toMatch(/Blinding risks/);
    expect(sealed.stderr).toMatch(/Length: Acme answers are [\d.]+× longer \(median \d+ vs \d+ chars\)/);
    expect(sealed.stderr).toMatch(/Formatting: 100% of Acme answers vs 0% of Sugar pill answers/);
    expect(sealed.stderr).toMatch(/Hint: /);

    const trial = await readTrial('t.html');
    const mapping = await unsealMapping(trial);
    await writeFile(join(dir, 'b.txt'), ballots(trial, mapping, [['T', 'T', 'T', 'P', 'tie']]));
    const report = await run(['tally', 't.html', 'b.txt']);
    expect(report.stdout).toMatch(/Style tells/);
    expect(report.stdout).toMatch(/Length: Acme answers are/);
    expect(report.stdout).toMatch(/differ in style/);

    // The default fake arms answer in the same style: no risks block.
    const same = await run(sealArgs('--out', 'same.html'));
    expect(same.stderr).not.toMatch(/Blinding risks/);
  });

  it('keeps creator-sealed results closed without the reveal code', async () => {
    const sealed = await run(sealArgs('--reveal', 'creator', '--out', 'c.html'));
    expect(sealed.code).toBe(0);
    const code = /Reveal code\s+(\S+)/.exec(sealed.stdout)?.[1];
    expect(code).toBeTruthy();
    expect(sealed.stdout).toMatch(/not stored anywhere/);
    const trial = await readTrial('c.html');
    expect(JSON.stringify(trial)).not.toContain(code!);
    const mapping = await unsealMapping(trial, code);
    await writeFile(join(dir, 'b.txt'), ballots(trial, mapping, [['P', 'P', 'P', 'P', 'P']]));

    expect((await run(['tally', 'c.html', 'b.txt'])).code).toBe(2);
    const wrong = await run(['tally', 'c.html', 'b.txt', '--code', 'AAAA-AAAA-AAAA']);
    expect(wrong.code).toBe(1);
    expect(wrong.stderr).toMatch(/Wrong reveal code/);
    const ok = await run(['tally', 'c.html', 'b.txt', '--code', code!, '--json']);
    expect(ok.code).toBe(0);
    expect(JSON.parse(ok.stdout).votes.placebo).toBe(5);
  });

  it('asks command arms again by default and reuses their answers with --cache', async () => {
    const count = join(dir, 'count.txt');
    await writeFile(count, '');
    const env = { COUNT_FILE: count };
    expect((await run(sealArgs('--out', 'a.html'), { env })).code).toBe(0);
    expect((await readFile(count, 'utf8')).length).toBe(10);
    // The command's code may have changed behind the same command line: ask again.
    const again = await run(sealArgs('--out', 'b.html'), { env });
    expect((await readFile(count, 'utf8')).length).toBe(20);
    expect(again.stderr).not.toMatch(/cached/);
    // --cache reuses the saved answers and says how old they are.
    const cached = await run(sealArgs('--out', 'c.html', '--cache'), { env });
    expect(cached.code, cached.stderr).toBe(0);
    expect((await readFile(count, 'utf8')).length).toBe(20);
    expect(cached.stderr).toMatch(/5 answers, 5 cached \(oldest under a minute old\)/);
    expect((await run(sealArgs('--cache', '--no-cache'))).code).toBe(2);
  });

  it('warns when a one-per-line question file looks like it split a question in two', async () => {
    await writeFile(join(dir, 'q2.txt'), 'Summarize this email:\nHi team, the launch moved to Friday.\nWhat is our refund policy?\n');
    const res = await run(['seal', '--questions', 'q2.txt', '--treatment', `cmd:node "${AGENT}" REAL`, '--placebo', `node "${AGENT}" PILL`, '--out', 'x.html']);
    expect(res.code, res.stderr).toBe(0);
    expect(res.stderr).toMatch(/Read 3 questions from q2\.txt \(one per line\)/);
    expect(res.stderr).toMatch(/Line 1 ends with a colon/);
    expect(res.stderr).toMatch(/put a line containing only --- between questions/);
  });

  it('sends header flags to http arms but never stores them or the host in the envelope', async () => {
    const seen: (string | undefined)[] = [];
    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      seen.push(req.headers['x-api-token'] as string | undefined);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ answer: `served: ${(JSON.parse(raw) as { question: string }).question}` }));
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    try {
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/ask`;
      const res = await run(
        ['seal', '--questions', 'q.txt', '--treatment', url, '--treatment-header', 'X-Api-Token: ${API_TOKEN}', '--placebo', `node "${AGENT}" PILL`, '--out', 'h.html'],
        { env: { API_TOKEN: 'tok-VERY-SECRET' } },
      );
      expect(res.code, res.stderr).toBe(0);
      expect(seen).toEqual(Array(5).fill('tok-VERY-SECRET'));
      const html = await readFile(join(dir, 'h.html'), 'utf8');
      expect(html).not.toContain('tok-VERY-SECRET');
      expect(html).not.toContain('127.0.0.1');
      expect((await readTrial('h.html')).treatment.source).toBe('http');
      expect(res.stdout + res.stderr).not.toContain('tok-VERY-SECRET');

      const missing = await run(['seal', '--questions', 'q.txt', '--treatment', url, '--treatment-header', 'X-Api-Token: ${NOT_SET_ANYWHERE}', '--placebo', 'cmd:x']);
      expect(missing.code).toBe(1);
      expect(missing.stderr).toMatch(/--treatment-header X-Api-Token: environment variable NOT_SET_ANYWHERE is not set/);
      const onCmd = await run(sealArgs('--placebo-header', 'X-A: b'));
      expect(onCmd.code).toBe(1);
      expect(onCmd.stderr).toMatch(/--placebo-header works only with http\(s\):\/\/ and openai: arms/);
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });

  it('aborts on failed questions unless --skip-failed', async () => {
    const env = { FAIL_ON: 'VPN' };
    const failed = await run(sealArgs('--retries', '1'), { env });
    expect(failed.code).toBe(1);
    expect(failed.stderr).toMatch(/1 of 5 questions failed/);
    expect(failed.stderr).toMatch(/4\. How do I reset my VPN token\?/);
    expect(failed.stderr).toMatch(/boom: refused \(after 2 attempts\)/);
    expect(failed.stderr).toMatch(/rerun with --cache to reuse them/);

    const skipped = await run(sealArgs('--skip-failed', '--predict', '5', '--out', 's.html'), { env });
    expect(skipped.code, skipped.stderr).toBe(0);
    expect(skipped.stderr).toMatch(/Skipping 1 failed question/);
    expect(skipped.stderr).toMatch(/--predict 5 lowered to 4/);
    const trial = await readTrial('s.html');
    expect(trial.items).toHaveLength(4);
    expect(trial.prediction).toBe(4);
  });

  it('uses file: answers and a clear error for a missing template', async () => {
    await writeFile(join(dir, 'pill.json'), JSON.stringify(QUESTIONS.map((q) => ({ answer: `canned ${q}` }))));
    const res = await run(['seal', '--questions', 'q.txt', '--treatment', `node "${AGENT}" REAL`, '--placebo', 'file:pill.json', '--out', 'f.html']);
    expect(res.code, res.stderr).toBe(0);
    const trial = await readTrial('f.html');
    expect(trial.placebo.source).toBe('file:pill.json');
    expect(trial.placebo.medianLatencyMs).toBeUndefined();

    const missing = await run(sealArgs(), { env: { SUGARPILL_TEMPLATE: 'nope.html' } });
    expect(missing.code).toBe(1);
    expect(missing.stderr).toMatch(/SUGARPILL_TEMPLATE points to a missing file/);
  });
});
