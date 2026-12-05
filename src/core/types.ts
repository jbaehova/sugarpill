/**
 * sugarpill trial format, version 1.
 *
 * A trial is a set of real questions, each answered by two arms:
 *   - treatment: the AI system being tested (the "real pill")
 *   - placebo:   a cheap plain model (the "sugar pill")
 * The two answers are stored as A/B in a random order. Which side is the
 * treatment is kept in a sealed (encrypted) mapping, so voters judge blind.
 */

export const FORMAT = 'sugarpill' as const;
export const FORMAT_VERSION = 1 as const;

export type Side = 'A' | 'B';

/**
 * A voter's pick for one item.
 * `tie` = both answers are fine (both usable), `neither` = neither answer is usable.
 * Picking A or B means that answer is usable (otherwise the voter would pick `neither`).
 */
export type Choice = 'A' | 'B' | 'tie' | 'neither';

/** After voting, a voter's guess of which side held the treatment, or 'unsure'. */
export type Guess = Side | 'unsure';

/**
 * immediate: the voter sees which answer was which right after voting
 *            (the mapping key ships inside the file; this is obfuscation, not secrecy).
 * creator:   results stay sealed until someone enters the creator's reveal code.
 */
export type RevealMode = 'immediate' | 'creator';

export interface ArmInfo {
  /** Display name shown after the reveal, e.g. "Company assistant". */
  label: string;
  /** Optional cost of one answer, in `Trial.currency`. */
  costPerAnswer?: number;
  /** Optional median latency of one answer in milliseconds (filled by the CLI runner). */
  medianLatencyMs?: number;
  /** Optional free-form description of where answers came from, e.g. "openai:some-model". */
  source?: string;
}

/** Input to sealTrial(): answers are still labelled by arm. */
export interface TrialDraftItem {
  question: string;
  treatment: string;
  placebo: string;
}

export interface TrialDraft {
  title: string;
  treatment: ArmInfo;
  placebo: ArmInfo;
  /** ISO 4217-ish code used for costs. Default "USD". */
  currency?: string;
  /** Creator's sealed prediction: on how many items the treatment will win. */
  prediction?: number;
  reveal: RevealMode;
  items: TrialDraftItem[];
}

export interface TrialItem {
  /** Stable short id, unique within the trial (e.g. "q1"). */
  id: string;
  question: string;
  answers: { A: string; B: string };
}

export interface SealedMapping {
  alg: 'AES-GCM';
  /** 'raw': `key` holds the base64url AES key (immediate mode). 'PBKDF2': key derived from the reveal code. */
  kdf: 'raw' | 'PBKDF2';
  /** base64url raw AES-256 key. Present only when kdf === 'raw'. */
  key?: string;
  /** base64url salt. Present only when kdf === 'PBKDF2'. */
  salt?: string;
  /** PBKDF2-SHA-256 iterations. Present only when kdf === 'PBKDF2'. */
  iterations?: number;
  /** base64url 12-byte IV. */
  iv: string;
  /** base64url ciphertext of JSON.stringify(Mapping). */
  data: string;
}

export interface Trial {
  format: typeof FORMAT;
  version: typeof FORMAT_VERSION;
  /** Random id, 12 chars [a-z2-7]. */
  id: string;
  title: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
  treatment: ArmInfo;
  placebo: ArmInfo;
  currency: string;
  prediction?: number;
  reveal: RevealMode;
  items: TrialItem[];
  sealed: SealedMapping;
  /**
   * Lowercase hex SHA-256 of canonicalJson(trial without `fingerprint`).
   * Display the first 8 chars; ballots carry the first 6.
   */
  fingerprint: string;
}

/** The secret: for each item index, which side holds the treatment answer. */
export interface Mapping {
  treatment: Side[];
}

export interface Ballot {
  /** 1 = "SP1." codes (no guesses), 2 = "SP2." codes (with guesses). */
  version: 1 | 2;
  /** First 6 hex chars of the trial fingerprint. */
  fp: string;
  /** Random voter id, 4 chars [a-z2-7]; used to drop duplicate pastes. */
  voter: string;
  /** One entry per trial item, in canonical item order. null = skipped. */
  choices: (Choice | null)[];
  /**
   * Blinding check (version 2): one entry per item in canonical order; null = not asked.
   * Voters are asked on up to GUESS_ITEMS items, after they finished voting.
   */
  guesses?: (Guess | null)[];
}

export type Outcome = 'treatment' | 'placebo' | 'tie' | 'neither';

export interface ItemResult {
  itemId: string;
  question: string;
  treatment: number;
  placebo: number;
  tie: number;
  neither: number;
  /** Majority among decisive votes; 'tie' when equal (including 0-0). */
  winner: 'treatment' | 'placebo' | 'tie';
  /**
   * True when this item's own votes are strong evidence (anytime-valid e-value >= 20).
   * With few votes per item this is usually false: show the winner as "too close to call".
   */
  clear: boolean;
}

export interface ConfidenceInterval {
  /** Bounds on the treatment win rate among decisive votes, 0..1. */
  low: number;
  high: number;
  /**
   * anytime = anytime-valid 95% confidence sequence (stays valid however often results are checked);
   * two-way-bootstrap = resampling both questions and voters (accounts for voters' personal leanings).
   */
  method: 'anytime' | 'two-way-bootstrap';
}

