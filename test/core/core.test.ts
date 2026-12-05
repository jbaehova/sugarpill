import { describe, expect, it } from 'vitest';
import {
  emojiLine,
  encodeBallot,
  exactInterval,
  extractTrial,
  injectTrial,
  newVoterId,
  parseBallots,
  parseTrial,
  sealTrial,
  signTestP,
  tally,
  unsealMapping,
  verifyTrial,
  wilson,
  type Ballot,
  type Choice,
  type Mapping,
  type Trial,
  type TrialDraft,
} from '../../src/core';
import { canonicalJson } from '../../src/core/util';

function draft(n = 6, overrides: Partial<TrialDraft> = {}): TrialDraft {
  return {
    title: 'HR assistant vs sugar pill',
    treatment: { label: 'Company AI', costPerAnswer: 0.14 },
    placebo: { label: 'Small model', costPerAnswer: 0.001 },
    currency: 'USD',
    prediction: Math.min(4, n),
    reveal: 'immediate',
    items: Array.from({ length: n }, (_, i) => ({
      question: `Question ${i + 1}?`,
      treatment: `Real answer ${i + 1}`,
      placebo: `Plain answer ${i + 1}`,
    })),
    ...overrides,
  };
}

/** Build a ballot that picks the treatment on the given item indexes, placebo elsewhere. */
function ballotFor(trial: Trial, mapping: Mapping, voter: string, pick: (i: number) => 'T' | 'P' | Choice): Ballot {
  return {
    version: 1,
    fp: trial.fingerprint.slice(0, 6),
    voter,
    choices: trial.items.map((_, i) => {
      const p = pick(i);
      const side = mapping.treatment[i]!;
      if (p === 'T') return side;
      if (p === 'P') return side === 'A' ? 'B' : 'A';
      return p;
    }),
  };
}

