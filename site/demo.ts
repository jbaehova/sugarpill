import { encodeBallot } from '../src/core/ballot';
import type { Choice, Guess } from '../src/core/types';
import { storage } from '../src/envelope/storage';

export type Lang = 'en' | 'ko';

/** One sealed demo trial, as scripts/build-site.mjs made it. */
export interface DemoTrial {
  /** File name of the sealed envelope, next to index.html. */
  file: string;
  title: string;
  fingerprint: string;
  questions: number;
  treatment: { label: string; cost: number };
  placebo: { label: string; cost: number };
  currency: string;
  sizeMb: number;
  /** Path of the sample chat log, next to index.html. */
  ballotsFile: string;
  /** The sample chat log itself. */
  ballotsText: string;
  /** Number of sample ballots in it. */
  voters: number;
  /** The CLI command that seals this trial from a clone. */
  sealCommand: string;
}

export interface Demo {
  trials: Record<Lang, DemoTrial>;
  blank: { file: string; sizeMb: number };
  /** Short commit the site was built from ('' outside git). */
  commit: string;
  repo: string;
}

// The envelope and this page share one origin, so they share these localStorage keys.
const LANG_KEY = 'sugarpill:lang';
const tallyKey = (trial: DemoTrial) => `sugarpill:tally:${trial.fingerprint}`;
const voterKey = (trial: DemoTrial) => `sugarpill:v:${trial.fingerprint}`;

export function detectLang(): Lang {
  const saved = storage.get(LANG_KEY);
  if (saved === 'en' || saved === 'ko') return saved;
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  return prefs.some((l) => l?.toLowerCase().startsWith('ko')) ? 'ko' : 'en';
}

export function saveLang(lang: Lang) {
  storage.set(LANG_KEY, lang);
}

/** This browser's finished ballot code for the trial, if the visitor voted in the envelope. */
export function ownBallot(trial: DemoTrial): string | null {
  const state = storage.getJSON<{
    voter?: unknown;
    choices?: unknown;
    guesses?: unknown;
    guessItems?: unknown;
  }>(voterKey(trial));
  if (!state || typeof state.voter !== 'string') return null;
  const { choices, guesses, guessItems } = state;
  if (!Array.isArray(choices) || choices.length !== trial.questions || choices.some((c) => c == null)) return null;
  if (!Array.isArray(guesses) || guesses.length !== trial.questions) return null;
  if (!Array.isArray(guessItems) || guessItems.some((i) => guesses[i] == null)) return null;
  try {
    return encodeBallot({
      version: 2,
      fp: trial.fingerprint.slice(0, 6),
      voter: state.voter,
      choices: choices as Choice[],
      guesses: guesses as (Guess | null)[],
    });
  } catch {
    return null;
  }
}

/**
 * Put the sample chat log into the envelope's count screen for this trial (the envelope keeps
 * that text in localStorage), keeping any ballot codes already there and adding the visitor's own.
 */
export function prefillTally(trial: DemoTrial, ownLabel: string): void {
  const fp6 = trial.fingerprint.slice(0, 6);
  const mine = ownBallot(trial);
  const saved = storage.get(tallyKey(trial)) ?? '';
  const kept = [...saved.matchAll(/SP[12]\.[0-9a-z.-]+/gi)]
    .map((m) => m[0])
    .filter((code) => code.toLowerCase().startsWith(`sp2.${fp6}.`) || code.toLowerCase().startsWith(`sp1.${fp6}.`));
  // The visitor's current ballot goes last: for a repeated voter id the last code counts.
  const extra = [...new Set([...kept.filter((c) => c !== mine), ...(mine ? [mine] : [])])].filter(
    (code) => !trial.ballotsText.includes(code),
  );
  const text = extra.length
    ? `${trial.ballotsText.trimEnd()}\n\n${ownLabel}\n${extra.join('\n')}\n`
    : trial.ballotsText;
  storage.set(tallyKey(trial), text);
}

export function money(amount: number, currency: string, lang: Lang): string {
  try {
    return new Intl.NumberFormat(lang === 'ko' ? 'ko-KR' : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 4,
    }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}
