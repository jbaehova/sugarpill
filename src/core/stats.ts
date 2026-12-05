import {
  MIN_DECISIVE_VOTES,
  type Ballot,
  type Choice,
  type ConfidenceInterval,
  type ItemResult,
  type Mapping,
  type Outcome,
  type Side,
  type Trial,
  type TrialResult,
  type Verdict,
  type WarningCode,
} from './types';
import { mulberry32 } from './util';

const BOOTSTRAP_RESAMPLES = 2000;

/** Translate a voter's A/B choice into an outcome for the arms. */
export function outcomeOf(choice: Choice, treatmentSide: Side): Outcome {
  if (choice === 'tie') return 'tie';
  if (choice === 'neither') return 'neither';
  return choice === treatmentSide ? 'treatment' : 'placebo';
}

/**
 * Aggregate ballots into results. Ballots whose length differs from the
 * item count are ignored. Verdict: 'not-enough' if decisive < MIN_DECISIVE_VOTES;
 * otherwise 'treatment' if ci.low > 0.5, 'placebo' if ci.high < 0.5, else 'cant-tell'.
 * ci = the wider of the exact (Clopper-Pearson) 95% interval and an item-level
 * cluster bootstrap 95%
 * (2000 resamples, RNG seeded from the fingerprint so results are reproducible;
 * bootstrap only when items >= 5 and ballots >= 2).
 */
export function tally(trial: Trial, mapping: Mapping, ballots: Ballot[]): TrialResult {
  const n = trial.items.length;
  const valid = ballots.filter((b) => b.choices.length === n);

  const items: ItemResult[] = trial.items.map((item) => ({
    itemId: item.id,
    question: item.question,
    treatment: 0,
    placebo: 0,
    tie: 0,
    neither: 0,
    winner: 'tie',
  }));
  for (const ballot of valid) {
    ballot.choices.forEach((choice, i) => {
      if (choice === null) return;
      items[i]![outcomeOf(choice, mapping.treatment[i]!)]++;
    });
  }
  for (const item of items) {
    item.winner = item.treatment > item.placebo ? 'treatment' : item.placebo > item.treatment ? 'placebo' : 'tie';
  }

  const votes = { treatment: 0, placebo: 0, tie: 0, neither: 0, total: 0 };
  for (const item of items) {
    votes.treatment += item.treatment;
    votes.placebo += item.placebo;
    votes.tie += item.tie;
    votes.neither += item.neither;
  }
  votes.total = votes.treatment + votes.placebo + votes.tie + votes.neither;
  const decisive = votes.treatment + votes.placebo;

  let winRate: number | null = null;
  let ci: ConfidenceInterval | null = null;
  let pValue: number | null = null;
  if (decisive > 0) {
    winRate = votes.treatment / decisive;
    pValue = signTestP(votes.treatment, decisive);
    const w = exactInterval(votes.treatment, decisive);
    ci = { ...w, method: 'exact' };
    if (n >= 5 && valid.length >= 2) {
      const boot = clusterBootstrap(items, seedFrom(trial.fingerprint));
      if (boot && boot.high - boot.low > w.high - w.low) ci = { ...boot, method: 'cluster-bootstrap' };
    }
  }

  let verdict: Verdict = 'not-enough';
  if (ci && decisive >= MIN_DECISIVE_VOTES) {
    verdict = ci.low > 0.5 ? 'treatment' : ci.high < 0.5 ? 'placebo' : 'cant-tell';
  }

  const itemsWon = { treatment: 0, placebo: 0, tie: 0 };
  for (const item of items) itemsWon[item.winner]++;

  const neitherRate = votes.total > 0 ? votes.neither / votes.total : 0;
  const warnings: WarningCode[] = [];
  if (decisive < MIN_DECISIVE_VOTES) warnings.push('few-votes');
  if (valid.length >= 2) warnings.push('clustered');
  if (votes.total > 0 && neitherRate >= 0.25) warnings.push('many-neither');
  if (n < 5) warnings.push('few-items');

  return {
    ballots: valid.length,
    votes,
    decisive,
    winRate,
    effectPts: winRate === null ? null : (winRate - 0.5) * 100,
    ci,
    pValue,
    verdict,
    items,
    itemsWon,
    ...(trial.prediction !== undefined
      ? { prediction: { predicted: trial.prediction, actual: itemsWon.treatment, of: n } }
      : {}),
    costMultiple: ratio(trial.treatment.costPerAnswer, trial.placebo.costPerAnswer),
    latencyMultiple: ratio(trial.treatment.medianLatencyMs, trial.placebo.medianLatencyMs),
    neitherRate,
    warnings,
  };
}

