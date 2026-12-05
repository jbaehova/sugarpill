import type { Ballot, Mapping, Trial, TrialResult } from './types';

/**
 * Aggregate ballots into results. Ballots whose length differs from the
 * item count are ignored. Verdict: 'not-enough' if decisive < MIN_DECISIVE_VOTES;
 * otherwise 'treatment' if ci.low > 0.5, 'placebo' if ci.high < 0.5, else 'cant-tell'.
 * ci = the wider of Wilson 95% and an item-level cluster bootstrap 95%
 * (2000 resamples, RNG seeded from the fingerprint so results are reproducible;
 * bootstrap only when items >= 5 and ballots >= 2).
 */
export function tally(trial: Trial, mapping: Mapping, ballots: Ballot[]): TrialResult {
  throw new Error('not implemented');
}

/** Wilson score interval for k successes out of n (z = 1.96). */
export function wilson(k: number, n: number, z?: number): { low: number; high: number } {
  throw new Error('not implemented');
}

/** Two-sided exact binomial (sign) test p-value, p = 0.5. */
export function signTestP(k: number, n: number): number {
  throw new Error('not implemented');
}
