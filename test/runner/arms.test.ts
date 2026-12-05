import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnswerCache, createArm, formatAge, getPath, headerNames, median, oldestCachedAge, runArm } from '../../src/runner';
import type { Arm, CreateArmInput } from '../../src/runner';

const AGENT = resolve(__dirname, '../fixtures/cli/agent.mjs');
const agentCmd = (prefix: string) => `node "${AGENT}" ${prefix}`;

const signal = () => new AbortController().signal;

let server: Server;
let base: string;
let inFlight = 0;
let maxInFlight = 0;
const seen: { url: string; auth?: string; team?: string; body: unknown }[] = [];

beforeAll(async () => {
  server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : undefined;
    seen.push({ url: req.url ?? '', auth: req.headers.authorization, team: req.headers['x-team'] as string | undefined, body });
    const q = (body as { question?: string })?.question ?? '';
    const json = (status: number, value: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    switch (req.url) {
      case '/plain':
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
        res.end(`  plain: ${q}\n`);
        return;
      case '/default':
        return json(200, { output: `default: ${q}` });
      case '/nested':
        return json(200, { data: { items: [{ text: `nested: ${q}` }] } });
      case '/nofield':
        return json(200, { something: 'else' });
      case '/fail':
        return json(500, { error: 'server exploded' });
      case '/echo-auth':
        return json(401, { error: `rejected token ${req.headers['x-api-token'] ?? ''}` });
      case '/slow': {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 40));
        inFlight--;
        return json(200, { answer: `slow: ${q}` });
      }
      case '/hang':
        await new Promise((r) => setTimeout(r, 2000));
        return json(200, { answer: 'too late' });
      case '/v1/chat/completions': {
        const b = body as { model: string; messages: { role: string; content: string }[] };
        const user = b.messages.at(-1)?.content ?? '';
        const system = b.messages.find((m) => m.role === 'system')?.content;
        return json(200, {
          choices: [{ message: { role: 'assistant', content: `${b.model}${system ? ` [${system}]` : ''}: ${user}` } }],
        });
      }
      case '/parts/chat/completions':
        return json(200, { choices: [{ message: { content: [{ type: 'text', text: 'part one ' }, { type: 'text', text: 'two' }] } }] });
      default:
        res.writeHead(404);
        res.end();
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((r) => server.close(() => r())));

const input = (spec: string, extra: Partial<CreateArmInput> = {}): CreateArmInput => ({
  spec,
  role: 'treatment',
  env: { ...process.env, OPENAI_API_KEY: undefined, OPENAI_BASE_URL: undefined },
  cwd: process.cwd(),
  questionCount: 2,
  ...extra,
});

describe('cmd arms', () => {
  it('sends the question on stdin and in SUGARPILL_QUESTION, returns trimmed stdout', async () => {
    const arm = await createArm(input(`cmd:${agentCmd('T')}`));
    expect(arm.kind).toBe('cmd');
    expect(arm.source).toBe('cmd:node');
    expect(await arm.ask('What is 2+2?\nmultiline', 0, signal())).toBe('T: answer to What is 2+2?\nmultiline');
  });

  it('treats a bare string as a command', async () => {
    const arm = await createArm(input(agentCmd('B')));
    expect(arm.kind).toBe('cmd');
    expect(await arm.ask('hi', 0, signal())).toBe('B: answer to hi');
  });

  it('fails on a nonzero exit with the stderr tail', async () => {
    const arm = await createArm(input(agentCmd('T'), { env: { ...process.env, FAIL_ON: 'bad' } }));
    await expect(arm.ask('a bad question', 0, signal())).rejects.toThrow(/exited with 1: boom: refused/);
  });
});

describe('http arms', () => {
  it('reads a text/plain body', async () => {
    const arm = await createArm(input(`${base}/plain`));
    expect(arm.source).toBe('http');
    expect(arm.cacheByDefault).toBe(false);
    expect(await arm.ask('q1', 0, signal())).toBe('plain: q1');
    expect(seen.at(-1)?.body).toEqual({ question: 'q1' });
  });

  it('finds the answer in default JSON fields or a custom path', async () => {
    expect(await (await createArm(input(`${base}/default`))).ask('q', 0, signal())).toBe('default: q');
    const nested = await createArm(input(`${base}/nested`, { options: { field: 'data.items.0.text' } }));
    expect(await nested.ask('q', 0, signal())).toBe('nested: q');
  });

  it('reports missing fields and HTTP errors', async () => {
    await expect((await createArm(input(`${base}/nofield`))).ask('q', 0, signal())).rejects.toThrow(/could not find the answer/);
    await expect((await createArm(input(`${base}/fail`))).ask('q', 0, signal())).rejects.toThrow(/HTTP 500/);
  });

  it('never puts credentials or the host in the source', async () => {
    const arm = await createArm(input(`http://user:secret@internal.example:1/x?token=abc`));
    expect(arm.source).toBe('http');
  });

  it('sends extra headers, fills ${VAR} from the environment and keeps values out of errors', async () => {
    const env = { ...process.env, TEAM: 'blue', TOKEN: 'tok-SECRET-99' };
    const arm = await createArm(
      input(`${base}/default`, { env, options: { headers: ['X-Team: ${TEAM}', 'Authorization: Bearer ${TOKEN}'] } }),
    );
    expect(await arm.ask('q', 0, signal())).toBe('default: q');
    expect(seen.at(-1)).toMatchObject({ team: 'blue', auth: 'Bearer tok-SECRET-99' });
    expect(arm.source).toBe('http');
    expect(arm.identity).not.toContain('tok-SECRET-99');
    expect(arm.identity).toContain('authorization,x-team');

    const echo = await createArm(input(`${base}/echo-auth`, { env, options: { headers: ['X-Api-Token: ${TOKEN}'] } }));
    const err = await echo.ask('q', 0, signal()).catch((e: Error) => e.message);
    expect(err).toMatch(/HTTP 401: .*rejected token \*\*\*/);
    expect(err).not.toContain('tok-SECRET-99');

    // A different header value changes the cache identity, without the value appearing in it.
    const other = await createArm(input(`${base}/default`, { env: { ...env, TEAM: 'red' }, options: { headers: ['X-Team: ${TEAM}'] } }));
    const same = await createArm(input(`${base}/default`, { env, options: { headers: ['X-Team: ${TEAM}'] } }));
    expect(other.identity).not.toBe(same.identity);
  });

  it('rejects malformed headers, missing variables and headers on other arms', async () => {
    await expect(createArm(input(`${base}/default`, { options: { headers: ['no colon here'] } }))).rejects.toThrow(
      /--treatment-header must look like "Name: value"/,
    );
    await expect(
      createArm(input(`${base}/default`, { env: {}, options: { headers: ['X-Key: ${NOPE_NOT_SET}'] } })),
    ).rejects.toThrow(/--treatment-header X-Key: environment variable NOPE_NOT_SET is not set/);
    await expect(createArm(input(agentCmd('T'), { options: { headers: ['X-Team: a'] } }))).rejects.toThrow(
      /--treatment-header works only with http\(s\):\/\/ and openai: arms/,
    );
    expect(headerNames(['X-Team: a', 'authorization: b', 'junk'])).toEqual(['authorization', 'x-team']);
  });
});

describe('openai arms', () => {
  it('calls chat completions with the key and optional system prompt', async () => {
    const arm = await createArm(
      input('openai:tiny-model', {
        role: 'placebo',
        options: { baseUrl: `${base}/v1/`, apiKeyEnv: 'MY_KEY', system: 'be brief' },
        env: { MY_KEY: 'sk-test-123' },
      }),
    );
    expect(arm.defaultLabel).toBe('tiny-model');
    expect(arm.source).toBe('openai-compatible:tiny-model');
    expect(arm.cacheByDefault).toBe(true);
    expect(arm.source).not.toContain('sk-test');
    expect(await arm.ask('hello', 0, signal())).toBe('tiny-model [be brief]: hello');
    const last = seen.at(-1)!;
    expect(last.url).toBe('/v1/chat/completions');
    expect(last.auth).toBe('Bearer sk-test-123');
  });

  it('sends extra headers to OpenAI-compatible endpoints', async () => {
    const arm = await createArm(
      input('openai:m', { options: { baseUrl: `${base}/v1`, headers: ['X-Team: ${TEAM}'] }, env: { TEAM: 'green' } }),
    );
    expect(await arm.ask('hi', 0, signal())).toBe('m: hi');
    expect(seen.at(-1)?.team).toBe('green');
  });

  it('names the default OpenAI host as openai:<model>', async () => {
    const arm = await createArm(input('openai:gpt-x', { env: { OPENAI_API_KEY: 'sk-x' } }));
    expect(arm.source).toBe('openai:gpt-x');
  });

  it('uses OPENAI_BASE_URL and works without a key for local servers', async () => {
    const arm = await createArm(input('openai:local', { env: { OPENAI_BASE_URL: `${base}/v1` } }));
    expect(await arm.ask('hey', 0, signal())).toBe('local: hey');
    expect(seen.at(-1)?.auth).toBeUndefined();
  });

  it('joins array content parts', async () => {
    const arm = await createArm(input('openai:m', { options: { baseUrl: `${base}/parts` } }));
    expect(await arm.ask('x', 0, signal())).toBe('part one two');
  });

  it('requires a key for the default OpenAI host', async () => {
    await expect(createArm(input('openai:some-model', { env: {} }))).rejects.toThrow(/OPENAI_API_KEY is not set/);
  });
});

describe('file arms', () => {
  it('returns precomputed answers aligned with the questions', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'sugarpill-arm-'));
    await writeFile(join(dir, 'a.txt'), 'first\nanswer\n---\nsecond answer\n');
    const arm = await createArm(input('file:a.txt', { cwd: dir }));
    expect(arm.live).toBe(false);
    expect(arm.source).toBe('file:a.txt');
    expect(await arm.ask('ignored', 1, signal())).toBe('second answer');
    await expect(createArm(input('file:a.txt', { cwd: dir, questionCount: 3 }))).rejects.toThrow(/has 2 answers but there are 3/);
  });
});

