import {
  FORMAT,
  FORMAT_VERSION,
  type ArmInfo,
  type Mapping,
  type SealedMapping,
  type Side,
  type Trial,
  type TrialDraft,
  type TrialItem,
} from './types';
import {
  canonicalJson,
  fromBase64Url,
  randomBase32,
  randomBytes,
  sha256Hex,
  toBase64Url,
  utf8,
} from './util';

const PBKDF2_ITERATIONS = 200_000;
const subtle = () => globalThis.crypto.subtle;

/**
 * Shuffle each item's answers into A/B with crypto randomness, encrypt the
 * mapping, and compute the fingerprint. Throws on an invalid draft
 * (empty title, fewer than 2 items, empty question/answer, bad prediction).
 * In 'creator' mode returns a human-friendly revealCode ("XXXX-XXXX-XXXX",
 * base32) that is NOT stored in the trial.
 */
export async function sealTrial(draft: TrialDraft): Promise<{ trial: Trial; revealCode?: string }> {
  validateDraft(draft);

  const sides = randomBytes(draft.items.length);
  const mapping: Mapping = { treatment: Array.from(sides, (b): Side => (b & 1 ? 'B' : 'A')) };
  const items: TrialItem[] = draft.items.map((item, i) => {
    const treatment = item.treatment.trim();
    const placebo = item.placebo.trim();
    const treatmentIsA = mapping.treatment[i] === 'A';
    return {
      id: `q${i + 1}`,
      question: item.question.trim(),
      answers: treatmentIsA ? { A: treatment, B: placebo } : { A: placebo, B: treatment },
    };
  });

  const id = randomBase32(12);
  let revealCode: string | undefined;
  let sealed: SealedMapping;
  if (draft.reveal === 'creator') {
    revealCode = formatRevealCode(randomBase32(12));
    const salt = randomBytes(16);
    const key = await deriveKey(revealCode, salt, PBKDF2_ITERATIONS);
    sealed = {
      alg: 'AES-GCM',
      kdf: 'PBKDF2',
      salt: toBase64Url(salt),
      iterations: PBKDF2_ITERATIONS,
      ...(await encryptMapping(key, mapping, id)),
    };
  } else {
    const raw = randomBytes(32);
    const key = await subtle().importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt']);
    sealed = { alg: 'AES-GCM', kdf: 'raw', key: toBase64Url(raw), ...(await encryptMapping(key, mapping, id)) };
  }

  const unsigned: Omit<Trial, 'fingerprint'> = {
    format: FORMAT,
    version: FORMAT_VERSION,
    id,
    title: draft.title.trim(),
    createdAt: new Date().toISOString(),
    treatment: cleanArm(draft.treatment),
    placebo: cleanArm(draft.placebo),
    currency: draft.currency?.trim() || 'USD',
    ...(draft.prediction !== undefined ? { prediction: draft.prediction } : {}),
    reveal: draft.reveal,
    items,
    sealed,
  };
  const trial: Trial = { ...unsigned, fingerprint: await computeFingerprint(unsigned) };
  return revealCode ? { trial, revealCode } : { trial };
}

/** Decrypt the mapping. revealCode is required for 'creator' trials; throws on a wrong code. */
export async function unsealMapping(trial: Trial, revealCode?: string): Promise<Mapping> {
  const { sealed } = trial;
  let key: CryptoKey;
  if (sealed.kdf === 'raw') {
    if (!sealed.key) throw new Error('Sealed mapping is missing its key');
    key = await subtle().importKey('raw', fromBase64Url(sealed.key) as BufferSource, 'AES-GCM', false, ['decrypt']);
  } else {
    if (!revealCode || !revealCode.trim()) throw new Error('This trial needs the reveal code');
    if (!sealed.salt || !sealed.iterations) throw new Error('Sealed mapping is missing its salt');
    key = await deriveKey(revealCode, fromBase64Url(sealed.salt), sealed.iterations);
  }

  let plain: ArrayBuffer;
  try {
    plain = await subtle().decrypt(
      {
        name: 'AES-GCM',
        iv: fromBase64Url(sealed.iv) as BufferSource,
        additionalData: utf8(trial.id) as BufferSource,
      },
      key,
      fromBase64Url(sealed.data) as BufferSource,
    );
  } catch {
    throw new Error(sealed.kdf === 'raw' ? 'Sealed mapping is corrupted' : 'Wrong reveal code');
  }

  const mapping = JSON.parse(new TextDecoder().decode(plain)) as Mapping;
  if (
    !mapping ||
    !Array.isArray(mapping.treatment) ||
    mapping.treatment.length !== trial.items.length ||
    mapping.treatment.some((s) => s !== 'A' && s !== 'B')
  ) {
    throw new Error('Sealed mapping does not match the trial');
  }
  return mapping;
}

/** Lowercase hex SHA-256 of canonicalJson(trial minus `fingerprint`). */
export async function computeFingerprint(trial: Omit<Trial, 'fingerprint'> | Trial): Promise<string> {
  const { fingerprint: _ignored, ...rest } = trial as Trial;
  return sha256Hex(canonicalJson(rest));
}

/** True when trial.fingerprint matches its content. */
export async function verifyTrial(trial: Trial): Promise<boolean> {
  return (await computeFingerprint(trial)) === trial.fingerprint;
}

