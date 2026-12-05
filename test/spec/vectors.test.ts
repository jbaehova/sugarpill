/**
 * Checks that the TypeScript core reproduces every language-neutral vector in spec/vectors.
 * Another implementation (for example a Go CLI) should pass the same files the same way;
 * spec/README.md describes the format, the comparison rules and the algorithms.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  anytimeInterval,
  canonicalJson,
  combineJudgeReadings,
  computeFingerprint,
  detectTells,
  emojiLine,
  encodeBallot,
  eValue,
  exactInterval,
  extractTrial,
  injectTrial,
  judgeAgreement,
  judgePrompt,
  normalizeRevealCode,
  parseBallots,
  parseJudgeReply,
  replyToChoice,
  serializeTrial,
  signTestP,
  tally,
  unsealMapping,
  verifyTrial,
} from '../../src/core';
import { fnv1a, fromBase64Url, mulberry32, toBase64Url, toHex, utf8 } from '../../src/core/util';

interface Vector {
  name: string;
  input: any;
  expected: any;
}

const DIR = new URL('../../spec/vectors/', import.meta.url);
const load = (file: string): Vector[] => JSON.parse(readFileSync(new URL(`${file}.json`, DIR), 'utf8'));

/** Relative tolerance for numbers (spec/README.md, "Comparing results"). */
const TOLERANCE = 1e-9;
/** Files whose numbers are hashes and RNG words: compared exactly. */
const EXACT = new Set(['util', 'ballot-encode']);

/**
 * First difference between an actual result and a vector's expected value, or null.
 * Objects compare by key set (members whose value is undefined count as absent), arrays by
 * position, numbers within TOLERANCE·max(1, |expected|) (exactly in EXACT files), and the
 * strings "Infinity" / "-Infinity" / "NaN" stand for the non-finite numbers.
 */
function mismatch(actual: unknown, expected: unknown, exact: boolean, path = '$'): string | null {
  const show = (v: unknown) => (typeof v === 'number' ? String(v) : JSON.stringify(v));
  const fail = () => `${path}: expected ${show(expected)}, got ${show(actual)}`;
  if (typeof expected === 'number') {
    if (typeof actual !== 'number') return fail();
    if (exact) return actual === expected ? null : fail();
    return Math.abs(actual - expected) <= TOLERANCE * Math.max(1, Math.abs(expected)) ? null : fail();
  }
  if (typeof actual === 'number' && !Number.isFinite(actual)) return String(actual) === expected ? null : fail();
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) return fail();
    if (actual.length !== expected.length) return `${path}: expected ${expected.length} entries, got ${actual.length}`;
    for (let i = 0; i < expected.length; i++) {
      const m = mismatch(actual[i], expected[i], exact, `${path}[${i}]`);
      if (m) return m;
    }
    return null;
  }
  if (expected !== null && typeof expected === 'object') {
    if (actual === null || typeof actual !== 'object' || Array.isArray(actual)) return fail();
    const a = actual as Record<string, unknown>;
    const e = expected as Record<string, unknown>;
    const aKeys = Object.keys(a).filter((k) => a[k] !== undefined).sort();
    const eKeys = Object.keys(e).sort();
    if (aKeys.join('\u0000') !== eKeys.join('\u0000')) {
      return `${path}: expected members ${JSON.stringify(eKeys)}, got ${JSON.stringify(aKeys)}`;
    }
    for (const k of eKeys) {
      const m = mismatch(a[k], e[k], exact, `${path}.${k}`);
      if (m) return m;
    }
    return null;
  }
  return actual === expected ? null : fail();
}

async function aesGcm(key: Uint8Array, iv: Uint8Array, aad: Uint8Array, plaintext: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, 'AES-GCM', false, ['encrypt']);
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad as BufferSource },
    k,
    plaintext as BufferSource,
  );
  return new Uint8Array(data);
}

async function pbkdf2(code: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey('raw', utf8(code) as BufferSource, 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, 256);
  return new Uint8Array(bits);
}

/** unsealMapping, plus proof that the ciphertext is exactly AES-256-GCM(key, iv, AAD = trial id, plaintext). */
async function unseal(input: any): Promise<unknown> {
  const mapping = await unsealMapping(input.trial, input.revealCode);
  const plaintext = JSON.stringify(mapping);
  const sealed = input.trial.sealed;
  const out: Record<string, unknown> = { mapping, plaintext };
  let key: Uint8Array;
  if (sealed.kdf === 'raw') {
    key = fromBase64Url(sealed.key);
  } else {
    key = await pbkdf2(normalizeRevealCode(input.revealCode), fromBase64Url(sealed.salt), sealed.iterations);
    out.key = toHex(key);
  }
  const data = await aesGcm(key, fromBase64Url(sealed.iv), utf8(input.trial.id), utf8(plaintext));
  if (toBase64Url(data) !== sealed.data) throw new Error('re-encrypting the plaintext does not reproduce sealed.data');
  return out;
}

