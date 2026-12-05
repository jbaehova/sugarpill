import {
  BLIND_HELD_MAX,
  E_THRESHOLD,
  FOLLOWS_PICK_HIGH,
  FOLLOWS_PICK_MIN,
  MIN_DECISIVE_VOTES,
  MIN_GUESSES,
  PLANNING_DECISIVE_SHARE,
  SIMILAR_MARGIN,
  type Ballot,
  type BlindingResult,
  type Choice,
  type ConfidenceInterval,
  type IntervalMode,
  type ItemResult,
  type Mapping,
  type Outcome,
  type Side,
  type TallyOptions,
  type Trial,
  type TrialResult,
  type UsableRange,
  type Verdict,
  type WarningCode,
} from './types';
import { detectTells } from './tells';
import { mulberry32 } from './util';

const BOOTSTRAP_RESAMPLES = 2000;

/** Translate a voter's A/B choice into an outcome for the arms. */
export function outcomeOf(choice: Choice, treatmentSide: Side): Outcome {
  if (choice === 'tie') return 'tie';
  if (choice === 'neither') return 'neither';
  return choice === treatmentSide ? 'treatment' : 'placebo';
}

/**
 * Aggregate ballots into results. Ballots whose length differs from the item count are ignored.
 *
 * Interval: the wider of
 *   - in 'anytime' mode (default), an anytime-valid 95% confidence sequence (stays valid however
 *     often results are checked); in 'fixed' mode, an exact fixed-sample interval (one look only), and
 *   - a two-way bootstrap 95% interval resampling questions AND voters (2000 resamples, RNG seeded
 *     from the fingerprint so results are reproducible; only when items >= 5 and ballots >= 2).
 * Verdict: 'not-enough' if decisive < MIN_DECISIVE_VOTES; otherwise 'treatment' if ci.low > 0.5,
 * 'placebo' if ci.high < 0.5, 'similar' if the CI lies within 0.5 ± SIMILAR_MARGIN, else 'cant-tell'.
 */
