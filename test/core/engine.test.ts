import { describe, expect, it } from 'vitest';
import {
  anytimeInterval,
  BLIND_HELD_MAX,
  detectTells,
  encodeBallot,
  eValue,
  exactInterval,
  parseBallots,
  plannedThreshold,
  sealTrial,
  signTestP,
  tally,
  thresholdShare,
  unsealMapping,
  type Ballot,
  type Choice,
  type Guess,
  type Mapping,
  type Trial,
  type TrialDraft,
} from '../../src/core';
import { mulberry32 } from '../../src/core/util';

function draft(n: number, overrides: Partial<TrialDraft> = {}): TrialDraft {
  return {
    title: 'Engine test',
    treatment: { label: 'Company AI', costPerAnswer: 0.1 },
    placebo: { label: 'Small model', costPerAnswer: 0.001 },
    reveal: 'immediate',
    items: Array.from({ length: n }, (_, i) => ({
      question: `Question ${i + 1}?`,
      treatment: `Answer one for ${i + 1}`,
      placebo: `Answer two for ${i + 1}`,
    })),
    ...overrides,
  };
}

type Pick = 'T' | 'P' | 'tie' | 'neither';
const other = (s: 'A' | 'B') => (s === 'A' ? 'B' : 'A');

function ballot(trial: Trial, mapping: Mapping, voter: string, pick: (i: number) => Pick, guess?: (i: number) => 'right' | 'wrong' | 'unsure' | null): Ballot {
  const choices: Choice[] = trial.items.map((_, i) => {
    const p = pick(i);
    const side = mapping.treatment[i]!;
    return p === 'T' ? side : p === 'P' ? other(side) : p;
  });
  const b: Ballot = { version: guess ? 2 : 1, fp: trial.fingerprint.slice(0, 6), voter, choices };
  if (guess) {
    b.guesses = trial.items.map((_, i): Guess | null => {
      const g = guess(i);
      const side = mapping.treatment[i]!;
      return g === null ? null : g === 'unsure' ? 'unsure' : g === 'right' ? side : other(side);
    });
  }
  return b;
}

const voterId = (i: number) => 'abcdefghijklmnopqrstuvwxyz234567'[i % 32]! + 'aaa'.slice(0, 3 - Math.floor(i / 32)) + (i >= 32 ? 'b' : '');

describe('anytime-valid statistics', () => {
  it('confidence sequence and e-value agree on excluding 50%', () => {
    for (let n = 1; n <= 80; n++) {
      for (let k = 0; k <= n; k++) {
        const { low, high } = anytimeInterval(k, n);
        expect(low).toBeLessThanOrEqual(k / n + 1e-9);
        expect(high).toBeGreaterThanOrEqual(k / n - 1e-9);
        const excludes = low > 0.5 || high < 0.5;
        const e = eValue(k, n);
        if (Math.abs(e - 20) > 1e-6) expect(excludes, `k=${k} n=${n} e=${e}`).toBe(e >= 20);
      }
    }
  });

  it('is wider than a fixed-sample interval (the price of peeking freely)', () => {
    const a = anytimeInterval(60, 100);
    const x = exactInterval(60, 100);
    expect(a.low).toBeLessThan(x.low);
    expect(a.high).toBeGreaterThan(x.high);
  });

  it('keeps the false-alarm rate under 5% when results are checked after every vote', () => {
    const rand = mulberry32(42);
    const runs = 1500;
    const steps = 150;
    let anytimeAlarms = 0;
    let naiveAlarms = 0;
    for (let r = 0; r < runs; r++) {
      let k = 0;
      let anytime = false;
      let naive = false;
      for (let n = 1; n <= steps; n++) {
        if (rand() < 0.5) k++;
        if (!anytime && eValue(k, n) >= 20) anytime = true;
        if (!naive && n >= 10 && signTestP(k, n) < 0.05) naive = true;
        if (anytime && naive) break;
      }
      if (anytime) anytimeAlarms++;
      if (naive) naiveAlarms++;
    }
    expect(anytimeAlarms / runs).toBeLessThanOrEqual(0.05);
    // Peeking with a fixed-sample test raises false alarms well above 5%.
    expect(naiveAlarms / runs).toBeGreaterThan(0.12);
  });
});