describe('seal', () => {
  it('round-trips the mapping in immediate mode and keeps answers with their arm', async () => {
    const { trial, revealCode } = await sealTrial(draft());
    expect(revealCode).toBeUndefined();
    expect(trial.sealed.kdf).toBe('raw');
    expect(await verifyTrial(trial)).toBe(true);
    const mapping = await unsealMapping(trial);
    trial.items.forEach((item, i) => {
      const side = mapping.treatment[i]!;
      expect(item.answers[side]).toBe(`Real answer ${i + 1}`);
      expect(item.answers[side === 'A' ? 'B' : 'A']).toBe(`Plain answer ${i + 1}`);
    });
    // The serialized trial must not contain the arm of any answer in plain text.
    expect(JSON.stringify(trial)).not.toMatch(/"treatment":\s*\[/);
  });

  it('needs the reveal code in creator mode and rejects a wrong one', async () => {
    const { trial, revealCode } = await sealTrial(draft(4, { reveal: 'creator' }));
    expect(revealCode).toMatch(/^[A-Z2-7]{4}-[A-Z2-7]{4}-[A-Z2-7]{4}$/);
    expect(trial.sealed.kdf).toBe('PBKDF2');
    expect(trial.sealed.key).toBeUndefined();
    expect(JSON.stringify(trial)).not.toContain(revealCode!.replace(/-/g, ''));
    await expect(unsealMapping(trial)).rejects.toThrow(/reveal code/);
    await expect(unsealMapping(trial, 'AAAA-AAAA-AAAA')).rejects.toThrow(/Wrong reveal code/);
    const loose = ' ' + revealCode!.toLowerCase().replace(/-/g, ' ') + ' ';
    const mapping = await unsealMapping(trial, loose);
    expect(mapping.treatment).toHaveLength(4);
  });

  it('detects tampering through the fingerprint', async () => {
    const { trial } = await sealTrial(draft());
    const edited: Trial = { ...trial, items: trial.items.map((it, i) => (i === 0 ? { ...it, question: 'Edited?' } : it)) };
    expect(await verifyTrial(edited)).toBe(false);
    const predicted: Trial = { ...trial, prediction: 6 };
    expect(await verifyTrial(predicted)).toBe(false);
  });

  it('rejects invalid drafts', async () => {
    await expect(sealTrial(draft(1))).rejects.toThrow(/at least 2/);
    await expect(sealTrial(draft(3, { title: '  ' }))).rejects.toThrow(/title/);
    await expect(sealTrial(draft(3, { prediction: 9 }))).rejects.toThrow(/prediction/);
    const bad = draft(3);
    bad.items[1]!.placebo = ' ';
    await expect(sealTrial(bad)).rejects.toThrow(/Question 2/);
  });

  it('validates trial shape', async () => {
    const { trial } = await sealTrial(draft());
    expect(parseTrial(JSON.parse(JSON.stringify(trial)))).toEqual(trial);
    expect(() => parseTrial({ format: 'other' })).toThrow(/format/);
    expect(() => parseTrial({ ...trial, items: [] })).toThrow(/items/);
  });

  it('canonical JSON sorts keys and drops undefined', () => {
    expect(canonicalJson({ b: 1, a: [1, { d: undefined, c: 'x' }] })).toBe('{"a":[1,{"c":"x"}],"b":1}');
  });
});

describe('ballots', () => {
  it('encodes and finds codes in noisy pasted text', () => {
    const b: Ballot = { version: 1, fp: '3f9a2c', voter: 'k7xq', choices: ['A', 'B', 'tie', 'neither', null] };
    const code = encodeBallot(b);
    expect(code).toMatch(/^SP1\.3f9a2c\.k7xq\.abtn-\.[0-9a-z]{2}$/);
    const chat = `[10:02] Minji: done!\n💊🍬⬜⬛▫️\n${code}\n[10:05] Joe: lol`;
    const parsed = parseBallots(chat, { fp: '3f9a2c', itemCount: 5 });
    expect(parsed.ballots).toEqual([b]);
    expect(parsed.rejected).toEqual([]);
  });

  it('rejects bad checksums, other trials and wrong lengths; dedups voters', () => {
    const mk = (voter: string, choices: Choice[], fp = 'aaaaaa') => encodeBallot({ version: 1, fp, voter, choices });
    const good1 = mk('aaaa', ['A', 'A']);
    const good1again = mk('aaaa', ['B', 'B']);
    const good2 = mk('bbbb', ['A', 'B']);
    const otherTrial = mk('cccc', ['A', 'B'], 'bbbbbb');
    const tooLong = mk('dddd', ['A', 'B', 'A']);
    const corrupted = good2.slice(0, -2) + (good2.endsWith('zz') ? 'yy' : 'zz');
    const text = [good1, good2, otherTrial, tooLong, corrupted, good1again].join(' ');
    const parsed = parseBallots(text, { fp: 'aaaaaa', itemCount: 2 });
    expect(parsed.ballots.map((b) => [b.voter, b.choices])).toEqual([
      ['bbbb', ['A', 'B']],
      ['aaaa', ['B', 'B']],
    ]);
    expect(parsed.duplicates).toBe(1);
    expect(parsed.rejected.map((r) => r.reason).sort()).toEqual(['checksum', 'length', 'other-trial']);
  });

  it('accepts codes whose case was changed by a messenger', () => {
    const code = encodeBallot({ version: 1, fp: 'abc123', voter: 'wxyz', choices: ['A', 'tie'] });
    expect(parseBallots(code.toUpperCase()).ballots).toHaveLength(1);
  });

  it('makes voter ids and emoji lines', () => {
    expect(newVoterId()).toMatch(/^[a-z2-7]{4}$/);
    const mapping: Mapping = { treatment: ['A', 'B', 'A', 'A', 'B'] };
    expect(emojiLine(['A', 'A', 'tie', 'neither', null], mapping)).toBe('💊🍬⬜⬛▫️');
    expect(emojiLine(['A', null])).toBe('🔒▫️');
  });
});

describe('stats', () => {
  it('exact interval agrees with the sign test at the 5% line', () => {
    const cp = exactInterval(8, 10);
    expect(cp.low).toBeCloseTo(0.4439, 3);
    expect(cp.high).toBeCloseTo(0.9748, 3);
    expect(exactInterval(0, 10).low).toBe(0);
    expect(exactInterval(10, 10).high).toBe(1);
    for (let n = 1; n <= 60; n++) {
      for (let k = 0; k <= n; k++) {
        const { low, high } = exactInterval(k, n);
        const excludesHalf = low > 0.5 || high < 0.5;
        const p = signTestP(k, n);
        if (Math.abs(p - 0.05) > 1e-9) expect(excludesHalf, `k=${k} n=${n} p=${p}`).toBe(p < 0.05);
      }
    }
  });

  it('matches known Wilson and sign-test values', () => {
    const w = wilson(8, 10);
    expect(w.low).toBeCloseTo(0.4902, 3);
    expect(w.high).toBeCloseTo(0.9433, 3);
    expect(signTestP(8, 10)).toBeCloseTo(0.109375, 6);
    expect(signTestP(5, 10)).toBe(1);
    expect(signTestP(0, 20)).toBeCloseTo(2 * 0.5 ** 20, 12);
    expect(signTestP(0, 0)).toBe(1);
  });

  it('declares a winner only when the interval clears 50%', async () => {
    const { trial } = await sealTrial(draft(8, { prediction: 7 }));
    const mapping = await unsealMapping(trial);
    const strong = Array.from({ length: 6 }, (_, v) => ballotFor(trial, mapping, `v${'abcdef'[v]}aa`, () => 'T'));
    const result = tally(trial, mapping, strong);
    expect(result.ballots).toBe(6);
    expect(result.decisive).toBe(48);
    expect(result.winRate).toBe(1);
    expect(result.verdict).toBe('treatment');
    expect(result.itemsWon).toEqual({ treatment: 8, placebo: 0, tie: 0 });
    expect(result.prediction).toEqual({ predicted: 7, actual: 8, of: 8 });
    expect(result.costMultiple).toBeCloseTo(140, 6);
    expect(result.warnings).toContain('clustered');

    const even = Array.from({ length: 6 }, (_, v) =>
      ballotFor(trial, mapping, `v${'abcdef'[v]}bb`, (i) => ((i + v) % 2 === 0 ? 'T' : 'P')),
    );
    expect(tally(trial, mapping, even).verdict).toBe('cant-tell');

    const placeboWins = Array.from({ length: 6 }, (_, v) => ballotFor(trial, mapping, `v${'abcdef'[v]}cc`, () => 'P'));
    expect(tally(trial, mapping, placeboWins).verdict).toBe('placebo');
  });

  it('handles empty and thin data', async () => {
    const { trial } = await sealTrial(draft(3, { treatment: { label: 'X' }, placebo: { label: 'Y' } }));
    const mapping = await unsealMapping(trial);
    const none = tally(trial, mapping, []);
    expect(none.verdict).toBe('not-enough');
    expect(none.winRate).toBeNull();
    expect(none.ci).toBeNull();
    expect(none.costMultiple).toBeNull();
    expect(none.warnings).toEqual(expect.arrayContaining(['few-votes', 'few-items']));

    const neither = ballotFor(trial, mapping, 'nnnn', () => 'neither');
    const wrongLength: Ballot = { version: 1, fp: 'x', voter: 'zzzz', choices: ['A'] };
    const r = tally(trial, mapping, [neither, wrongLength]);
    expect(r.ballots).toBe(1);
    expect(r.neitherRate).toBe(1);
    expect(r.warnings).toContain('many-neither');
  });

  it('is reproducible', async () => {
    const { trial } = await sealTrial(draft(6));
    const mapping = await unsealMapping(trial);
    const ballots = Array.from({ length: 5 }, (_, v) =>
      ballotFor(trial, mapping, `r${'abcde'[v]}aa`, (i) => (i % 3 === 0 ? 'P' : 'T')),
    );
    expect(tally(trial, mapping, ballots)).toEqual(tally(trial, mapping, ballots));
  });
});

describe('html envelope', () => {
  const template = `<!doctype html><html><head><script id="sugarpill-trial" type="application/json">null</script></head><body><div id="app"></div><script type="module">console.log(1)</script></body></html>`;

  it('injects and extracts trials with hostile answer text', async () => {
    const d = draft(2);
    d.items[0]!.treatment = 'Use </script><script>alert(1)</script> and $& and $1 \u2028 too';
    const { trial } = await sealTrial(d);
    const html = injectTrial(template, trial);
    expect(html.match(/<\/script>/g)).toHaveLength(2);
    expect(html).toContain('console.log(1)');
    const back = extractTrial(html)!;
    expect(back).toEqual(trial);
    expect(await verifyTrial(back)).toBe(true);
    expect(extractTrial(injectTrial(html, null))).toBeNull();
  });

  it('fails clearly on a non-envelope', () => {
    expect(() => injectTrial('<html></html>', null)).toThrow(/sugarpill-trial/);
    expect(() => extractTrial('<html></html>')).toThrow(/envelope/);
  });
});
