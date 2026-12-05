import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildEnvelopeHtml, envelopeCodeHash, envelopeCsp, injectTrial, sealTrial } from '../../src/core';
import type { EnvelopeParts } from '../../src/core';
import { main } from '../../src/cli/main';

const parts: EnvelopeParts = {
  csp: envelopeCsp('abc='),
  icon: 'data:image/svg+xml,%3Csvg%3E%3C%2Fsvg%3E',
  style: 'body{color:#111}',
  script: 'console.log("sugarpill")',
  notices: 'notices',
};

let dir: string;
let template: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'sugarpill-verify-'));
  template = join(dir, 'blank.html');
  await writeFile(template, buildEnvelopeHtml(parts));
});

async function run(argv: string[], env: Record<string, string | undefined> = {}) {
  let stdout = '';
  let stderr = '';
  const code = await main(argv, {
    stdout: (t) => (stdout += t),
    stderr: (t) => (stderr += t),
    readStdin: async () => '',
    stdinIsTTY: true,
    stderrIsTTY: false,
    cwd: dir,
    env: { ...process.env, SUGARPILL_TEMPLATE: template, ...env },
  });
  return { code, stdout, stderr };
}

async function sealedFile(name = 'trial.html'): Promise<string> {
  const { trial } = await sealTrial({
    title: 'Helpdesk vs sugar pill',
    treatment: { label: 'Ours' },
    placebo: { label: 'Plain' },
    reveal: 'immediate',
    items: [
      { question: 'q1', treatment: 't1', placebo: 'p1' },
      { question: 'q2', treatment: 't2', placebo: 'p2' },
    ],
  });
  await writeFile(join(dir, name), injectTrial(buildEnvelopeHtml(parts), trial));
  return name;
}

describe('sugarpill verify', () => {
  it('verifies a blank envelope and a sealed trial made from the same build', async () => {
    const blank = await run(['verify', 'blank.html']);
    expect(blank.code).toBe(0);
    expect(blank.stdout).toContain('blank envelope');
    expect(blank.stdout).toContain('Verified.');

    const sealed = await run(['verify', await sealedFile()]);
    expect(sealed.code).toBe(0);
    expect(sealed.stdout).toMatch(/✓ Trial .*matches its content/);
    expect(sealed.stdout).toMatch(/✓ Code .*matches the template in SUGARPILL_TEMPLATE/);
    expect(sealed.stdout).toMatch(/✓ Structure/);
  });

  it('fails with exit 3 when the trial was edited', async () => {
    const file = await sealedFile();
    const html = await readFile(join(dir, file), 'utf8');
    await writeFile(join(dir, file), html.replace('Helpdesk vs sugar pill', 'Helpdesk vs sugar pill (edited)'));
    const r = await run(['verify', file]);
    expect(r.code).toBe(3);
    expect(r.stdout).toMatch(/✗ Trial .*edited after it was sealed/);
  });

  it('fails with exit 3 when the code differs or something was added', async () => {
    const file = await sealedFile();
    const html = await readFile(join(dir, file), 'utf8');
    await writeFile(join(dir, 'code.html'), html.replace('console.log("sugarpill")', 'console.log("evil")'));
    const code = await run(['verify', 'code.html']);
    expect(code.code).toBe(3);
    expect(code.stdout).toMatch(/✗ Code /);

    await writeFile(join(dir, 'extra.html'), html.replace('<body>', '<body><script>steal()</script>'));
    const extra = await run(['verify', 'extra.html']);
    expect(extra.code).toBe(3);
    expect(extra.stdout).toMatch(/✓ Code /);
    expect(extra.stdout).toMatch(/✗ Structure /);
  });

  it('compares with --expect: the full hash or a prefix of at least 8 characters', async () => {
    const hash = await envelopeCodeHash(buildEnvelopeHtml(parts));
    expect((await run(['verify', 'blank.html', '--expect', hash])).code).toBe(0);
    expect((await run(['verify', 'blank.html', '--expect', hash.slice(0, 8).toUpperCase()])).code).toBe(0);
    const other = hash.startsWith('0') ? '11111111' : '00000000';
    expect((await run(['verify', 'blank.html', '--expect', other])).code).toBe(3);
    expect((await run(['verify', 'blank.html', '--expect', 'abc'])).code).toBe(2);
  });

  it('prints JSON with --json', async () => {
    const r = await run(['verify', await sealedFile(), '--json']);
    const json = JSON.parse(r.stdout);
    expect(json.ok).toBe(true);
    expect(json.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.keys(json.checks)).toEqual(['trial', 'code', 'structure']);
  });

  it('reports usage and read errors with exit codes 2 and 1', async () => {
    expect((await run(['verify'])).code).toBe(2);
    expect((await run(['verify', 'a.html', 'b.html'])).code).toBe(2);
    expect((await run(['verify', 'missing.html'])).code).toBe(1);
    await writeFile(join(dir, 'plain.html'), '<!doctype html><p>hello</p>');
    const r = await run(['verify', 'plain.html']);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('not a sugarpill envelope');
    expect((await run(['verify', '--help'])).stdout).toContain('Usage: sugarpill verify');
  });
});