describe('tally with the new engine', () => {
  it('widens the interval when voters, not questions, drive the result', async () => {
    const { trial } = await sealTrial(draft(20));
    const mapping = await unsealMapping(trial);
    const ballots = [0, 1, 2, 3].map((v) => ballot(trial, mapping, voterId(v), () => (v < 2 ? 'T' : 'P')));
    const r = tally(trial, mapping, ballots);
    expect(r.decisive).toBe(80);
    expect(r.winRate).toBe(0.5);
    expect(r.ci?.method).toBe('two-way-bootstrap');
    expect(r.ci!.low).toBeLessThan(0.3);
    expect(r.ci!.high).toBeGreaterThan(0.7);
    expect(r.verdict).toBe('cant-tell');
  });

  it('marks per-item winners clear only with strong evidence', async () => {
    const { trial } = await sealTrial(draft(5));
    const mapping = await unsealMapping(trial);
    const six = Array.from({ length: 6 }, (_, v) => ballot(trial, mapping, voterId(v), () => 'T'));
    expect(tally(trial, mapping, six).items.every((i) => i.winner === 'treatment' && !i.clear)).toBe(true);
    const ten = Array.from({ length: 10 }, (_, v) => ballot(trial, mapping, voterId(v), () => 'T'));
    expect(tally(trial, mapping, ten).items.every((i) => i.clear)).toBe(true);
  });

  it('reports usable-answer ranges and cost per usable answer', async () => {
    const { trial } = await sealTrial(draft(4));
    const mapping = await unsealMapping(trial);
    const picks: Pick[] = ['T', 'P', 'tie', 'neither'];
    const r = tally(trial, mapping, [ballot(trial, mapping, 'aaaa', (i) => picks[i]!)]);
    // 4 votes: T usable known 2/4 (pick + both fine), unknown 1 (lost the P pick).
    expect(r.usable).toEqual({ treatment: { low: 0.5, high: 0.75 }, placebo: { low: 0.5, high: 0.75 } });
    expect(r.costPerUsable!.treatment.low).toBeCloseTo(0.1 / 0.75, 9);
    expect(r.costPerUsable!.treatment.high).toBeCloseTo(0.2, 9);
    expect(r.costPerUsable!.placebo.high).toBeCloseTo(0.002, 9);

    const noCost = await sealTrial(draft(3, { treatment: { label: 'X' }, placebo: { label: 'Y' } }));
    const m2 = await unsealMapping(noCost.trial);
    expect(tally(noCost.trial, m2, [ballot(noCost.trial, m2, 'bbbb', () => 'T')]).costPerUsable).toBeNull();
    expect(tally(noCost.trial, m2, []).usable).toBeNull();
  });

  it('detects broken and held blinding from guesses', async () => {
    const { trial } = await sealTrial(draft(6));
    const mapping = await unsealMapping(trial);
    const guessed = (i: number) => i < 3; // three guesses per voter
    const knowing = Array.from({ length: 8 }, (_, v) =>
      ballot(trial, mapping, voterId(v), () => 'T', (i) => (guessed(i) ? 'right' : null)),
    );
    const broken = tally(trial, mapping, knowing);
    expect(broken.blinding).toMatchObject({ named: 24, correct: 24, incorrect: 0, status: 'broken', index: 1 });
    expect(broken.warnings).toContain('unblinded');

    const blind = Array.from({ length: 8 }, (_, v) =>
      ballot(trial, mapping, voterId(v), () => 'T', (i) => (!guessed(i) ? null : (i + v) % 3 === 0 ? 'unsure' : (i + v) % 2 ? 'right' : 'wrong')),
    );
    // 16 named guesses near chance: no sign that voters could tell, but too few to show the blind held.
    const unclear = tally(trial, mapping, blind);
    expect(unclear.blinding.status).toBe('unclear');
    expect(Math.abs(unclear.blinding.index!)).toBeLessThan(0.3);
    expect(unclear.warnings).not.toContain('unblinded');

    // 30 voters, 5 guesses each, near chance: the accuracy interval stays below BLIND_HELD_MAX.
    const many = Array.from({ length: 30 }, (_, v) =>
      ballot(trial, mapping, voterId(v), () => 'T', (i) => (i >= 5 ? null : (i + v) % 3 === 0 ? 'unsure' : (i + v) % 2 ? 'right' : 'wrong')),
    );
    const held = tally(trial, mapping, many);
    expect(held.blinding.status).toBe('held');
    expect(held.blinding.accuracyCi!.high).toBeLessThan(BLIND_HELD_MAX);

    // Everyone says "can't tell": held as soon as there are enough guesses.
    const unsure = Array.from({ length: 4 }, (_, v) => ballot(trial, mapping, voterId(v), () => 'T', (i) => (i < 3 ? 'unsure' : null)));
    expect(tally(trial, mapping, unsure).blinding).toMatchObject({ named: 0, unsure: 12, status: 'held', followsPick: null });

    const few = tally(trial, mapping, knowing.slice(0, 1));
    expect(few.blinding.status).toBe('too-few');
    expect(tally(trial, mapping, []).blinding).toMatchObject({ named: 0, index: null, accuracy: null, status: 'too-few' });
  });

  it('notes when correct guesses follow the voters\' own picks', async () => {
    const { trial } = await sealTrial(draft(6));
    const mapping = await unsealMapping(trial);
    // Every voter picks the real AI and guesses the answer they picked: right every time.
    const following = Array.from({ length: 4 }, (_, v) => ballot(trial, mapping, voterId(v), () => 'T', (i) => (i < 3 ? 'right' : null)));
    const r = tally(trial, mapping, following);
    expect(r.blinding).toMatchObject({ status: 'broken', followsPick: { matched: 12, of: 12 }, byQuality: true });
    // Guessing the answer they did NOT pick: still broken, but not explained by quality.
    const against = Array.from({ length: 4 }, (_, v) => ballot(trial, mapping, voterId(v), () => 'P', (i) => (i < 3 ? 'right' : null)));
    expect(tally(trial, mapping, against).blinding).toMatchObject({ status: 'broken', followsPick: { matched: 0, of: 12 }, byQuality: false });
    // "both fine" picks don't count toward followsPick.
    const ties = Array.from({ length: 4 }, (_, v) => ballot(trial, mapping, voterId(v), () => 'tie', (i) => (i < 3 ? 'right' : null)));
    expect(tally(trial, mapping, ties).blinding).toMatchObject({ followsPick: null, byQuality: false });
  });

  it('calls the two similar only when the whole range is within 10 points of 50%', async () => {
    const { trial } = await sealTrial(draft(2));
    const mapping = await unsealMapping(trial);
    // One voter per ballot and 2 items: no bootstrap, the anytime interval decides.
    const mk = (t: number, p: number) => {
      const out: ReturnType<typeof ballot>[] = [];
      let v = 0;
      for (let i = 0; i < t; i++) out.push(ballot(trial, mapping, voterId(v++), () => 'T'));
      for (let i = 0; i < p; i++) out.push(ballot(trial, mapping, voterId(v++), () => 'P'));
      return out;
    };
    const big = tally(trial, mapping, mk(500, 500));
    expect(big.verdict).toBe('similar');
    expect(big.ci!.low).toBeGreaterThanOrEqual(0.4);
    expect(big.ci!.high).toBeLessThanOrEqual(0.6);
    const small = tally(trial, mapping, mk(10, 10));
    expect(small.verdict).toBe('cant-tell');
    expect(small.threshold).toBe(thresholdShare(40));
    expect(small.decisiveShare).toBe(1);
  });

  it('uses an exact fixed-sample interval in fixed mode', async () => {
    const { trial } = await sealTrial(draft(20));
    const mapping = await unsealMapping(trial);
    // One judge-like ballot: 15 of 20 decisive picks for the real AI.
    const one = ballot(trial, mapping, 'jaaa', (i) => (i < 15 ? 'T' : 'P'));
    const anytime = tally(trial, mapping, [one]);
    const fixed = tally(trial, mapping, [one], { interval: 'fixed' });
    expect(anytime).toMatchObject({ verdict: 'cant-tell', mode: 'anytime' });
    expect(fixed).toMatchObject({ verdict: 'treatment', mode: 'fixed' });
    expect(fixed.ci!.method).toBe('exact');
    expect(fixed.pValue).toBeCloseTo(signTestP(15, 20), 12);
    expect(fixed.threshold).toBe(15 / 20);
    expect(anytime.threshold).toBe(17 / 20);
  });

  it('gives the share a side needs for a verdict, now and when planning', () => {
    expect(thresholdShare(9)).toBeNull();
    expect(thresholdShare(20)).toBe(17 / 20);
    expect(thresholdShare(100)).toBe(0.66);
    expect(thresholdShare(30, 'fixed')).toBe(21 / 30);
    for (const n of [10, 37, 58, 200]) {
      const k = Math.round(thresholdShare(n)! * n);
      expect(eValue(k, n)).toBeGreaterThanOrEqual(20);
      expect(eValue(k - 1, n)).toBeLessThan(20);
    }
    expect(plannedThreshold(10, 8)).toEqual({ decisive: 60, share: thresholdShare(60) });
    expect(plannedThreshold(10, 8, 1).decisive).toBe(80);
    expect(plannedThreshold(1, 1).share).toBeNull();
  });

  it('flags style tells that can break blinding', async () => {
    const d = draft(4);
    d.items = d.items.map((it, i) => ({
      ...it,
      treatment: `**Short answer:** see section 5.${i}.\n\n- step one\n- step two\n\nAccording to the handbook, ${'more detail '.repeat(20)}`,
      placebo: 'It depends on your company policy.',
    }));
    const { trial } = await sealTrial(d);
    const mapping = await unsealMapping(trial);
    const r = tally(trial, mapping, []);
    expect(r.tells.map((t) => t.code)).toEqual(['length', 'formatting', 'citations']);
    expect(r.warnings).toContain('style-tells');
  });
});

