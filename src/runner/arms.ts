import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { readList } from './questions';

export type ArmRole = 'treatment' | 'placebo';
export type ArmKind = 'cmd' | 'http' | 'openai' | 'file';

/** Per-arm flags: --<arm>-field, --<arm>-base-url, --<arm>-api-key-env, --<arm>-system, --<arm>-header. */
export interface ArmOptions {
  field?: string;
  baseUrl?: string;
  apiKeyEnv?: string;
  system?: string;
  /**
   * Extra request headers for http and openai arms, each "Name: value". `${VAR}` in a value is
   * read from the environment. Values are secrets: never stored in the trial or printed.
   */
  headers?: string[];
}

export interface Arm {
  kind: ArmKind;
  /** Everything that changes the answer, used for the cache key. Never printed. */
  identity: string;
  /** Short human description, safe to store in the trial (no keys, no credentials). */
  source: string;
  /** Suggested display label (model name for openai arms). */
  defaultLabel?: string;
  /** Whether answers should be cached and timed (false for precomputed file answers). */
  live: boolean;
  /**
   * Whether cached answers are reused unless the user says otherwise. True for openai arms (a model
   * name pins the answers well enough); false for cmd and http arms, whose code can change behind the
   * same command or URL. --cache and --no-cache override it.
   */
  cacheByDefault: boolean;
  ask(question: string, index: number, signal: AbortSignal): Promise<string>;
}

export interface CreateArmInput {
  spec: string;
  /** The flag the arm came from (--treatment, --placebo or --judge); used in error messages. */
  role: ArmRole | 'judge';
  options?: ArmOptions;
  env: Record<string, string | undefined>;
  cwd: string;
  /** Number of questions; file arms must provide exactly this many answers. */
  questionCount: number;
}

export const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_FIELDS = ['answer', 'output', 'text', 'response', 'content', 'choices.0.message.content'];

export async function createArm(input: CreateArmInput): Promise<Arm> {
  const spec = input.spec.trim();
  if (!spec) throw new Error(`--${input.role} is empty`);
  const opts = input.options ?? {};
  const isHttp = /^https?:\/\//i.test(spec);
  const isOpenai = spec.startsWith('openai:');
  if (opts.headers?.length && !isHttp && !isOpenai) {
    throw new Error(`--${input.role}-header works only with http(s):// and openai: arms`);
  }
  if (isHttp) return httpArm(spec, opts, resolveHeaders(opts.headers, input));
  if (isOpenai) return openaiArm(spec.slice('openai:'.length).trim(), input, resolveHeaders(opts.headers, input));
  if (spec.startsWith('file:')) return fileArm(spec.slice('file:'.length).trim(), input);
  if (spec.startsWith('cmd:')) return cmdArm(spec.slice('cmd:'.length).trim(), input);
  return cmdArm(spec, input);
}

// ---------------------------------------------------------------- cmd

function cmdArm(command: string, input: CreateArmInput): Arm {
  if (!command) throw new Error(`--${input.role}: empty command`);
  const firstWord = command.split(/\s+/)[0] ?? command;
  return {
    kind: 'cmd',
    identity: `cmd\n${input.cwd}\n${command}`,
    source: `cmd:${firstWord.split(/[\\/]/).pop()}`,
    live: true,
    cacheByDefault: false,
    ask: (question, _index, signal) => runCommand(command, question, input, signal),
  };
}

function runCommand(command: string, question: string, input: CreateArmInput, signal: AbortSignal): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, {
      shell: true,
      cwd: input.cwd,
      env: { ...input.env, SUGARPILL_QUESTION: question } as NodeJS.ProcessEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      fn();
    };
    const onAbort = () => {
      child.kill('SIGKILL');
      finish(() => reject(abortError(signal)));
    };
    if (signal.aborted) return onAbort();
    signal.addEventListener('abort', onAbort, { once: true });
    child.stdout.on('data', (c: Buffer) => out.push(c));
    child.stderr.on('data', (c: Buffer) => err.push(c));
    child.on('error', (e) => finish(() => reject(new Error(`command failed to start: ${e.message}`))));
    child.on('close', (code, sig) => {
      finish(() => {
        if (code === 0) return resolvePromise(Buffer.concat(out).toString('utf8').trim());
        const stderr = Buffer.concat(err).toString('utf8').trim();
        const tail = stderr ? `: ${truncate(stderr.split('\n').slice(-3).join(' | '), 200)}` : '';
        reject(new Error(`command exited with ${code ?? sig}${tail}`));
      });
    });
    child.stdin.on('error', () => {
      /* the command may not read stdin; ignore EPIPE */
    });
    child.stdin.end(question);
  });
}