export function tally(trial: Trial, mapping: Mapping, ballots: Ballot[], opts: TallyOptions = {}): TrialResult {
  const mode: IntervalMode = opts.interval ?? 'anytime';
  const n = trial.items.length;
  const valid = ballots.filter((b) => b.choices.length === n);

  // outcomes[v][i]: what voter v's choice on item i means for the arms.
  const outcomes: (Outcome | null)[][] = valid.map((b) =>
    b.choices.map((c, i) => (c === null ? null : outcomeOf(c, mapping.treatment[i]!))),
  );

  const items: ItemResult[] = trial.items.map((item) => ({
    itemId: item.id,
    question: item.question,
    treatment: 0,
    placebo: 0,
    tie: 0,
    neither: 0,
    winner: 'tie',
    clear: false,
  }));
  for (const row of outcomes) {
    row.forEach((o, i) => {
      if (o) items[i]![o]++;
    });
  }
  for (const item of items) {
    item.winner = item.treatment > item.placebo ? 'treatment' : item.placebo > item.treatment ? 'placebo' : 'tie';
    item.clear = eValue(item.treatment, item.treatment + item.placebo) >= E_THRESHOLD;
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
  let e: number | null = null;
  if (decisive > 0) {
    winRate = votes.treatment / decisive;
    e = eValue(votes.treatment, decisive);
    if (mode === 'fixed') {
      pValue = signTestP(votes.treatment, decisive);
      ci = { ...exactInterval(votes.treatment, decisive), method: 'exact' };
    } else {
      pValue = Math.min(1, 1 / e);
      ci = { ...anytimeInterval(votes.treatment, decisive), method: 'anytime' };
    }
    if (n >= 5 && valid.length >= 2) {
      const boot = twoWayBootstrap(outcomes, seedFrom(trial.fingerprint));
      if (boot && boot.high - boot.low > ci.high - ci.low) ci = { ...boot, method: 'two-way-bootstrap' };
    }
  }

  let verdict: Verdict = 'not-enough';
  if (ci && decisive >= MIN_DECISIVE_VOTES) {
    verdict =
      ci.low > 0.5
        ? 'treatment'
        : ci.high < 0.5
          ? 'placebo'
          : ci.low >= 0.5 - SIMILAR_MARGIN && ci.high <= 0.5 + SIMILAR_MARGIN
            ? 'similar'
            : 'cant-tell';
  }

  const itemsWon = { treatment: 0, placebo: 0, tie: 0 };
  for (const item of items) itemsWon[item.winner]++;

  const usable = usableRanges(votes);
  const blinding = blindingOf(valid, mapping);
  const tells = detectTells(
    trial.items.map((item, i) => {
      const side = mapping.treatment[i]!;
      return { treatment: item.answers[side], placebo: item.answers[side === 'A' ? 'B' : 'A'] };
    }),
  );

  const neitherRate = votes.total > 0 ? votes.neither / votes.total : 0;
  const warnings: WarningCode[] = [];
  if (blinding.status === 'broken') warnings.push('unblinded');
  if (tells.length > 0) warnings.push('style-tells');
  if (decisive < MIN_DECISIVE_VOTES) warnings.push('few-votes');
  if (valid.length >= 2) warnings.push('clustered');
  if (votes.total > 0 && neitherRate >= 0.25) warnings.push('many-neither');
  if (n < 5) warnings.push('few-items');

  return {
    ballots: valid.length,
    votes,
    decisive,
    decisiveShare: votes.total > 0 ? decisive / votes.total : null,
    threshold: thresholdShare(decisive, mode),
    mode,
    winRate,
    effectPts: winRate === null ? null : (winRate - 0.5) * 100,
    ci,
    pValue,
    eValue: e,
    verdict,
    items,
    itemsWon,
    ...(trial.prediction !== undefined
      ? { prediction: { predicted: trial.prediction, actual: itemsWon.treatment, of: n } }
      : {}),
    costMultiple: ratio(trial.treatment.costPerAnswer, trial.placebo.costPerAnswer),
    latencyMultiple: ratio(trial.treatment.medianLatencyMs, trial.placebo.medianLatencyMs),
    neitherRate,
    usable,
    costPerUsable: costPerUsableOf(trial, usable),
    blinding,
    tells,
    warnings,
  };
}

/**
 * Usable share per arm. A pick means the picked answer is usable (otherwise the voter would
 * have chosen "neither"); "both fine" means both are; "neither" means neither is. The losing
 * answer of a pick is unknown, which is what makes this a range.
 */
function usableRanges(votes: TrialResult['votes']): TrialResult['usable'] {
  if (votes.total === 0) return null;
  const range = (own: number, other: number): UsableRange => ({
    low: (own + votes.tie) / votes.total,
    high: (own + votes.tie + other) / votes.total,
  });
  return { treatment: range(votes.treatment, votes.placebo), placebo: range(votes.placebo, votes.treatment) };
}

function costPerUsableOf(trial: Trial, usable: TrialResult['usable']): TrialResult['costPerUsable'] {
  const tc = trial.treatment.costPerAnswer;
  const pc = trial.placebo.costPerAnswer;
  // Both arms share the same upper bound (everything but "neither usable"), so when it is 0
  // no answer was usable at all and there is no cost per usable answer to report.
  if (!usable || tc === undefined || pc === undefined || usable.treatment.high === 0) return null;
  const arm = (cost: number, u: UsableRange) => ({
    low: cost / u.high,
    high: u.low > 0 ? cost / u.low : null,
  });
  return { treatment: arm(tc, usable.treatment), placebo: arm(pc, usable.placebo) };
}

/**
 * Bang-style blinding check from the voters' guesses of which side was the treatment.
 * Status, checked in order: broken (accuracy interval entirely above 50%), too-few (fewer than
 * MIN_GUESSES guesses), held (interval below BLIND_HELD_MAX, or nobody named a side), unclear.
 */
function blindingOf(ballots: Ballot[], mapping: Mapping): BlindingResult {
  let correct = 0;
  let incorrect = 0;
  let unsure = 0;
  let matched = 0;
  let of = 0;
  for (const ballot of ballots) {
    ballot.guesses?.forEach((g, i) => {
      if (g === null || g === undefined) return;
      if (g === 'unsure') {
        unsure++;
        return;
      }
      if (g === mapping.treatment[i]) correct++;
      else incorrect++;
      const choice = ballot.choices[i];
      if (choice === 'A' || choice === 'B') {
        of++;
        if (choice === g) matched++;
      }
    });
  }
  const named = correct + incorrect;
  const total = named + unsure;
  const accuracyCi = named > 0 ? exactInterval(correct, named) : null;
  const status: BlindingResult['status'] =
    accuracyCi && accuracyCi.low > 0.5
      ? 'broken'
      : total < MIN_GUESSES
        ? 'too-few'
        : !accuracyCi || accuracyCi.high < BLIND_HELD_MAX
          ? 'held'
          : 'unclear';
  const byQuality =
    (status === 'broken' || status === 'unclear') && of >= FOLLOWS_PICK_MIN && matched / of >= FOLLOWS_PICK_HIGH;
  return {
    named,
    correct,
    incorrect,
    unsure,
    index: total > 0 ? (correct - incorrect) / total : null,
    accuracy: named > 0 ? correct / named : null,
    accuracyCi,
    status,
    followsPick: of > 0 ? { matched, of } : null,
    byQuality,
  };
}

/**
 * The share of decisive votes one side needs, with n decisive votes, for the verdict to name it:
 * the smallest k / n (k >= n / 2) with eValue(k, n) >= E_THRESHOLD ('anytime'), or with a two-sided
 * sign test p < 0.05 ('fixed'). A lower bound: it treats votes as independent, and the bootstrap
 * can demand more. null when n < MIN_DECISIVE_VOTES or no share would do.
 */
export function thresholdShare(n: number, mode: IntervalMode = 'anytime'): number | null {
  if (!Number.isInteger(n) || n < MIN_DECISIVE_VOTES) return null;
  for (let k = Math.ceil(n / 2); k <= n; k++) {
    const clears = mode === 'fixed' ? signTestP(k, n) < 0.05 && k * 2 > n : eValue(k, n) >= E_THRESHOLD;
    if (clears) return k / n;
  }
  return null;
}

/**
 * Planning: with `items` questions and `voters` voters, about how many decisive votes to expect
 * (assuming `decisiveShare` of all votes pick a side) and the share one side would then need.
 */
export function plannedThreshold(
  items: number,
  voters: number,
  decisiveShare = PLANNING_DECISIVE_SHARE,
): { decisive: number; share: number | null } {
  const decisive = Math.max(0, Math.round(items * voters * decisiveShare));
  return { decisive, share: thresholdShare(decisive) };
}

/**
 * Mixture e-value against p = 0.5 after k wins in n decisive votes, with a uniform prior
 * on the win rate: 2^n * B(k + 1, n - k + 1). A nonnegative martingale under "no preference",
 * so P(it ever reaches 20) <= 5% however often it is checked (Ville's inequality).
 */
export function eValue(k: number, n: number): number {
  if (n <= 0) return 1;
  const lnFact = logFactorials(n + 1);
  return Math.exp(lnFact[k]! + lnFact[n - k]! - lnFact[n + 1]! + n * Math.LN2);
}

/**
 * Anytime-valid 95% confidence sequence for the win rate after k wins in n decisive votes
 * (beta-binomial mixture with a uniform prior). Wider than a fixed-n interval, but stays
 * valid however often results are checked. Excludes 0.5 exactly when eValue(k, n) >= 1/alpha.
 */
export function anytimeInterval(k: number, n: number, alpha = 0.05): { low: number; high: number } {
  if (n <= 0) return { low: 0, high: 1 };
  const lnFact = logFactorials(n + 1);
  const logB = lnFact[k]! + lnFact[n - k]! - lnFact[n + 1]!;
  const limit = Math.log(1 / alpha);
  // log E_p = logB - [k log p + (n - k) log(1 - p)]: convex in p, below 0 at p = k / n.
  const logE = (p: number) => logB - (k * Math.log(p) + (n - k) * Math.log1p(-p));
  const pHat = k / n;
  // Bisect between a point inside the sequence (pHat) and a point outside it (0 or 1).
  const boundary = (inside: number, outside: number) => {
    for (let iter = 0; iter < 60; iter++) {
      const mid = (inside + outside) / 2;
      if (logE(mid) < limit) inside = mid;
      else outside = mid;
    }
    return (inside + outside) / 2;
  };
  return {
    low: k === 0 ? 0 : boundary(pHat, 0),
    high: k === n ? 1 : boundary(pHat, 1),
  };
}

/**
 * Exact (Clopper-Pearson) 95% interval for k successes out of n. It excludes 0.5 exactly
 * when the two-sided sign test gives p < 0.05. Used for the blinding check.
 */
export function exactInterval(k: number, n: number, alpha = 0.05): { low: number; high: number } {
  if (n <= 0) return { low: 0, high: 1 };
  const lnFact = logFactorials(n);
  const lnC = (i: number) => lnFact[n]! - lnFact[i]! - lnFact[n - i]!;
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

/** Wilson score interval for k successes out of n (z = 1.96). Kept for library users. */
export function wilson(k: number, n: number, z = 1.96): { low: number; high: number } {
  if (n <= 0) return { low: 0, high: 1 };
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

/** Two-sided exact binomial (sign) test p-value, p = 0.5 (fixed sample size). */
export function signTestP(k: number, n: number): number {
  if (n <= 0) return 1;
  const lnFact = logFactorials(n);
  const pmf = (i: number) => Math.exp(lnFact[n]! - lnFact[i]! - lnFact[n - i]! - n * Math.LN2);
  const tail = Math.min(k, n - k);
  let sum = 0;
  for (let i = 0; i <= tail; i++) sum += pmf(i);
  return Math.min(1, 2 * sum);
}

/**
 * Percentile bootstrap resampling voters and items together (95%). Each resample draws
 * voters and items with replacement and pools every (voter, item) vote they share, so both
 * a voter's personal leaning and a question's quirks widen the interval.
 */
function twoWayBootstrap(outcomes: (Outcome | null)[][], seed: number): { low: number; high: number } | null {
  const voters = outcomes.length;
  const n = outcomes[0]?.length ?? 0;
  if (voters === 0 || n === 0) return null;
  // Per (voter, item): +1 treatment win, decisive flag.
  const win = outcomes.map((row) => row.map((o) => (o === 'treatment' ? 1 : 0)));
  const dec = outcomes.map((row) => row.map((o) => (o === 'treatment' || o === 'placebo' ? 1 : 0)));
  const rand = mulberry32(seed);
  const itemCount = new Array<number>(n);
  const rates: number[] = [];
  for (let r = 0; r < BOOTSTRAP_RESAMPLES; r++) {
    itemCount.fill(0);
    for (let j = 0; j < n; j++) itemCount[Math.floor(rand() * n)]!++;
    let t = 0;
    let d = 0;
    for (let v = 0; v < voters; v++) {
      const pick = Math.floor(rand() * voters);
      const w = win[pick]!;
      const dd = dec[pick]!;
      for (let i = 0; i < n; i++) {
        const c = itemCount[i]!;
        if (c === 0) continue;
        t += c * w[i]!;
        d += c * dd[i]!;
      }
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
