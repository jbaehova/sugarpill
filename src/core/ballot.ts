import type { Ballot, Choice, Guess, Mapping } from './types';
import { fnv1a, randomBase32 } from './util';

const CHOICE_TO_CHAR: Record<Choice, string> = { A: 'a', B: 'b', tie: 't', neither: 'n' };
const CHAR_TO_CHOICE: Record<string, Choice | null> = { a: 'A', b: 'B', t: 'tie', n: 'neither', '-': null };
const GUESS_TO_CHAR: Record<Guess, string> = { A: 'a', B: 'b', unsure: 'u' };
const CHAR_TO_GUESS: Record<string, Guess | null> = { a: 'A', b: 'B', u: 'unsure', '-': null };
const BALLOT_SOURCE = String.raw`SP([12])\.([0-9a-f]{6})\.([a-z2-7]{4})\.([abtn-]+)(?:\.([abu-]+))?\.([0-9a-z]{2})(?![0-9a-z])`;
/** A whole, undamaged code, matched where a start was found. */
const BALLOT_AT = new RegExp(BALLOT_SOURCE, 'iy');
/** Where a code may start. */
const START_RE = /SP[12]\./gi;
/** Text that starts like a ballot: anything that matches this but yields no code is reported as unreadable. */
const LIKE_AT = /SP[12]\.[0-9a-f]{6}\.[a-z2-7]{0,4}/iy;

/** Why a code found in the text was not counted. Checked in this order. */
export type RejectReason =
  /** Starts like a ballot (SP1. / SP2., 6 hex characters, a dot) but no code could be read from it. */
  | 'unreadable'
  /** An SP1 code with guesses, an SP2 code without them, or guesses of a different length than the choices. */
  | 'malformed'
  /** The checksum does not match. */
  | 'checksum'
  /** The fingerprint is another trial's. */
  | 'other-trial'
  /** The number of choices differs from the item count. */
  | 'length';

export interface ParsedBallots {
  ballots: Ballot[];
  rejected: { raw: string; reason: RejectReason }[];
  duplicates: number;
}

/**
 * Ballot codes (both are accepted by parseBallots):
 *   "SP1.<fp6>.<voter4>.<choices>.<check2>"            no guesses
 *   "SP2.<fp6>.<voter4>.<choices>.<guesses>.<check2>"  with guesses
 *   choices: one char per item in canonical order: a=A, b=B, t=tie (both fine), n=neither, -=skipped
 *   guesses: one char per item: a / b = guessed the treatment was side A / B, u = unsure, - = not asked
 *   check2:  2 chars [0-9a-z] checksum of everything before the last dot
 * encodeBallot emits SP2 whenever `ballot.guesses` is present.
 * Examples: SP1.3f9a2c.k7xq.abtnab.x4 · SP2.3f9a2c.k7xq.abtnab.-a--u-.q0
 */
export function encodeBallot(ballot: Ballot): string {
  if (!/^[0-9a-f]{6}$/.test(ballot.fp)) throw new Error('Ballot fp must be 6 lowercase hex chars');
  if (!/^[a-z2-7]{4}$/.test(ballot.voter)) throw new Error('Ballot voter must be 4 chars [a-z2-7]');
  if (ballot.choices.length === 0) throw new Error('Ballot has no choices');
  const choices = ballot.choices.map((c) => (c === null ? '-' : CHOICE_TO_CHAR[c])).join('');
  let body = `SP1.${ballot.fp}.${ballot.voter}.${choices}`;
  if (ballot.guesses !== undefined) {
    if (ballot.guesses.length !== ballot.choices.length) throw new Error('Ballot guesses must match its choices');
    const guesses = ballot.guesses.map((g) => (g === null ? '-' : GUESS_TO_CHAR[g])).join('');
    body = `SP2.${ballot.fp}.${ballot.voter}.${choices}.${guesses}`;
  }
  return `${body}.${checksum(body)}`;
}

