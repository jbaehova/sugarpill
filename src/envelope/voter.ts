import { useCallback, useState } from 'react';
import { GUESS_ITEMS, newVoterId } from '../core';
import type { Ballot, Choice, Guess, Trial } from '../core';
import { storage } from './storage';
import { randInt, shuffledIndices } from './util';

/** One voter's private progress on one trial. Indices are canonical item indices. */
export interface VoterState {
  voter: string;
  /** Presentation order: order[pos] = canonical item index. */
  order: number[];
  /** flips[i] = true when item i shows answer B first (left/top). */
  flips: boolean[];
  /** Canonical-order choices; null = not answered yet. */
  choices: (Choice | null)[];
  pos: number;
  /**
   * Blinding check: canonical item indices the voter is asked about after voting
   * ("which answer came from the real AI?"). Fixed when the voter starts.
   */
  guessItems: number[];
  /** Canonical-order guesses; null = not asked (or not answered yet). */
  guesses: (Guess | null)[];
  /** Position within guessItems. */
  guessPos: number;
  /**
   * Immediate-reveal trials: true once the voter locked the ballot and saw which
   * answer was which. A locked ballot can no longer be changed, so nobody votes unblinded.
   */
  locked?: boolean;
}

export interface Voter {
  state: VoterState;
  update: (next: VoterState) => void;
  reset: () => void;
  /** Items with a choice. */
  answered: number;
  /** Every item has a choice. */
  votingDone: boolean;
  /** Every blinding-check item has a guess. */
  guessingDone: boolean;
  /** votingDone && guessingDone: the ballot is ready. */
  complete: boolean;
  ballot: Ballot | null;
}

const key = (trial: Trial) => `sugarpill:v:${trial.fingerprint}`;

function pickGuessItems(n: number): number[] {
  return shuffledIndices(n).slice(0, Math.min(GUESS_ITEMS, n));
}

function fresh(trial: Trial): VoterState {
  const n = trial.items.length;
  return {
    voter: newVoterId(),
    order: shuffledIndices(n),
    flips: Array.from({ length: n }, () => randInt(2) === 1),
    choices: Array.from({ length: n }, () => null),
    pos: 0,
    guessItems: pickGuessItems(n),
    guesses: Array.from({ length: n }, () => null),
    guessPos: 0,
  };
}

const isIndexList = (a: unknown, n: number): a is number[] =>
  Array.isArray(a) && a.every((v) => Number.isInteger(v) && v >= 0 && v < n) && new Set(a).size === a.length;

/** Accept saved state (including saves from before the blinding check existed) or reject it. */
function restore(saved: Partial<VoterState> | null, n: number): VoterState | null {
  if (
    !saved ||
    typeof saved.voter !== 'string' ||
    !/^[a-z2-7]{4}$/.test(saved.voter) ||
    !isIndexList(saved.order, n) ||
    saved.order.length !== n ||
    !Array.isArray(saved.flips) ||
    saved.flips.length !== n ||
    !Array.isArray(saved.choices) ||
    saved.choices.length !== n ||
    typeof saved.pos !== 'number'
  ) {
    return null;
  }
  // Keep a saved blinding check of any valid size (older envelopes asked about fewer items),
  // so a voter who already started guessing never loses progress.
  const hasGuesses =
    isIndexList(saved.guessItems, n) &&
    saved.guessItems.length >= 1 &&
    saved.guessItems.length <= Math.min(GUESS_ITEMS, n) &&
    Array.isArray(saved.guesses) &&
    saved.guesses.length === n;
  const guessItems = hasGuesses ? saved.guessItems! : pickGuessItems(n);
  const guessPos =
    hasGuesses && typeof saved.guessPos === 'number'
      ? Math.min(Math.max(Math.trunc(saved.guessPos), 0), guessItems.length - 1)
      : 0;
  return {
    voter: saved.voter,
    order: saved.order,
    flips: saved.flips,
    choices: saved.choices,
    pos: saved.pos,
    guessItems,
    guesses: hasGuesses ? saved.guesses! : Array.from({ length: n }, () => null),
    guessPos,
    ...(saved.locked ? { locked: true } : {}),
  };
}

export function useVoter(trial: Trial): Voter {
  const n = trial.items.length;
  const [state, setState] = useState<VoterState>(
    () => restore(storage.getJSON<Partial<VoterState>>(key(trial)), n) ?? fresh(trial),
  );
  const update = useCallback(
    (next: VoterState) => {
      storage.setJSON(key(trial), next);
      setState(next);
    },
    [trial],
  );
  const reset = useCallback(() => {
    const next = fresh(trial);
    storage.setJSON(key(trial), next);
    setState(next);
  }, [trial]);

  const answered = state.choices.filter((c) => c !== null).length;
  const votingDone = answered === n;
  const guessingDone = state.guessItems.every((i) => state.guesses[i] != null);
  const complete = votingDone && guessingDone;
  const ballot: Ballot | null = complete
    ? {
        version: 2,
        fp: trial.fingerprint.slice(0, 6),
        voter: state.voter,
        choices: state.choices,
        guesses: state.guesses,
      }
    : null;
  return { state, update, reset, answered, votingDone, guessingDone, complete, ballot };
}

/** Where an unfinished voter should be sent next. */
export function nextStep(voter: Voter): 'vote' | 'guess' | 'done' {
  if (!voter.votingDone) return 'vote';
  if (!voter.guessingDone) return 'guess';
  return 'done';
}
