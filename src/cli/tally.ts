import { extname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { extractTrial, parseBallots, parseTrial, tally, unsealMapping, verifyTrial } from '../core';
import type { Mapping, Trial } from '../core';
import { type CliIO, UsageError, readText } from './io';
import { formatReport } from './report';

export const TALLY_HELP = `Usage: sugarpill tally <envelope.html | trial.json> [ballot files…] [options]

Count the ballot lines (SP1.… / SP2.…) and say whether your AI beats the sugar pill.
Ballot files can be anything that contains the codes, e.g. a whole exported chat.
With no ballot files, ballots are read from stdin.

Options
  --code <reveal code>   required for trials sealed with --reveal creator
  --json                 print the raw result as JSON
  -h, --help
`;

export async function tallyCommand(argv: string[], io: CliIO): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      options: { code: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
      allowPositionals: true,
      strict: true,
    });
  } catch (err) {
    throw new UsageError((err as Error).message);
  }
  const { values, positionals } = parsed;
  if (values.help) {
    io.stdout(TALLY_HELP);
    return 0;
  }
  const [trialFile, ...ballotFiles] = positionals;
  if (!trialFile) throw new UsageError('Missing the envelope (.html) or trial (.json) file (see sugarpill tally --help)');

  const trial = await loadTrial(resolve(io.cwd, trialFile));
  if (!(await verifyTrial(trial))) {
    io.stderr('⚠️  This trial does not match its fingerprint: the file was edited after it was sealed.\n');
  }

  let ballotText: string;
  if (ballotFiles.length > 0) {
    const texts = await Promise.all(ballotFiles.map((f) => readText(resolve(io.cwd, f), 'Ballot file')));
    ballotText = texts.join('\n');
  } else if (!io.stdinIsTTY) {
    ballotText = await io.readStdin();
  } else {
    throw new UsageError('No ballots: pass ballot files or pipe the ballot lines into stdin');
  }

  const mapping = await unsealWithCode(trial, values.code);

  const fp = trial.fingerprint.slice(0, 6);
  const parsedBallots = parseBallots(ballotText, { fp, itemCount: trial.items.length });
  const result = tally(trial, mapping, parsedBallots.ballots);

  if (values.json) {
    io.stdout(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    io.stdout(formatReport(trial, result, { rejected: parsedBallots.rejected, duplicates: parsedBallots.duplicates }));
  }
  if (parsedBallots.ballots.length === 0) {
    io.stderr(`No valid ballots for this trial (fingerprint ${fp}) were found.\n`);
  }
  return 0;
}

/** Unseal the answer key, with the reveal code for creator-sealed trials. */
export async function unsealWithCode(trial: Trial, code: string | undefined): Promise<Mapping> {
  if (trial.reveal === 'creator' && !code?.trim()) {
    throw new UsageError('This trial is sealed by its creator: pass --code <reveal code>');
  }
  try {
    return await unsealMapping(trial, code?.trim() || undefined);
  } catch {
    throw new Error(code ? 'Wrong reveal code: could not unseal the answer key' : 'Could not unseal the answer key');
  }
}

/** Read a trial from an envelope (.html) or a trial (.json) file. */
export async function loadTrial(path: string): Promise<Trial> {
  const text = await readText(path, 'Trial file');
  if (extname(path).toLowerCase() === '.json') {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (err) {
      throw new Error(`${path} is not valid JSON: ${(err as Error).message}`);
    }
    return parseTrial(value);
  }
  const trial = extractTrial(text);
  if (!trial) throw new Error(`${path} is a blank envelope: it has no sealed trial in it`);
  return trial;
}