/**
 * Find every ballot code inside arbitrary pasted text (e.g. a whole chat log).
 * When `fp` (6 hex) is given, codes for other trials are rejected.
 * Codes with a bad checksum or wrong length (when itemCount is given) are rejected.
 * Duplicate voter ids keep the last occurrence and are counted in `duplicates`.
 *
 * Codes damaged in transit are recovered, and a recovered code counts only when its checksum
 * matches (see recoverAt): invisible characters are ignored, dash look-alikes are read as "-" or
 * "--", and a code split by line breaks or spaces is rejoined. Text that starts like a ballot but
 * yields no code is rejected as 'unreadable', so it can be reported instead of silently dropped.
 */
export function parseBallots(text: string, opts: { fp?: string; itemCount?: number } = {}): ParsedBallots {
  const byVoter = new Map<string, Ballot>();
  const rejected: ParsedBallots['rejected'] = [];
  let duplicates = 0;
  const wantFp = opts.fp?.slice(0, 6).toLowerCase();
  const { clean, at } = stripInvisible(text);
  const raw = (start: number, end: number) => text.slice(at(start), at(end));
  const budget = { full: MAX_FULL_RECOVERIES };

  const take = (code: RawCode, rawText: string) => {
    const { version, fp, voter, chars, guessChars, check } = code;
    if ((version === 2) !== (guessChars !== undefined) || (guessChars && guessChars.length !== chars.length)) {
      rejected.push({ raw: rawText, reason: 'malformed' });
      return;
    }
    const body = guessChars !== undefined ? `SP2.${fp}.${voter}.${chars}.${guessChars}` : `SP1.${fp}.${voter}.${chars}`;
    if (checksum(body) !== check) {
      rejected.push({ raw: rawText, reason: 'checksum' });
      return;
    }
    if (wantFp && fp !== wantFp) {
      rejected.push({ raw: rawText, reason: 'other-trial' });
      return;
    }
    if (opts.itemCount !== undefined && chars.length !== opts.itemCount) {
      rejected.push({ raw: rawText, reason: 'length' });
      return;
    }
    if (byVoter.has(voter)) {
      duplicates++;
      byVoter.delete(voter); // re-insert so the last occurrence wins
    }
    const ballot: Ballot = { version, fp, voter, choices: Array.from(chars, (ch) => CHAR_TO_CHOICE[ch] ?? null) };
    if (guessChars !== undefined) ballot.guesses = Array.from(guessChars, (ch) => CHAR_TO_GUESS[ch] ?? null);
    byVoter.set(voter, ballot);
  };

  START_RE.lastIndex = 0;
  for (let m = START_RE.exec(clean); m; m = START_RE.exec(clean)) {
    const start = m.index;
    BALLOT_AT.lastIndex = start;
    const whole = BALLOT_AT.exec(clean);
    if (whole) {
      take(
        {
          version: whole[1] === '2' ? 2 : 1,
          fp: whole[2]!.toLowerCase(),
          voter: whole[3]!.toLowerCase(),
          chars: whole[4]!.toLowerCase(),
          guessChars: whole[5]?.toLowerCase(),
          check: whole[6]!.toLowerCase(),
        },
        raw(start, start + whole[0].length),
      );
      START_RE.lastIndex = start + whole[0].length;
      continue;
    }
    LIKE_AT.lastIndex = start;
    if (!LIKE_AT.test(clean)) continue;
    const recovered = recoverAt(clean, start, opts.itemCount, budget);
    if (recovered) {
      take(recovered.code, raw(start, recovered.end));
      START_RE.lastIndex = recovered.end;
      continue;
    }
    rejected.push({ raw: snippet(text, at(start)), reason: 'unreadable' });
  }
  return { ballots: [...byVoter.values()], rejected, duplicates };
}

/** Random 4-char voter id [a-z2-7]. */
export function newVoterId(): string {
  return randomBase32(4);
}

