import { describe, expect, it } from 'vitest';
import { encodeBallot, parseBallots } from '../../src/core';
import type { Ballot, Choice, Guess } from '../../src/core';

const FP = '8e0c8d';
/** The ballot from the robustness check: 10 items, 5 skipped guesses in a row, an unsure guess. */
const CODE = 'SP2.8e0c8d.ukmf.abaanbbtba.-----ba--u.o4';
const opts = { fp: FP, itemCount: 10 };

const parse = (text: string, o: { fp?: string; itemCount?: number } = opts) => parseBallots(text, o);
const voters = (text: string, o?: { fp?: string; itemCount?: number }) => parse(text, o).ballots.map((b) => b.voter);
const reasons = (text: string, o?: { fp?: string; itemCount?: number }) => parse(text, o).rejected.map((r) => r.reason);

describe('parseBallots recovers codes damaged in transit', () => {
  const clean = parse(CODE).ballots[0]!;

  it('reads the undamaged code', () => {
    expect(clean).toMatchObject({ version: 2, fp: FP, voter: 'ukmf' });
    expect(parse(CODE).rejected).toEqual([]);
  });

  const damaged: [string, string][] = [
    ['smart dashes: "--" became an em dash', CODE.replace(/--/g, '—')],
    ['smart dashes: "--" became an en dash', CODE.replace(/--/g, '–')],
    ['every "-" became an en dash', CODE.replace(/-/g, '–')],
    ['minus signs and non-breaking hyphens', CODE.replace(/-/g, (_m) => '−').replace('−−u', '‑‑u')],
    ['mixed em and en dashes', 'SP2.8e0c8d.ukmf.abaanbbtba.——–ba—u.o4'],
    ['hard-wrapped by an email client', `${CODE.slice(0, 30)}\n${CODE.slice(30)}`],
    ['hard-wrapped with CRLF and a trailing space', `${CODE.slice(0, 30)} \r\n${CODE.slice(30)}`],
    ['wrapped inside an email quote', `> ${CODE.slice(0, 22)}\n> ${CODE.slice(22)}`],
    ['split by a space', `${CODE.slice(0, 25)} ${CODE.slice(25)}`],
    ['split inside the checksum', `${CODE.slice(0, -1)}\n${CODE.slice(-1)}`],
    ['zero-width space inserted', `${CODE.slice(0, 20)}​${CODE.slice(20)}`],
    ['zero-width space inside the fingerprint', `${CODE.slice(0, 6)}​${CODE.slice(6)}`],
    ['soft hyphen, word joiner, BOM and direction marks', `﻿${CODE.slice(0, 12)}­${CODE.slice(12, 18)}⁠${CODE.slice(18)}‎`],
    [
      'all of it at once',
      `> ${CODE.slice(0, 25)}\n> ${CODE.slice(25)}`.replace(/--/g, '—').replace('abaan', 'ab​aan'),
    ],
  ];
  for (const [name, text] of damaged) {
    it(name, () => {
      const r = parse(`Here is my ballot:\n${text}\nthanks!`);
      expect(r.rejected).toEqual([]);
      expect(r.ballots).toEqual([clean]);
    });
  }

  it('keeps the raw text of a recovered code that is then rejected for its trial or length', () => {
    const r = parse(CODE.replace(/--/g, '—'), { fp: 'ffffff' });
    expect(r.rejected).toEqual([{ raw: CODE.replace(/--/g, '—'), reason: 'other-trial' }]);
  });

  it('reads two codes glued together without a separator', () => {
    const other = encodeBallot({ version: 1, fp: FP, voter: 'm2pa', choices: Array(10).fill('A') });
    expect(voters(`${CODE}${other}`)).toEqual(['ukmf', 'm2pa']);
  });

  it('upper case and a trailing period still work', () => {
    expect(voters(`${CODE.replace(/--/g, '—').toUpperCase()}.`)).toEqual(['ukmf']);
  });
});

