import type { Ballot, Choice, Mapping } from './types';
import { fnv1a, randomBase32 } from './util';

const CHOICE_TO_CHAR: Record<Choice, string> = { A: 'a', B: 'b', tie: 't', neither: 'n' };
const CHAR_TO_CHOICE: Record<string, Choice | null> = { a: 'A', b: 'B', t: 'tie', n: 'neither', '-': null };
const BALLOT_RE = /SP1\.([0-9a-f]{6})\.([a-z2-7]{4})\.([abtn-]+)\.([0-9a-z]{2})/gi;

/**
 * Ballot code: "SP1.<fp6>.<voter4>.<choices>.<check2>"
 *   choices: one char per item in canonical order: a=A, b=B, t=tie, n=neither, -=skipped
 *   check2:  2 chars [0-9a-z] checksum of everything before the last dot
 * Example: SP1.3f9a2c.k7xq.abtnab.x4
 */
export function encodeBallot(ballot: Ballot): string {
  if (!/^[0-9a-f]{6}$/.test(ballot.fp)) throw new Error('Ballot fp must be 6 lowercase hex chars');
  if (!/^[a-z2-7]{4}$/.test(ballot.voter)) throw new Error('Ballot voter must be 4 chars [a-z2-7]');
  if (ballot.choices.length === 0) throw new Error('Ballot has no choices');
  const choices = ballot.choices.map((c) => (c === null ? '-' : CHOICE_TO_CHAR[c])).join('');
  const body = `SP1.${ballot.fp}.${ballot.voter}.${choices}`;
  return `${body}.${checksum(body)}`;
}

/**
 * Find every ballot code inside arbitrary pasted text (e.g. a whole chat log).
 * When `fp` (6 hex) is given, codes for other trials are rejected.
 * Codes with a bad checksum or wrong length (when itemCount is given) are rejected.
 * Duplicate voter ids keep the last occurrence and are counted in `duplicates`.
 */
export function parseBallots(
  text: string,
  opts: { fp?: string; itemCount?: number } = {},
): { ballots: Ballot[]; rejected: { raw: string; reason: string }[]; duplicates: number } {
  const byVoter = new Map<string, Ballot>();
  const rejected: { raw: string; reason: string }[] = [];
  let duplicates = 0;
  const wantFp = opts.fp?.slice(0, 6).toLowerCase();

  for (const match of text.matchAll(BALLOT_RE)) {
    const raw = match[0];
    const fp = match[1]!.toLowerCase();
    const voter = match[2]!.toLowerCase();
    const chars = match[3]!.toLowerCase();
    const body = `SP1.${fp}.${voter}.${chars}`;
    if (checksum(body) !== match[4]!.toLowerCase()) {
      rejected.push({ raw, reason: 'checksum' });
      continue;
    }
    if (wantFp && fp !== wantFp) {
      rejected.push({ raw, reason: 'other-trial' });
      continue;
    }
    if (opts.itemCount !== undefined && chars.length !== opts.itemCount) {
      rejected.push({ raw, reason: 'length' });
      continue;
    }
    if (byVoter.has(voter)) {
      duplicates++;
      byVoter.delete(voter); // re-insert so the last occurrence wins
    }
    byVoter.set(voter, {
      version: 1,
      fp,
      voter,
      choices: Array.from(chars, (ch) => CHAR_TO_CHOICE[ch] ?? null),
    });
  }
  return { ballots: [...byVoter.values()], rejected, duplicates };
}

/** Random 4-char voter id [a-z2-7]. */
export function newVoterId(): string {
  return randomBase32(4);
}

/**
 * One emoji per item in canonical order.
 * With a mapping: 💊 picked the treatment, 🍬 picked the sugar pill, ⬜ tie, ⬛ neither, ▫️ skipped.
 * Without a mapping (sealed until the creator reveals): 🔒 for every voted item, ▫️ skipped.
 */
export function emojiLine(choices: (Choice | null)[], mapping?: Mapping): string {
  return choices
    .map((choice, i) => {
      if (choice === null) return '▫️';
      if (!mapping) return '🔒';
      if (choice === 'tie') return '⬜';
      if (choice === 'neither') return '⬛';
      return choice === mapping.treatment[i] ? '💊' : '🍬';
    })
    .join('');
}

function checksum(body: string): string {
  return (fnv1a(body) % 1296).toString(36).padStart(2, '0');
}
