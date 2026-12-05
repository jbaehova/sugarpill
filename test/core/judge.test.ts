import { describe, expect, it } from 'vitest';
import {
  combineJudgeReadings,
  judgeAgreement,
  judgePrompt,
  parseJudgeReply,
  replyToChoice,
  sealTrial,
  unsealMapping,
  type Ballot,
  type Choice,
  type Mapping,
  type Trial,
} from '../../src/core';

async function trialOf(n: number): Promise<{ trial: Trial; mapping: Mapping }> {
  const { trial } = await sealTrial({
    title: 'Judge test',
    treatment: { label: 'T' },
    placebo: { label: 'P' },
    reveal: 'immediate',
    items: Array.from({ length: n }, (_, i) => ({ question: `Q${i}`, treatment: `t${i}`, placebo: `p${i}` })),
  });
  return { trial, mapping: await unsealMapping(trial) };
}

const pickT = (m: Mapping, i: number): Choice => m.treatment[i]!;
const pickP = (m: Mapping, i: number): Choice => (m.treatment[i] === 'A' ? 'B' : 'A');
const ballot = (voter: string, choices: (Choice | null)[]): Ballot => ({ version: 1, fp: 'aaaaaa', voter, choices });

describe('judge helpers', () => {
  it('builds a blind prompt and parses replies', () => {
    const prompt = judgePrompt('Why?', 'first answer', 'second answer');
    expect(prompt).toContain('<answer_1>\nfirst answer\n</answer_1>');
    expect(prompt).not.toMatch(/treatment|placebo|sugar/i);
    expect(parseJudgeReply('Reasoning... Answer 1 cites policy.\n\n2')).toBe('second');
    expect(parseJudgeReply('BOTH')).toBe('both');
    expect(parseJudgeReply('neither.')).toBe('neither');
    expect(parseJudgeReply('no idea')).toBeNull();
  });

  it('prefers a verdict-only line and refuses to guess from prose', () => {
    expect(parseJudgeReply('Answer 1 is vague.\n\n**Verdict:** 2')).toBe('second');
    expect(parseJudgeReply('2\n\nLet me know if you need more detail on answer 1.')).toBe('second');
    expect(parseJudgeReply('Final answer: BOTH.')).toBe('both');
    expect(parseJudgeReply('The better answer is 2.')).toBe('second');
    // Prose naming several options is not a verdict.
    expect(parseJudgeReply('Hard to say: answers 1 and 2 both have merits.')).toBeNull();
    expect(parseJudgeReply('Answer 1 is fine, answer 2 is not.')).toBeNull();
  });

  it('maps replies back to canonical sides and drops position-biased readings', () => {
    expect(replyToChoice('first', 'B')).toBe('B');
    expect(replyToChoice('second', 'B')).toBe('A');
    expect(replyToChoice('both', 'A')).toBe('tie');
    const r = combineJudgeReadings(['A', 'A', 'tie', null], ['A', 'B', 'tie', 'B']);
    expect(r).toEqual({ choices: ['A', null, 'tie', null], consistent: 2, inconsistent: 1, failed: 1 });
  });
});

describe('judgeAgreement', () => {
  it('trusts a judge that matches the human majority', async () => {
    const { trial, mapping } = await trialOf(12);
    const humanChoice = (i: number) => (i % 3 === 0 ? pickP(mapping, i) : i % 3 === 1 ? pickT(mapping, i) : 'tie');
    const humans = ['h1aa', 'h2aa', 'h3aa'].map((v) => ballot(v, trial.items.map((_, i) => humanChoice(i))));
    const judge = [ballot('jjjj', trial.items.map((_, i) => humanChoice(i)))];
    const r = judgeAgreement(trial, mapping, humans, judge);
    expect(r).toMatchObject({ items: 12, agree: 12, rate: 1, status: 'trust', voteRate: 1 });
    expect(r.kappa).toBeCloseTo(1, 9);
  });

  it('flags a judge that always prefers one arm', async () => {
    const { trial, mapping } = await trialOf(12);
    const humans = ['h1aa', 'h2aa'].map((v) => ballot(v, trial.items.map((_, i) => (i % 2 ? pickT(mapping, i) : pickP(mapping, i)))));
    const judge = [ballot('jjjj', trial.items.map((_, i) => pickT(mapping, i)))];
    const r = judgeAgreement(trial, mapping, humans, judge);
    expect(r.items).toBe(12);
    expect(r.rate).toBe(0.5);
    expect(r.status).toBe('weak');
    expect(r.kappa!).toBeLessThanOrEqual(0.01);
  });

  it('skips items without a clear human majority or a judge pick', async () => {
    const { trial, mapping } = await trialOf(4);
    const humans = [
      ballot('h1aa', [pickT(mapping, 0), pickT(mapping, 1), null, pickT(mapping, 3)]),
      ballot('h2aa', [pickP(mapping, 0), pickT(mapping, 1), null, pickT(mapping, 3)]),
    ];
    const judge = [ballot('jjjj', [pickT(mapping, 0), pickT(mapping, 1), pickT(mapping, 2), null])];
    const r = judgeAgreement(trial, mapping, humans, judge);
    expect(r.items).toBe(1); // item 0 tied, item 2 no humans, item 3 no judge
    expect(r.status).toBe('too-few');
    expect(judgeAgreement(trial, mapping, [], []).rate).toBeNull();
  });
});
