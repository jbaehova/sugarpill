import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface CachedAnswer {
  answer: string;
  latencyMs?: number;
  createdAt: string;
}

/**
 * On-disk answer cache: one JSON file per (arm identity, question) in
 * <cwd>/.sugarpill/cache. `read: false` ignores cached answers but still
 * saves fresh ones, so a later run can reuse them. runArm's `readCache`
 * decides per arm (see Arm.cacheByDefault).
 */
export class AnswerCache {
  constructor(
    readonly dir: string,
    readonly read = true,
  ) {}

  static key(identity: string, question: string): string {
    return createHash('sha256').update(identity).update('\n\u0000\n').update(question).digest('hex');
  }

  /** A cached answer, or undefined. `force` reads even when the cache was made with read = false. */
  async get(identity: string, question: string, force = false): Promise<CachedAnswer | undefined> {
    if (!this.read && !force) return undefined;
    try {
      const raw = await readFile(join(this.dir, `${AnswerCache.key(identity, question)}.json`), 'utf8');
      const value = JSON.parse(raw) as Partial<CachedAnswer>;
      if (typeof value.answer !== 'string' || value.answer.trim() === '') return undefined;
      return {
        answer: value.answer,
        latencyMs: typeof value.latencyMs === 'number' ? value.latencyMs : undefined,
        createdAt: typeof value.createdAt === 'string' ? value.createdAt : '',
      };
    } catch {
      return undefined;
    }
  }

  async set(identity: string, question: string, value: Omit<CachedAnswer, 'createdAt'>): Promise<void> {
    try {
      await mkdir(this.dir, { recursive: true });
      const entry: CachedAnswer = { ...value, createdAt: new Date().toISOString() };
      await writeFile(join(this.dir, `${AnswerCache.key(identity, question)}.json`), JSON.stringify(entry), 'utf8');
    } catch {
      // A cache write failure must never fail the run.
    }
  }
}
