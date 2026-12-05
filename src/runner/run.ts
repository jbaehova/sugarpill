import type { Arm } from './arms';
import type { AnswerCache } from './cache';

export interface RunOptions {
  /** Max calls in flight for this arm. */
  concurrency: number;
  /** Per-call timeout. */
  timeoutMs: number;
  /** Extra attempts after the first failure. */
  retries: number;
  /** Base backoff delay; doubles each retry. Default 500 ms. */
  retryDelayMs?: number;
  cache?: AnswerCache;
  /**
   * Whether to reuse cached answers for this arm. Fresh answers are written to the cache either way.
   * Default: the cache's own `read` setting.
   */
  readCache?: boolean;
  /** Called after each question finishes (success or final failure). */
  onProgress?: (done: number, total: number) => void;
}

export type AnswerResult =
  | { ok: true; answer: string; latencyMs?: number; cached: boolean; /** ISO time the cached answer was saved (hits only). */ cachedAt?: string }
  | { ok: false; error: string; attempts: number };

/** Ask every question to one arm with bounded concurrency, retries, timeout and caching. */
export async function runArm(arm: Arm, questions: string[], opts: RunOptions): Promise<AnswerResult[]> {
  const results: AnswerResult[] = new Array(questions.length);
  const concurrency = Math.max(1, Math.min(opts.concurrency, questions.length || 1));
  let next = 0;
  let done = 0;

  const worker = async () => {
    for (;;) {
      const index = next++;
      if (index >= questions.length) return;
      results[index] = await answerOne(arm, questions[index] ?? '', index, opts);
      done++;
      opts.onProgress?.(done, questions.length);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

async function answerOne(arm: Arm, question: string, index: number, opts: RunOptions): Promise<AnswerResult> {
  const useCache = arm.live && opts.cache;
  if (useCache && (opts.readCache ?? opts.cache!.read)) {
    const hit = await opts.cache!.get(arm.identity, question, true);
    if (hit) {
      return { ok: true, answer: hit.answer, latencyMs: hit.latencyMs, cached: true, ...(hit.createdAt ? { cachedAt: hit.createdAt } : {}) };
    }
  }
  const attempts = 1 + Math.max(0, opts.retries);
  const baseDelay = opts.retryDelayMs ?? 500;
  let lastError = 'unknown error';
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const { answer, latencyMs } = await attemptOnce(arm, question, index, opts.timeoutMs);
      if (useCache) await opts.cache!.set(arm.identity, question, { answer, latencyMs });
      return { ok: true, answer, latencyMs: arm.live ? latencyMs : undefined, cached: false };
    } catch (err) {
      lastError = (err as Error).message || String(err);
      if (!arm.live) break; // precomputed answers will not change on retry
      if (attempt < attempts) {
        const delay = baseDelay * 2 ** (attempt - 1);
        await sleep(delay + Math.random() * delay * 0.25);
      }
    }
  }
  return { ok: false, error: lastError, attempts };
}

async function attemptOnce(
  arm: Arm,
  question: string,
  index: number,
  timeoutMs: number,
): Promise<{ answer: string; latencyMs: number }> {
  const controller = new AbortController();
  const timeoutError = new Error(`timed out after ${formatSeconds(timeoutMs)}`);
  const timer = setTimeout(() => controller.abort(timeoutError), timeoutMs);
  const start = performance.now();
  try {
    const raw = await arm.ask(question, index, controller.signal);
    const answer = (raw ?? '').trim();
    if (!answer) throw new Error('empty answer');
    return { answer, latencyMs: Math.round(performance.now() - start) };
  } catch (err) {
    if (controller.signal.aborted) throw timeoutError;
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** "3 cached (oldest 2 days old)": how old the oldest cache hit among `results` is, or '' without hits. */
export function oldestCachedAge(results: AnswerResult[], now = Date.now()): string {
  let oldest: number | undefined;
  for (const r of results) {
    if (!r.ok || !r.cached || !r.cachedAt) continue;
    const t = Date.parse(r.cachedAt);
    if (Number.isFinite(t) && (oldest === undefined || t < oldest)) oldest = t;
  }
  return oldest === undefined ? '' : formatAge(Math.max(0, now - oldest));
}

/** A coarse age: "under a minute", "5 minutes", "3 hours", "2 days". */
export function formatAge(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.floor(hours / 24);
  return `${days} days`;
}

export function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return Math.round(value);
}

function formatSeconds(ms: number): string {
  const s = ms / 1000;
  return Number.isInteger(s) ? `${s}s` : `${s.toFixed(1)}s`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