describe('runArm', () => {
  const fast = { concurrency: 2, timeoutMs: 5000, retries: 0, retryDelayMs: 1 };

  it('bounds concurrency', async () => {
    maxInFlight = 0;
    const arm = await createArm(input(`${base}/slow`));
    const results = await runArm(arm, ['a', 'b', 'c', 'd', 'e', 'f'], { ...fast, concurrency: 2 });
    expect(results.every((r) => r.ok)).toBe(true);
    expect(maxInFlight).toBe(2);
  });

  it('retries failures and succeeds on a later attempt', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'sugarpill-flaky-'));
    const arm = await createArm(input(agentCmd('T'), { env: { ...process.env, FLAKY_DIR: dir } }));
    const [r] = await runArm(arm, ['q'], { ...fast, retries: 1 });
    expect(r).toMatchObject({ ok: true, answer: 'T: answer to q', cached: false });
  });

  it('reports final failures, empty answers and timeouts', async () => {
    const arm = await createArm(input(agentCmd('T'), { env: { ...process.env, FAIL_ON: 'x', EMPTY_ON: 'y' } }));
    const [failed, empty, fine] = await runArm(arm, ['x', 'y', 'z'], { ...fast, retries: 1 });
    expect(failed).toMatchObject({ ok: false, attempts: 2 });
    expect(failed && !failed.ok && failed.error).toMatch(/boom/);
    expect(empty).toMatchObject({ ok: false, error: 'empty answer' });
    expect(fine).toMatchObject({ ok: true });

    const hang = await createArm(input(`${base}/hang`));
    const [timedOut] = await runArm(hang, ['q'], { ...fast, timeoutMs: 100 });
    expect(timedOut).toMatchObject({ ok: false, error: 'timed out after 0.1s' });
  });

  it('caches answers and keeps the original latency on hits', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'sugarpill-cache-'));
    const count = join(dir, 'count');
    await writeFile(count, '');
    const arm: Arm = await createArm(input(agentCmd('T'), { env: { ...process.env, COUNT_FILE: count } }));
    const cache = new AnswerCache(join(dir, 'cache'));
    const first = await runArm(arm, ['a', 'b'], { ...fast, cache });
    const second = await runArm(arm, ['a', 'b'], { ...fast, cache });
    expect((await readFile(count, 'utf8')).length).toBe(2);
    expect(second.map((r) => r.ok && r.cached)).toEqual([true, true]);
    expect(second.map((r) => r.ok && r.latencyMs)).toEqual(first.map((r) => r.ok && r.latencyMs));

    expect(second.every((r) => r.ok && typeof r.cachedAt === 'string')).toBe(true);
    expect(oldestCachedAge(second)).toBe('under a minute');
    expect(oldestCachedAge(first)).toBe('');

    const noRead = new AnswerCache(join(dir, 'cache'), false);
    const third = await runArm(arm, ['a'], { ...fast, cache: noRead });
    expect(third[0]).toMatchObject({ ok: true, cached: false });
    expect((await readFile(count, 'utf8')).length).toBe(3);

    // readCache decides per run: false asks again (and still saves), true reuses.
    const fresh = await runArm(arm, ['b'], { ...fast, cache, readCache: false });
    expect(fresh[0]).toMatchObject({ ok: true, cached: false });
    expect((await readFile(count, 'utf8')).length).toBe(4);
    const reused = await runArm(arm, ['b'], { ...fast, cache: noRead, readCache: true });
    expect(reused[0]).toMatchObject({ ok: true, cached: true });
    expect((await readFile(count, 'utf8')).length).toBe(4);
  });

  it('reuses cached answers by default only for openai arms', async () => {
    expect((await createArm(input(agentCmd('T')))).cacheByDefault).toBe(false);
    expect((await createArm(input(`${base}/plain`))).cacheByDefault).toBe(false);
    expect((await createArm(input('openai:m', { options: { baseUrl: `${base}/v1` } }))).cacheByDefault).toBe(true);
  });
});

describe('helpers', () => {
  it('getPath walks objects and arrays', () => {
    expect(getPath({ a: [{ b: 'x' }] }, 'a.0.b')).toBe('x');
    expect(getPath({ a: 1 }, 'a.b')).toBeUndefined();
    expect(getPath({ a: [1] }, 'a.x')).toBeUndefined();
  });

  it('formatAge gives a coarse age', () => {
    expect(formatAge(10_000)).toBe('under a minute');
    expect(formatAge(5 * 60_000)).toBe('5 minutes');
    expect(formatAge(60 * 60_000)).toBe('1 hour');
    expect(formatAge(30 * 3_600_000)).toBe('30 hours');
    expect(formatAge(3 * 86_400_000)).toBe('3 days');
  });

  it('median rounds and handles even counts', () => {
    expect(median([])).toBeUndefined();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 10])).toBe(3);
  });
});
