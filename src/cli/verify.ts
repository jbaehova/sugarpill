import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { envelopeCodeHash, extractTrial, isBuiltEnvelope, verifyTrial } from '../core';
import { type CliIO, UsageError, readText } from './io';
import { loadTemplate } from './template';

export const VERIFY_HELP = `Usage: sugarpill verify <envelope.html> [--expect <code hash>]

Check that an envelope is what it claims to be:
  Trial      its trial matches its fingerprint (blank envelopes have no trial)
  Code       its program is sugarpill's: the code hash equals the blank envelope bundled
             with this CLI, or --expect (the full hash or at least its first 8 characters,
             e.g. from sugarpill-envelope.code.txt on the website or "Code #…" in a file)
  Structure  the file holds nothing besides sugarpill's own parts and the trial

Options
  --expect <hash>   the code hash to compare with, instead of this CLI's own envelope
  --json            print the checks as JSON
  -h, --help

Exit codes
  0  verified
  1  error (unreadable file, not an envelope)
  2  usage error
  3  does not verify
`;

interface Check {
  ok: boolean;
  detail: string;
}

export async function verifyCommand(argv: string[], io: CliIO): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      options: { expect: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
      allowPositionals: true,
      strict: true,
    });
  } catch (err) {
    throw new UsageError((err as Error).message);
  }
  const { values, positionals } = parsed;
  if (values.help) {
    io.stdout(VERIFY_HELP);
    return 0;
  }
  const [file, ...extra] = positionals;
  if (!file) throw new UsageError('Missing the envelope (.html) file (see sugarpill verify --help)');
  if (extra.length > 0) throw new UsageError('verify takes one envelope file');
  const expect = values.expect?.trim().toLowerCase();
  if (expect !== undefined && !/^[0-9a-f]{8,64}$/.test(expect)) {
    throw new UsageError('--expect must be a code hash: 8 to 64 hex characters');
  }

  const html = await readText(resolve(io.cwd, file), 'Envelope');
  let trial;
  try {
    trial = extractTrial(html);
  } catch (err) {
    throw new Error(`${file} is not a sugarpill envelope: ${(err as Error).message}`);
  }

  const checks: Record<'trial' | 'code' | 'structure', Check> = {
    trial: trial
      ? (await verifyTrial(trial))
        ? { ok: true, detail: `"${trial.title}": fingerprint #${trial.fingerprint.slice(0, 8)} matches its content` }
        : { ok: false, detail: `"${trial.title}": edited after it was sealed (fingerprint #${trial.fingerprint.slice(0, 8)} does not match)` }
      : { ok: true, detail: 'blank envelope (no trial)' },
    code: { ok: false, detail: '' },
    structure: isBuiltEnvelope(html)
      ? { ok: true, detail: "nothing besides sugarpill's own parts and the trial" }
      : { ok: false, detail: 'the file has content sugarpill did not put there, or it was made by an older sugarpill that did not build envelopes this way' },
  };

  const code = await envelopeCodeHash(html);
  let reference: string;
  let against: string;
  if (expect) {
    reference = expect;
    against = 'the expected hash';
  } else {
    reference = await envelopeCodeHash(await loadTemplate(io.env, io.cwd));
    against = io.env.SUGARPILL_TEMPLATE?.trim() ? 'the template in SUGARPILL_TEMPLATE' : "this CLI's blank envelope";
  }
  checks.code = code.startsWith(reference)
    ? { ok: true, detail: `#${code.slice(0, 8)} matches ${against}` }
    : { ok: false, detail: `#${code.slice(0, 8)} differs from ${against} (#${reference.slice(0, 8)})` };

  const ok = checks.trial.ok && checks.code.ok && checks.structure.ok;
  if (values.json) {
    io.stdout(`${JSON.stringify({ ok, codeHash: code, reference, checks }, null, 2)}\n`);
  } else {
    const lines = (Object.entries(checks) as [string, Check][]).map(
      ([name, c]) => `${c.ok ? '✓' : '✗'} ${(name[0]!.toUpperCase() + name.slice(1)).padEnd(10)} ${c.detail}`,
    );
    lines.push('', ok ? 'Verified.' : 'Does not verify: do not trust this file or the ballots made with it.');
    io.stdout(`${lines.join('\n')}\n`);
  }
  return ok ? 0 : 3;
}