function unknownOp(input: any): never {
  throw new Error(`unknown op ${JSON.stringify(input.op)}`);
}

/** One runner per vector file: input → actual result, shaped like `expected`. */
const RUNNERS: Record<string, (input: any) => unknown> = {
  'canonical-json': (input) => ({ canonical: canonicalJson(input.value) }),

  fingerprint: async (input) => {
    const { fingerprint: _ignored, ...rest } = input.trial;
    return { canonical: canonicalJson(rest), fingerprint: await computeFingerprint(input.trial), valid: await verifyTrial(input.trial) };
  },

  seal: (input) => {
    if (input.op === 'unseal') return unseal(input);
    if (input.op === 'normalize-reveal-code') return { normalized: normalizeRevealCode(input.code) };
    return unknownOp(input);
  },

  'ballot-encode': (input) => {
    const code = encodeBallot(input.ballot);
    const body = code.slice(0, code.lastIndexOf('.'));
    // The checksum formula from spec/README.md, computed independently of encodeBallot.
    return { code, body, fnv1a: fnv1a(body), check: (fnv1a(body) % 1296).toString(36).padStart(2, '0') };
  },

  'ballot-parse': (input) => parseBallots(input.text, input.opts),

  'emoji-line': (input) => ({ line: emojiLine(input.choices, input.mapping) }),

  tells: (input) => ({ tells: detectTells(input.pairs) }),

  'stats-primitives': (input) => {
    switch (input.op) {
      case 'eValue':
        return { value: eValue(input.k, input.n) };
      case 'anytimeInterval':
        return anytimeInterval(input.k, input.n, input.alpha);
      case 'exactInterval':
        return exactInterval(input.k, input.n, input.alpha);
      case 'signTestP':
        return { value: signTestP(input.k, input.n) };
      default:
        return unknownOp(input);
    }
  },

  util: (input) => {
    if (input.op === 'fnv1a') return { hash: fnv1a(input.text) };
    if (input.op === 'mulberry32') {
      const rand = mulberry32(input.seed);
      const values = Array.from({ length: input.count }, () => rand());
      return { uint32: values.map((v) => v * 2 ** 32), values };
    }
    return unknownOp(input);
  },

  tally: (input) => tally(input.trial, input.mapping, input.ballots, input.options),

  judge: (input) => {
    switch (input.op) {
      case 'prompt':
        return { prompt: judgePrompt(input.question, input.first, input.second) };
      case 'parse-reply':
        return { reply: parseJudgeReply(input.text) };
      case 'reply-to-choice':
        return { choice: replyToChoice(input.reply, input.firstSide) };
      case 'combine':
        return combineJudgeReadings(input.aFirst, input.bFirst);
      case 'agreement':
        return judgeAgreement(input.trial, input.mapping, input.humans, input.judge);
      default:
        return unknownOp(input);
    }
  },

  envelope: (input) => {
    switch (input.op) {
      case 'inject':
        return { html: injectTrial(input.template, input.trial) };
      case 'extract':
        return { trial: extractTrial(input.html) };
      case 'serialize':
        return { json: serializeTrial(input.trial) };
      default:
        return unknownOp(input);
    }
  },
};

/** Run a vector; a thrown error becomes { error: message }, as in the files. */
async function outcome(run: () => unknown): Promise<unknown> {
  try {
    return await run();
  } catch (e) {
    return { error: (e as Error).message };
  }
}

describe('spec vectors', () => {
  it('has a runner for every vector file and a file for every runner', () => {
    const files = readdirSync(DIR)
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.replace(/\.json$/, ''))
      .sort();
    expect(files).toEqual(Object.keys(RUNNERS).sort());
  });

  for (const [file, run] of Object.entries(RUNNERS)) {
    describe(file, () => {
      const vectors = load(file);

      it('is an array of uniquely named { name, input, expected }', () => {
        expect(Array.isArray(vectors)).toBe(true);
        expect(vectors.length).toBeGreaterThan(0);
        for (const v of vectors) expect(Object.keys(v).sort()).toEqual(['expected', 'input', 'name']);
        expect(new Set(vectors.map((v) => v.name)).size).toBe(vectors.length);
      });

      for (const v of vectors) {
        it(v.name, async () => {
          const actual = await outcome(() => run(v.input));
          const diff = mismatch(actual, v.expected, EXACT.has(file));
          expect(diff, diff ?? '').toBeNull();
        });
      }
    });
  }
});
