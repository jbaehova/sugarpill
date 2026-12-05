import type { Mapping, Trial, TrialDraft } from './types';

/**
 * Shuffle each item's answers into A/B with crypto randomness, encrypt the
 * mapping, and compute the fingerprint. Throws on an invalid draft
 * (empty title, fewer than 2 items, empty question/answer, bad prediction).
 * In 'creator' mode returns a human-friendly revealCode ("XXXX-XXXX-XXXX",
 * base32) that is NOT stored in the trial.
 */
export async function sealTrial(draft: TrialDraft): Promise<{ trial: Trial; revealCode?: string }> {
  throw new Error('not implemented');
}

/** Decrypt the mapping. revealCode is required for 'creator' trials; throws on a wrong code. */
export async function unsealMapping(trial: Trial, revealCode?: string): Promise<Mapping> {
  throw new Error('not implemented');
}

/** Lowercase hex SHA-256 of canonicalJson(trial minus `fingerprint`). */
export async function computeFingerprint(trial: Omit<Trial, 'fingerprint'> | Trial): Promise<string> {
  throw new Error('not implemented');
}

/** True when trial.fingerprint matches its content. */
export async function verifyTrial(trial: Trial): Promise<boolean> {
  throw new Error('not implemented');
}

/** Validate an unknown value as a Trial (shape only, not the fingerprint). Throws with a readable message. */
export function parseTrial(value: unknown): Trial {
  throw new Error('not implemented');
}