describe('detectTells', () => {
  it('finds self-reference and links, and ignores similar styles', () => {
    const pairs = [
      { treatment: "I couldn't find this in the documents I have access to.", placebo: 'Ask HR.' },
      { treatment: 'As an AI, see https://intranet.example/policy', placebo: 'Check the policy.' },
    ];
    const codes = detectTells(pairs).map((t) => t.code);
    expect(codes).toContain('self-reference');
    expect(codes).toContain('links');
    expect(detectTells([{ treatment: 'Same length answer', placebo: 'Same length answer!' }])).toEqual([]);
    expect(detectTells([])).toEqual([]);
  });
});

describe('SP2 ballot codes', () => {
  it('round-trip guesses and still accept SP1 codes', () => {
    const b: Ballot = { version: 2, fp: 'abc123', voter: 'wxyz', choices: ['A', 'B', 'tie', null], guesses: [null, 'A', 'unsure', null] };
    const code = encodeBallot(b);
    expect(code).toMatch(/^SP2\.abc123\.wxyz\.abt-\.-au-\.[0-9a-z]{2}$/);
    const old = encodeBallot({ version: 1, fp: 'abc123', voter: 'qqqq', choices: ['A', 'B', 'tie', 'neither'] });
    const parsed = parseBallots(`Here's mine: ${code}. And ${old}.`, { fp: 'abc123', itemCount: 4 });
    expect(parsed.rejected).toEqual([]);
    expect(parsed.ballots).toEqual([b, { version: 1, fp: 'abc123', voter: 'qqqq', choices: ['A', 'B', 'tie', 'neither'] }]);
  });

  it('rejects guesses whose length does not match and tampered codes', () => {
    const code = encodeBallot({ version: 2, fp: 'abc123', voter: 'wxyz', choices: ['A', 'B'], guesses: ['A', null] });
    const tampered = code.replace('.a-.', '.b-.');
    expect(parseBallots(tampered).rejected[0]?.reason).toBe('checksum');
    expect(() => encodeBallot({ version: 2, fp: 'abc123', voter: 'wxyz', choices: ['A', 'B'], guesses: ['A'] })).toThrow();
  });
});