// ---------------------------------------------------------------- http

function httpArm(url: string, opts: ArmOptions, extra: ResolvedHeaders): Arm {
  try {
    new URL(url);
  } catch {
    throw new Error(`Invalid URL: ${redactUrl(url)}`);
  }
  const field = opts.field?.trim() || undefined;
  return {
    kind: 'http',
    identity: `http\n${url}\n${field ?? ''}${extra.identity}`,
    // No host: internal hostnames are not something to send around inside every envelope.
    source: 'http',
    live: true,
    cacheByDefault: false,
    async ask(question, _index, signal) {
      const res = await doFetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/plain;q=0.9, */*;q=0.5',
          ...extra.headers,
        },
        body: JSON.stringify({ question }),
        signal,
      });
      const body = await res.text();
      if (!res.ok) {
        const shown = redactSecrets(body.trim(), Object.values(extra.headers));
        throw new Error(`HTTP ${res.status}${body ? `: ${truncate(shown, 200)}` : ''}`);
      }
      const type = res.headers.get('content-type') ?? '';
      let json: unknown;
      let isJson = false;
      if (type.includes('json') || (!type.startsWith('text/') && /^\s*[[{"]/.test(body))) {
        try {
          json = JSON.parse(body);
          isJson = true;
        } catch {
          if (type.includes('json')) throw new Error('response is not valid JSON');
        }
      }
      if (!isJson) {
        if (field) throw new Error(`--field ${field} given but the response is not JSON`);
        return body.trim();
      }
      if (typeof json === 'string') return json.trim();
      if (field) {
        const value = getPath(json, field);
        if (value === undefined) throw new Error(`response has no field "${field}"`);
        return stringifyAnswer(value, field);
      }
      for (const candidate of DEFAULT_FIELDS) {
        const value = getPath(json, candidate);
        if (typeof value === 'string') return value.trim();
      }
      throw new Error(`could not find the answer in the JSON response; pass --<arm>-field (tried ${DEFAULT_FIELDS.join(', ')})`);
    },
  };
}

// ---------------------------------------------------------------- openai

function openaiArm(model: string, input: CreateArmInput, extra: ResolvedHeaders): Arm {
  if (!model) throw new Error(`--${input.role}: openai:<model> needs a model name`);
  const opts = input.options ?? {};
  const baseUrl = (opts.baseUrl?.trim() || input.env.OPENAI_BASE_URL?.trim() || DEFAULT_OPENAI_BASE_URL).replace(/\/+$/, '');
  const endpoint = /\/chat\/completions$/.test(baseUrl) ? baseUrl : `${baseUrl}/chat/completions`;
  const keyEnv = opts.apiKeyEnv?.trim() || 'OPENAI_API_KEY';
  const apiKey = input.env[keyEnv]?.trim() || undefined;
  const isDefaultHost = baseUrl === DEFAULT_OPENAI_BASE_URL;
  if (!apiKey && isDefaultHost) {
    throw new Error(`--${input.role} openai:${model}: environment variable ${keyEnv} is not set`);
  }
  try {
    new URL(endpoint);
  } catch {
    throw new Error(`Invalid base URL for --${input.role}: ${redactUrl(baseUrl)}`);
  }
  const system = opts.system;
  return {
    kind: 'openai',
    identity: `openai\n${endpoint}\n${model}\n${system ?? ''}${extra.identity}`,
    // A custom endpoint is named without its host: internal hostnames stay out of envelopes.
    source: isDefaultHost ? `openai:${model}` : `openai-compatible:${model}`,
    defaultLabel: model,
    live: true,
    cacheByDefault: true,
    async ask(question, _index, signal) {
      const messages: { role: string; content: string }[] = [];
      if (system) messages.push({ role: 'system', content: system });
      messages.push({ role: 'user', content: question });
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (apiKey) headers.authorization = `Bearer ${apiKey}`;
      Object.assign(headers, extra.headers);
      const res = await doFetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ model, messages }), signal });
      const body = await res.text();
      if (!res.ok) {
        const shown = redactSecrets(body.trim(), [apiKey, ...Object.values(extra.headers)]);
        throw new Error(`HTTP ${res.status}${body ? `: ${truncate(shown, 200)}` : ''}`);
      }
      let json: unknown;
      try {
        json = JSON.parse(body);
      } catch {
        throw new Error('chat completions response is not valid JSON');
      }
      const content = getPath(json, 'choices.0.message.content');
      if (typeof content === 'string') return content.trim();
      if (Array.isArray(content)) {
        const text = content
          .map((part) => (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string' ? (part as { text: string }).text : ''))
          .join('');
        if (text.trim()) return text.trim();
      }
      throw new Error('chat completions response has no choices[0].message.content');
    },
  };
}

// ---------------------------------------------------------------- file

async function fileArm(path: string, input: CreateArmInput): Promise<Arm> {
  if (!path) throw new Error(`--${input.role}: file:<path> needs a path`);
  const full = resolve(input.cwd, path);
  const answers = await readList(full, 'answer');
  if (answers.length !== input.questionCount) {
    throw new Error(
      `--${input.role} file:${path} has ${answers.length} answers but there are ${input.questionCount} questions`,
    );
  }
  const name = path.split(/[\\/]/).pop() ?? path;
  return {
    kind: 'file',
    identity: `file\n${full}`,
    source: `file:${name}`,
    live: false,
    cacheByDefault: false,
    async ask(_question, index) {
      return answers[index] ?? '';
    },
  };
}

// ---------------------------------------------------------------- headers

interface ResolvedHeaders {
  headers: Record<string, string>;
  /** Appended to the arm identity (cache key): header names, plus a hash of the values. */
  identity: string;
}

const HEADER_RE = /^([A-Za-z0-9!#$%&'*+.^_`|~-]+)\s*:\s*(.*)$/;

/**
 * Parse "Name: value" header flags and fill in ${VAR} from the environment. Errors name the
 * flag and the variable, never the value.
 */
export function resolveHeaders(raw: string[] | undefined, input: Pick<CreateArmInput, 'role' | 'env'>): ResolvedHeaders {
  if (!raw || raw.length === 0) return { headers: {}, identity: '' };
  const flag = `--${input.role}-header`;
  const headers: Record<string, string> = {};
  for (const entry of raw) {
    const match = HEADER_RE.exec(entry.trim());
    if (!match) {
      const name = entry.split(':')[0]?.trim();
      throw new Error(`${flag} must look like "Name: value"${name ? ` (got a header named "${clipName(name)}")` : ''}`);
    }
    const name = match[1]!;
    const value = match[2]!.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_m, variable: string) => {
      const found = input.env[variable];
      if (found === undefined || found === '') throw new Error(`${flag} ${name}: environment variable ${variable} is not set`);
      return found;
    });
    headers[name] = value;
  }
  const names = Object.keys(headers)
    .map((n) => n.toLowerCase())
    .sort();
  const digest = createHash('sha256').update(JSON.stringify(Object.entries(headers).sort())).digest('hex').slice(0, 16);
  return { headers, identity: `\nheaders ${names.join(',')} ${digest}` };
}

/** Header names (lowercase, sorted) from "Name: value" flags, for keys that must not depend on values. */
export function headerNames(raw: string[] | undefined): string[] {
  return (raw ?? [])
    .map((entry) => HEADER_RE.exec(entry.trim())?.[1]?.toLowerCase())
    .filter((n): n is string => !!n)
    .sort();
}

function clipName(name: string): string {
  return name.length > 40 ? `${name.slice(0, 39)}…` : name;
}

// ---------------------------------------------------------------- helpers

async function doFetch(url: string, init: RequestInit & { signal: AbortSignal }): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    if (init.signal.aborted) throw abortError(init.signal);
    const cause = (err as { cause?: { code?: string; message?: string } }).cause;
    throw new Error(`request failed: ${cause?.code ?? cause?.message ?? (err as Error).message}`);
  }
}

function abortError(signal: AbortSignal): Error {
  const reason = signal.reason;
  return reason instanceof Error ? reason : new Error('aborted');
}

/** Read a dot path like "a.b.0.c" from parsed JSON. */
export function getPath(value: unknown, path: string): unknown {
  let current: unknown = value;
  for (const segment of path.split('.')) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      if (!/^\d+$/.test(segment)) return undefined;
      current = current[Number(segment)];
    } else if (typeof current === 'object') {
      current = (current as Record<string, unknown>)[segment];
    } else {
      return undefined;
    }
  }
  return current;
}

function stringifyAnswer(value: unknown, field: string): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  throw new Error(`field "${field}" is not a string`);
}

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function redactUrl(url: string): string {
  return url.replace(/\/\/[^/@]*@/, '//***@');
}

function redactSecrets(text: string, secrets: (string | undefined)[]): string {
  let out = text;
  // Longest first, so a secret that contains another is hidden whole.
  for (const secret of [...secrets].filter((x): x is string => !!x && x.length >= 4).sort((a, b) => b.length - a.length)) {
    out = out.split(secret).join('***');
  }
  return out;
}
