import { readFile } from 'node:fs/promises';

export interface CliIO {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  /** Reads all of stdin. */
  readStdin: () => Promise<string>;
  stdinIsTTY: boolean;
  stderrIsTTY: boolean;
  cwd: string;
  env: Record<string, string | undefined>;
  /** Test hook: base retry delay in ms (default 500). */
  retryDelayMs?: number;
}

/** Bad flags or arguments: exit code 2. */
export class UsageError extends Error {}

export function processIO(): CliIO {
  return {
    stdout: (t) => process.stdout.write(t),
    stderr: (t) => process.stderr.write(t),
    readStdin: () => readStream(process.stdin),
    stdinIsTTY: Boolean(process.stdin.isTTY),
    stderrIsTTY: Boolean(process.stderr.isTTY),
    cwd: process.cwd(),
    env: process.env,
  };
}

async function readStream(stream: NodeJS.ReadableStream): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  return Buffer.concat(chunks).toString('utf8');
}

export async function readText(path: string, what: string): Promise<string> {
  try {
    return await readFile(path, 'utf8');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    throw new Error(code === 'ENOENT' ? `${what} not found: ${path}` : `Cannot read ${what} ${path}: ${(err as Error).message}`);
  }
}

export function parseIntFlag(name: string, value: string | undefined, min: number): number | undefined {
  if (value === undefined) return undefined;
  if (!/^-?\d+$/.test(value.trim())) throw new UsageError(`--${name} must be an integer`);
  const n = Number(value);
  if (n < min) throw new UsageError(`--${name} must be at least ${min}`);
  return n;
}

export function parseNumberFlag(name: string, value: string | undefined, opts: { min: number; exclusive?: boolean }): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value.trim());
  if (value.trim() === '' || !Number.isFinite(n)) throw new UsageError(`--${name} must be a number`);
  if (opts.exclusive ? n <= opts.min : n < opts.min) {
    throw new UsageError(`--${name} must be ${opts.exclusive ? 'greater than' : 'at least'} ${opts.min}`);
  }
  return n;
}

/**
 * --cache / --no-cache: true (reuse cached answers for every arm), false (never), or undefined
 * (each arm's default: openai arms reuse them, command and http arms do not).
 */
export function cacheChoice(cache: boolean | undefined, noCache: boolean | undefined): boolean | undefined {
  if (cache && noCache) throw new UsageError('Pass either --cache or --no-cache, not both');
  if (cache) return true;
  if (noCache) return false;
  return undefined;
}