/**
 * One emoji per item in canonical order.
 * With a mapping: 💊 picked the treatment, 🍬 picked the sugar pill, ⬜ both fine, ⬛ neither, ▫️ skipped.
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

// ---------------------------------------------------------------------------------------------
// Recovery of codes damaged in transit
// ---------------------------------------------------------------------------------------------

interface RawCode {
  version: 1 | 2;
  fp: string;
  voter: string;
  chars: string;
  guessChars?: string;
  check: string;
}

/**
 * Invisible characters that chat apps, word processors and copy-paste insert: zero-width space,
 * non-joiner and joiner, word joiner, BOM, soft hyphen, and direction marks, embeddings and isolates.
 */
const INVISIBLE = /[­᠎​-‏‪-‮⁠-⁤⁦-⁩﻿]/;
/** Dash look-alikes that smart punctuation and fonts put in place of "-" or "--". */
const DASH_LIKE = /[‐-―−﹘﹣－]/;
/** A line break (with the spaces and email quote marks around it), or a short run of spaces. */
const BREAK_AT = /[ \t 　]*(?:\r\n|\r|\n)[ \t 　>]*|[ \t 　]{1,3}/y;
/** At most this many breaks are rejoined inside one code. */
const MAX_BREAKS = 6;
/** Look-alikes up to this count are tried in every "-" / "--" combination (2^12 = 4096 readings). */
const MAX_FULL_DASHES = 12;
/** Full combination searches per parseBallots call; later codes only get the uniform readings. */
const MAX_FULL_RECOVERIES = 64;
/** Longest code (with damage) looked at: 2 × 200 items plus the fixed fields and breaks. */
const MAX_SPAN = 480;

/** Remove invisible characters; at(i) is the index in `text` of clean[i] (at(clean.length) = text.length). */
function stripInvisible(text: string): { clean: string; at: (i: number) => number } {
  if (!INVISIBLE.test(text)) return { clean: text, at: (i) => i };
  let clean = '';
  const index: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (INVISIBLE.test(text[i]!)) continue;
    index.push(i);
    clean += text[i];
  }
  index.push(text.length);
  return { clean, at: (i) => index[i]! };
}

/** The start of an unreadable code as shown to people: up to the line end, at most 60 characters. */
function snippet(text: string, start: number): string {
  const line = text.slice(start, start + 60).split(/\r\n|\r|\n/)[0]!;
  return line.trimEnd();
}

type Piece = { dash: false; text: string } | { dash: true; long: boolean };

/**
 * Read a damaged code that starts at `start` (where "SP1./SP2.", 6 hex characters and a dot were
 * found) and return it when exactly one reading has a matching checksum.
 *
 * - Line breaks (with surrounding spaces and "> " quote marks) and runs of up to 3 spaces inside
 *   the code are skipped, at most MAX_BREAKS times and never two in a row (a blank line ends it). After the 2-character checksum the code must
 *   end: the next character is not a letter or digit, or another code starts right there.
 * - Each dash look-alike in the choices and guesses is read as "-" or "--". With up to
 *   MAX_FULL_DASHES look-alikes every combination is tried; above that, or once the call has spent
 *   its MAX_FULL_RECOVERIES full searches, only the uniform readings (every look-alike as "-", every
 *   one as "--", and long dashes as "--" with short ones as "-" and the other way round).
 * - A reading counts only when its checksum matches and, for SP2, its guesses are as long as its
 *   choices. When there are several readings and `itemCount` is known, only readings with that many
 *   choices count. If more than one different code is still possible, or none, nothing is returned
 *   (the text is reported as unreadable).
 */