describe('parseBallots never accepts a corrupted code', () => {
  it('rejects a flipped choice by checksum', () => {
    expect(reasons(CODE.replace('abaan', 'abban'))).toEqual(['checksum']);
  });

  it('a flipped choice inside a damaged code is unreadable, not recovered', () => {
    expect(parse(CODE.replace('abaan', 'abban').replace(/--/g, '—')).ballots).toEqual([]);
    expect(reasons(CODE.replace('abaan', 'abban').replace(/--/g, '—'))).toEqual(['unreadable']);
    expect(reasons(`${CODE.replace('abaan', 'abban').slice(0, 30)}\n${CODE.slice(30)}`)).toEqual(['unreadable']);
  });

  it('no corrupted damaged code is ever read as a ballot (every single-letter flip)', () => {
    const damaged = CODE.replace(/--/g, '—');
    const body = 'SP2.8e0c8d.ukmf.'.length;
    let accepted = 0;
    for (let i = body; i < damaged.length - 3; i++) {
      for (const ch of 'abtnu') {
        if (damaged[i] === ch || !/[abtnu]/.test(damaged[i]!)) continue;
        const text = damaged.slice(0, i) + ch + damaged.slice(i + 1);
        accepted += parse(text).ballots.length;
      }
    }
    expect(accepted).toBe(0);
  });

  it('does not rejoin a code with the words after a line break', () => {
    expect(reasons(`${CODE.slice(0, 30)}\nthanks for organizing this`)).toEqual(['unreadable']);
  });

  it('does not rejoin across a blank line', () => {
    expect(reasons(`${CODE.slice(0, 30)}\n\n${CODE.slice(30)}`)).toEqual(['unreadable']);
  });
});

describe('unreadable codes are reported', () => {
  it('reports text that starts like a ballot but has no code, with a short snippet', () => {
    const r = parse(`look: ${CODE.slice(0, 30)}\nok`);
    expect(r.rejected).toEqual([{ raw: CODE.slice(0, 30), reason: 'unreadable' }]);
  });

  it('cuts the snippet at the line end and at 60 characters', () => {
    const long = `SP2.${FP}.ukmf.${'a'.repeat(100)}`;
    const raw = parse(long).rejected[0]!.raw;
    expect(raw).toBe(long.slice(0, 60));
    expect(parse(`SP1.${FP}.ab\nmore`).rejected).toEqual([{ raw: `SP1.${FP}.ab`, reason: 'unreadable' }]);
  });

  it('reports a code with a trailing letter', () => {
    expect(parse(`${CODE}x`).rejected).toEqual([{ raw: `${CODE}x`, reason: 'unreadable' }]);
  });

  it('ignores text that only resembles the prefix (no 6 hex characters and a dot)', () => {
    expect(parse('We moved to SP1.5 yesterday; SP2.abcdef is a ticket; sp1.0x').rejected).toEqual([]);
  });
});

describe('parseBallots on a long chat log', () => {
  const choices = ['A', 'B', 'tie', 'neither', null, 'A', 'B', 'A', 'B', 'A'] as (Choice | null)[];
  const guesses = [null, 'A', null, 'unsure', null, null, 'B', null, 'A', null] as (Guess | null)[];
  const ballots: Ballot[] = Array.from({ length: 60 }, (_, i) => ({
    version: 2,
    fp: FP,
    voter: `v${'abcdefghijklmnopqrstuvwxyz234567'[i % 32]}${'abcd'[Math.floor(i / 32)]}x`,
    choices: choices.map((c, j) => ((i + j) % 7 === 0 ? 'tie' : c)),
    guesses,
  }));
  const codes = ballots.map(encodeBallot);
  const damage = (code: string, i: number) => {
    switch (i % 4) {
      case 0:
        return code;
      case 1:
        return code.replace(/--/g, '—');
      case 2:
        return `${code.slice(0, 28)}\n${code.slice(28)}`;
      default:
        return `${code.slice(0, 15)}​${code.slice(15)}`;
    }
  };
  const chat = codes
    .map((code, i) => `[10:${String(i).padStart(2, '0')}] Person ${i}: done! ${damage(code, i)} 👍 sp1.0 SP2. later`)
    .join('\n');

  it('recovers every ballot, in order, with nothing rejected', () => {
    const r = parse(chat);
    expect(r.rejected).toEqual([]);
    expect(r.ballots).toEqual(ballots);
  });

  it('stays fast on a large paste full of damaged codes', () => {
    const big = Array.from({ length: 40 }, () => chat).join('\n');
    const t0 = performance.now();
    const r = parse(big);
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(r.ballots).toHaveLength(60);
    expect(r.duplicates).toBe(60 * 39);
  });

  it('stays bounded on a code with very many dash look-alikes', () => {
    const many = `SP2.${FP}.wxyz.${'–'.repeat(150)}.${'–'.repeat(150)}.zz`;
    const t0 = performance.now();
    const r = parse(Array.from({ length: 200 }, () => many).join('\n'), { fp: FP });
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(r.rejected.every((x) => x.reason === 'unreadable')).toBe(true);
  });
});
