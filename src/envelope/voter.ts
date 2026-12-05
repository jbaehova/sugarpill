import { useCallback, useState } from 'preact/hooks';
import { newVoterId } from '../core';
import type { Ballot, Choice, Trial } from '../core';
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
   * Immediate-reveal trials: true once the voter locked the ballot and saw which
   * answer was which. A locked ballot can no longer be changed, so nobody votes unblinded.
   */
  locked?: boolean;
}

export interface Voter {
  state: VoterState;
  update: (next: VoterState) => void;
  reset: () => void;
  answered: number;
  complete: boolean;
  ballot: Ballot | null;
}

const key = (trial: Trial) => `sugarpill:v:${trial.fingerprint}`;

function fresh(trial: Trial): VoterState {
  const n = trial.items.length;
  return {
    voter: newVoterId(),
    order: shuffledIndices(n),
    flips: Array.from({ length: n }, () => randInt(2) === 1),
    choices: Array.from({ length: n }, () => null),
    pos: 0,
  };
}

function valid(s: VoterState | null, n: number): s is VoterState {
  return (
    !!s &&
    typeof s.voter === 'string' &&
    /^[a-z2-7]{4}$/.test(s.voter) &&
    Array.isArray(s.order) &&
    s.order.length === n &&
    [...s.order].sort((a, b) => a - b).every((v, i) => v === i) &&
    Array.isArray(s.flips) &&
    s.flips.length === n &&
    Array.isArray(s.choices) &&
    s.choices.length === n &&
    typeof s.pos === 'number'
  );
}

export function useVoter(trial: Trial): Voter {
  const [state, setState] = useState<VoterState>(() => {
    const saved = storage.getJSON<VoterState>(key(trial));
    return valid(saved, trial.items.length) ? saved : fresh(trial);
  });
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
  const complete = answered === trial.items.length;
  const ballot: Ballot | null = complete
    ? { version: 1, fp: trial.fingerprint.slice(0, 6), voter: state.voter, choices: state.choices }
    : null;
  return { state, update, reset, answered, complete, ballot };
}
