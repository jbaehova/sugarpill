import type { Ballot, Choice, Mapping } from './types';

/**
 * Ballot code: "SP1.<fp6>.<voter4>.<choices>.<check2>"
 *   choices: one char per item in canonical order: a=A, b=B, t=tie, n=neither, -=skipped
 *   check2:  2 chars [0-9a-z] checksum of everything before the last dot
 * Example: SP1.3f9a2c.k7xq.abtnab.x4
 */
export function encodeBallot(ballot: Ballot): string {
  throw new Error('not implemented');
}

/**
 * Find every ballot code inside arbitrary pasted text (e.g. a whole chat log).
 * When `fp` (6 hex) is given, codes for other trials are rejected.
 * Codes with a bad checksum or wrong length (when itemCount is given) are rejected.
 * Duplicate voter ids keep the last occurrence and are counted in `duplicates`.
 */
export function parseBallots(
  text: string,
  opts?: { fp?: string; itemCount?: number },
): { ballots: Ballot[]; rejected: { raw: string; reason: string }[]; duplicates: number } {
  throw new Error('not implemented');
}

/** Random 4-char voter id [a-z2-7]. */
export function newVoterId(): string {
  throw new Error('not implemented');
}

/**
 * One emoji per item in canonical order.
 * With a mapping: 💊 picked the treatment, 🍬 picked the sugar pill, ⬜ tie, ⬛ neither, ▫️ skipped.
 * Without a mapping (sealed until the creator reveals): 🔒 for every voted item, ▫️ skipped.
 */
export function emojiLine(choices: (Choice | null)[], mapping?: Mapping): string {
  throw new Error('not implemented');
}