/** A style difference that can let voters tell the two arms apart. */
export type TellCode =
  /** Answer length differs a lot (median characters). */
  | 'length'
  /** Markdown lists, bold, headings, tables or code in one arm far more often. */
  | 'formatting'
  /** Source references ("[1]", "section 5.1", "according to the handbook"). */
  | 'citations'
  /** URLs. */
  | 'links'
  /** The system talks about itself or its documents ("as an AI", "in the documents I have"). */
  | 'self-reference';

export interface Tell {
  code: TellCode;
  /** For 'length': median answer length in characters. Otherwise: share of answers (0..1) with the feature. */
  treatment: number;
  placebo: number;
}

export interface BlindingResult {
  /** Guesses that named a side (correct + incorrect). */
  named: number;
  correct: number;
  incorrect: number;
  unsure: number;
  /**
   * Bang-style blinding index: (correct - incorrect) / (named + unsure), -1..1.
   * 0 = voters could not tell, 1 = every voter knew. null when nobody guessed.
   */
  index: number | null;
  /** correct / named, with an exact 95% interval. null when named === 0. */
  accuracy: number | null;
  accuracyCi: { low: number; high: number } | null;
  /**
   * broken:  accuracy interval entirely above 50% — voters could tell which was which.
   * held:    at least MIN_GUESSES guesses and no evidence that voters could tell.
   * too-few: fewer than MIN_GUESSES guesses.
   */
  status: 'broken' | 'held' | 'too-few';
}

/** Share of answers each arm got that voters marked usable, as bounds (0..1). */
export interface UsableRange {
  /** Counting only answers known to be usable (picked, or "both fine"). */
  low: number;
  /** Also counting the answer that lost a pick, whose usability is unknown. */
  high: number;
}

export type Verdict =
  /** The treatment is preferred over the sugar pill (CI entirely above 50%). */
  | 'treatment'
  /** The sugar pill is preferred (CI entirely below 50%). */
  | 'placebo'
  /** Enough votes, but the CI straddles 50%: voters can't tell them apart. */
  | 'cant-tell'
  /** Fewer than MIN_DECISIVE_VOTES decisive votes. */
  | 'not-enough';

export type WarningCode =
  /** Voters could tell which answer was which: preferences may reflect expectations. */
  | 'unblinded'
  /** The two arms differ in style in ways that can give them away (see `tells`). */
  | 'style-tells'
  /** Fewer than MIN_DECISIVE_VOTES decisive votes. */
  | 'few-votes'
  /** Several voters judged the same items; CI accounts for this via item-level bootstrap. */
  | 'clustered'
  /** Many "neither usable" votes (>= 25% of all votes). */
  | 'many-neither'
  /** Fewer than 5 items: results say little about the system in general. */
  | 'few-items';

export interface TrialResult {
  /** Unique ballots counted. */
  ballots: number;
  votes: { treatment: number; placebo: number; tie: number; neither: number; total: number };
  /** treatment + placebo votes. */
  decisive: number;
  /** Treatment share of decisive votes, 0..1. null when decisive === 0. */
  winRate: number | null;
  /** (winRate - 0.5) * 100, in percentage points. null when decisive === 0. */
  effectPts: number | null;
  /** The interval the verdict is based on (the more conservative one). */
  ci: ConfidenceInterval | null;
  /**
   * Anytime-valid p-value for "no preference" (= min(1, 1 / eValue)); valid however
   * often the results are checked. Treats votes as independent.
   */
  pValue: number | null;
  /** Mixture e-value against "no preference" (uniform prior on the win rate). */
  eValue: number | null;
  verdict: Verdict;
  items: ItemResult[];
  itemsWon: { treatment: number; placebo: number; tie: number };
  /** Present when the trial has a prediction. actual = itemsWon.treatment. */
  prediction?: { predicted: number; actual: number; of: number };
  /** treatment.costPerAnswer / placebo.costPerAnswer when both are > 0. */
  costMultiple: number | null;
  /** treatment.medianLatencyMs / placebo.medianLatencyMs when both are > 0. */
  latencyMultiple: number | null;
  /** neither / total votes, 0..1 (0 when total === 0). */
  neitherRate: number;
  /** Usable-answer share per arm, from picks + "both fine" + "neither usable". null when no votes. */
  usable: { treatment: UsableRange; placebo: UsableRange } | null;
  /**
   * Cost of one usable answer per arm (costPerAnswer / usable share), as a range.
   * low uses usable.high, high uses usable.low (null when no answer is known usable).
   * null when costs are missing, there are no votes, or every vote was "neither usable".
   */
  costPerUsable: {
    treatment: { low: number; high: number | null };
    placebo: { low: number; high: number | null };
  } | null;
  blinding: BlindingResult;
  tells: Tell[];
  warnings: WarningCode[];
}

export const MIN_DECISIVE_VOTES = 10;
/** Blinding is judged only with at least this many guesses. */
export const MIN_GUESSES = 10;
/** How many items each voter is asked to guess on after voting. */
export const GUESS_ITEMS = 3;
/** e-value threshold for 95% anytime-valid evidence (1 / 0.05). */
export const E_THRESHOLD = 20;