/** Wilson score interval for k successes out of n (z = 1.96). */
export function wilson(k: number, n: number, z = 1.96): { low: number; high: number } {
  if (n <= 0) return { low: 0, high: 1 };
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

/**
 * Exact (Clopper-Pearson) 95% interval for k successes out of n. It excludes 0.5
 * exactly when the two-sided sign test gives p < 0.05, so verdict and p-value agree.
 */
export function exactInterval(k: number, n: number, alpha = 0.05): { low: number; high: number } {
  if (n <= 0) return { low: 0, high: 1 };
  const lnFact = logFactorials(n);
  const lnC = (i: number) => lnFact[n]! - lnFact[i]! - lnFact[n - i]!;
  // P(X >= k) and P(X <= k) for success probability p.
  const upperTail = (p: number) => {
    let sum = 0;
    for (let i = k; i <= n; i++) sum += Math.exp(lnC(i) + i * Math.log(p) + (n - i) * Math.log1p(-p));
    return sum;
  };
  const lowerTail = (p: number) => {
    let sum = 0;
    for (let i = 0; i <= k; i++) sum += Math.exp(lnC(i) + i * Math.log(p) + (n - i) * Math.log1p(-p));
    return sum;
  };
  // Bisection on monotone tails: upperTail rises with p, lowerTail falls with p.
  const solve = (f: (p: number) => number, rising: boolean) => {
    let lo = 0;
    let hi = 1;
    for (let iter = 0; iter < 60; iter++) {
      const mid = (lo + hi) / 2;
      if ((f(mid) < alpha / 2) === rising) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  return {
    low: k === 0 ? 0 : solve(upperTail, true),
    high: k === n ? 1 : solve(lowerTail, false),
  };
}

/** Two-sided exact binomial (sign) test p-value, p = 0.5. */
export function signTestP(k: number, n: number): number {
  if (n <= 0) return 1;
  const lnFact = logFactorials(n);
  const pmf = (i: number) => Math.exp(lnFact[n]! - lnFact[i]! - lnFact[n - i]! - n * Math.LN2);
  const tail = Math.min(k, n - k);
  let sum = 0;
  for (let i = 0; i <= tail; i++) sum += pmf(i);
  return Math.min(1, 2 * sum);
}

/** Percentile bootstrap over items (each item keeps all of its votes), 95%. */
function clusterBootstrap(items: ItemResult[], seed: number): { low: number; high: number } | null {
  const rand = mulberry32(seed);
  const rates: number[] = [];
  for (let r = 0; r < BOOTSTRAP_RESAMPLES; r++) {
    let t = 0;
    let d = 0;
    for (let j = 0; j < items.length; j++) {
      const item = items[Math.floor(rand() * items.length)]!;
      t += item.treatment;
      d += item.treatment + item.placebo;
    }
    if (d > 0) rates.push(t / d);
  }
  if (rates.length < BOOTSTRAP_RESAMPLES / 2) return null;
  rates.sort((a, b) => a - b);
  const at = (q: number) => rates[Math.min(rates.length - 1, Math.max(0, Math.floor(q * (rates.length - 1))))]!;
  return { low: at(0.025), high: at(0.975) };
}

function logFactorials(n: number): number[] {
  const out = [0];
  for (let i = 1; i <= n; i++) out[i] = out[i - 1]! + Math.log(i);
  return out;
}

function seedFrom(fingerprint: string): number {
  const seed = parseInt(fingerprint.slice(0, 8), 16);
  return Number.isFinite(seed) ? seed : 1;
}

function ratio(a: number | undefined, b: number | undefined): number | null {
  return a !== undefined && b !== undefined && a > 0 && b > 0 ? a / b : null;
}