function recoverAt(
  clean: string,
  start: number,
  itemCount: number | undefined,
  budget: { full: number },
): { code: RawCode; end: number } | null {
  const version = clean[start + 2] === '2' ? 2 : 1;
  const fp = clean.slice(start + 4, start + 10).toLowerCase();
  const limit = Math.min(clean.length, start + MAX_SPAN);
  let pos = start + 11; // after "SPn.", the 6 hex characters and the dot
  let breaks = 0;
  let lastBreakEnd = -1;

  /**
   * Skip one break here. Two breaks in a row (a blank line, or spaces after a line break that
   * itself ends in a line break) end the code instead, as does a spent break budget.
   */
  const skipBreak = (): boolean => {
    if (pos === lastBreakEnd || breaks >= MAX_BREAKS) return false;
    BREAK_AT.lastIndex = pos;
    const m = BREAK_AT.exec(clean);
    if (!m || m[0].length === 0) return false;
    breaks++;
    pos += m[0].length;
    lastBreakEnd = pos;
    return true;
  };
  /** Read `n` characters of class `re`, skipping breaks between them. */
  const fixed = (n: number, re: RegExp): string | null => {
    let out = '';
    while (out.length < n) {
      if (pos >= limit) return null;
      const ch = clean[pos]!;
      if (re.test(ch)) {
        out += ch.toLowerCase();
        pos++;
      } else if (!skipBreak()) return null;
    }
    return out;
  };
  /** Read a field of `re` characters and dash look-alikes up to its closing dot. */
  const field = (re: RegExp): Piece[] | null => {
    const pieces: Piece[] = [];
    for (;;) {
      if (pos >= limit) return null;
      const ch = clean[pos]!;
      if (ch === '.' && pieces.length > 0) {
        pos++;
        return pieces;
      }
      if (re.test(ch)) {
        const last = pieces.at(-1);
        if (last && !last.dash) last.text += ch.toLowerCase();
        else pieces.push({ dash: false, text: ch.toLowerCase() });
        pos++;
      } else if (DASH_LIKE.test(ch)) {
        pieces.push({ dash: true, long: ch === '—' || ch === '―' || ch === '﹘' });
        pos++;
      } else if (!skipBreak()) return null;
    }
  };

  const voter = fixed(4, /[a-z2-7]/i);
  if (voter === null || !dotAt()) return null;
  const choices = field(/[abtn-]/i);
  if (!choices) return null;
  const guesses = version === 2 ? field(/[abu-]/i) : undefined;
  if (guesses === null) return null;
  const check = fixed(2, /[0-9a-z]/i);
  if (check === null) return null;
  const end = pos;
  if (end < clean.length && /[0-9a-z]/i.test(clean[end]!) && !/^SP[12]\./i.test(clean.slice(end, end + 4))) return null;

  const dashes = [...choices, ...(guesses ?? [])].filter((p) => p.dash) as { dash: true; long: boolean }[];
  const readings: ((p: { long: boolean }, i: number) => string)[] = [];
  if (dashes.length <= MAX_FULL_DASHES && budget.full > 0) {
    if (dashes.length > 0) budget.full--;
    for (let mask = 0; mask < 1 << dashes.length; mask++) readings.push((_p, i) => ((mask >> i) & 1 ? '--' : '-'));
  } else {
    readings.push(
      () => '-',
      () => '--',
      (p) => (p.long ? '--' : '-'),
      (p) => (p.long ? '-' : '--'),
    );
  }

  const found = new Map<string, RawCode>();
  for (const reading of readings) {
    let i = 0;
    const join = (pieces: Piece[]) => pieces.map((p) => (p.dash ? reading(p, i++) : p.text)).join('');
    const chars = join(choices);
    const guessChars = guesses ? join(guesses) : undefined;
    if (guessChars !== undefined && guessChars.length !== chars.length) continue;
    const body = guessChars !== undefined ? `SP2.${fp}.${voter}.${chars}.${guessChars}` : `SP1.${fp}.${voter}.${chars}`;
    if (checksum(body) !== check) continue;
    found.set(body, { version, fp, voter, chars, ...(guessChars !== undefined ? { guessChars } : {}), check });
  }
  let codes = [...found.values()];
  // With several readings, a wrong one passes the checksum about once in 1296 tries, so when the
  // item count is known only readings of that length are trusted. A single reading keeps its own
  // length, so a code for another trial or of the wrong length is still rejected for that reason.
  if (readings.length > 1 && itemCount !== undefined) codes = codes.filter((c) => c.chars.length === itemCount);
  return codes.length === 1 ? { code: codes[0]!, end } : null;

  function dotAt(): boolean {
    for (;;) {
      if (pos >= limit) return false;
      if (clean[pos] === '.') {
        pos++;
        return true;
      }
      if (!skipBreak()) return false;
    }
  }
}