/** Validate an unknown value as a Trial (shape only, not the fingerprint). Throws with a readable message. */
export function parseTrial(value: unknown): Trial {
  const fail = (msg: string): never => {
    throw new Error(`Not a valid sugarpill trial: ${msg}`);
  };
  if (!isRecord(value)) return fail('expected an object');
  if (value.format !== FORMAT) return fail('missing "format": "sugarpill"');
  if (value.version !== FORMAT_VERSION) return fail(`unsupported version ${String(value.version)}`);
  for (const key of ['id', 'title', 'createdAt', 'currency', 'fingerprint'] as const) {
    if (typeof value[key] !== 'string') fail(`"${key}" must be a string`);
  }
  if (value.reveal !== 'immediate' && value.reveal !== 'creator') fail('"reveal" must be immediate or creator');
  checkArm(value.treatment, 'treatment', fail);
  checkArm(value.placebo, 'placebo', fail);
  if (!Array.isArray(value.items) || value.items.length < 2) fail('"items" must have at least 2 entries');
  (value.items as unknown[]).forEach((item, i) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.question !== 'string' ||
      !isRecord(item.answers) ||
      typeof item.answers.A !== 'string' ||
      typeof item.answers.B !== 'string'
    ) {
      fail(`item ${i + 1} is malformed`);
    }
  });
  if (value.prediction !== undefined) {
    const p = value.prediction;
    if (typeof p !== 'number' || !Number.isInteger(p) || p < 0 || p > (value.items as unknown[]).length) {
      fail('"prediction" must be an integer between 0 and the item count');
    }
  }
  const sealed = value.sealed;
  if (
    !isRecord(sealed) ||
    sealed.alg !== 'AES-GCM' ||
    (sealed.kdf !== 'raw' && sealed.kdf !== 'PBKDF2') ||
    typeof sealed.iv !== 'string' ||
    typeof sealed.data !== 'string'
  ) {
    fail('"sealed" is malformed');
  }
  return value as unknown as Trial;
}

/** Normalize a typed reveal code: case, spaces and dashes don't matter; 0/1/8 read as O/I/B. */
export function normalizeRevealCode(code: string): string {
  return code
    .toUpperCase()
    .replace(/0/g, 'O')
    .replace(/1/g, 'I')
    .replace(/8/g, 'B')
    .replace(/[^A-Z2-7]/g, '');
}

function formatRevealCode(raw: string): string {
  const upper = raw.toUpperCase();
  return `${upper.slice(0, 4)}-${upper.slice(4, 8)}-${upper.slice(8, 12)}`;
}

async function deriveKey(code: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await subtle().importKey(
    'raw',
    utf8(normalizeRevealCode(code)) as BufferSource,
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptMapping(key: CryptoKey, mapping: Mapping, trialId: string): Promise<{ iv: string; data: string }> {
  const iv = randomBytes(12);
  const data = await subtle().encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: utf8(trialId) as BufferSource },
    key,
    utf8(JSON.stringify(mapping)) as BufferSource,
  );
  return { iv: toBase64Url(iv), data: toBase64Url(new Uint8Array(data)) };
}

function validateDraft(draft: TrialDraft): void {
  if (!draft.title?.trim()) throw new Error('The trial needs a title');
  if (!draft.treatment?.label?.trim() || !draft.placebo?.label?.trim()) throw new Error('Both arms need a label');
  if (draft.reveal !== 'immediate' && draft.reveal !== 'creator') throw new Error('reveal must be immediate or creator');
  if (!Array.isArray(draft.items) || draft.items.length < 2) throw new Error('A trial needs at least 2 questions');
  draft.items.forEach((item, i) => {
    if (!item.question?.trim()) throw new Error(`Question ${i + 1} is empty`);
    if (!item.treatment?.trim()) throw new Error(`Question ${i + 1} has no answer from ${draft.treatment.label}`);
    if (!item.placebo?.trim()) throw new Error(`Question ${i + 1} has no answer from ${draft.placebo.label}`);
  });
  if (draft.prediction !== undefined) {
    const p = draft.prediction;
    if (!Number.isInteger(p) || p < 0 || p > draft.items.length) {
      throw new Error(`The prediction must be a whole number from 0 to ${draft.items.length}`);
    }
  }
  for (const arm of [draft.treatment, draft.placebo]) {
    for (const value of [arm.costPerAnswer, arm.medianLatencyMs]) {
      if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
        throw new Error(`Costs and latencies must be non-negative numbers (${arm.label})`);
      }
    }
  }
}

function cleanArm(arm: ArmInfo): ArmInfo {
  const out: ArmInfo = { label: arm.label.trim() };
  if (arm.costPerAnswer !== undefined) out.costPerAnswer = arm.costPerAnswer;
  if (arm.medianLatencyMs !== undefined) out.medianLatencyMs = arm.medianLatencyMs;
  if (arm.source?.trim()) out.source = arm.source.trim();
  return out;
}

function checkArm(value: unknown, name: string, fail: (msg: string) => never): void {
  if (!isRecord(value) || typeof value.label !== 'string') fail(`"${name}" must have a label`);
  const arm = value as Record<string, unknown>;
  for (const key of ['costPerAnswer', 'medianLatencyMs']) {
    if (arm[key] !== undefined && typeof arm[key] !== 'number') fail(`"${name}.${key}" must be a number`);
  }
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

