import pkg from '../../package.json';
import { type CliIO, UsageError, processIO } from './io';
import { JUDGE_HELP, judgeCommand } from './judge';
import { SEAL_HELP, sealCommand } from './seal';
import { TALLY_HELP, tallyCommand } from './tally';
import { VERIFY_HELP, verifyCommand } from './verify';

export const HELP = `sugarpill ${pkg.version}
Blind-test your AI against a sugar pill: does it beat a cheap plain model on real questions?

Usage
  sugarpill seal --questions q.txt --treatment <arm> --placebo <arm>   make a blind-test envelope
  sugarpill tally <envelope.html> [ballots.txt]                         count the votes
  sugarpill judge <envelope.html> --judge <arm> [--humans ballots.txt]  let a model vote, checked against people
  sugarpill verify <envelope.html>                                      check an envelope's trial and code

Run \`sugarpill <command> --help\` for details.

Options
  -h, --help       show this help
  -v, --version    print the version
`;

/**
 * CLI entry. Returns the exit code: 0 ok, 1 error, 2 usage; judge gates add 3 (--require) and
 * 4 (agreement); verify returns 3 when the envelope does not verify.
 */
export async function main(argv: string[], ioOverrides: Partial<CliIO> = {}): Promise<number> {
  const io: CliIO = { ...processIO(), ...ioOverrides };
  const [command, ...rest] = argv;
  try {
    switch (command) {
      case undefined:
      case '-h':
      case '--help':
      case 'help':
        io.stdout(HELP);
        return 0;
      case '-v':
      case '--version':
      case 'version':
        io.stdout(`${pkg.version}\n`);
        return 0;
      case 'seal':
        return await sealCommand(rest, io);
      case 'tally':
        return await tallyCommand(rest, io);
      case 'judge':
        return await judgeCommand(rest, io);
      case 'verify':
        return await verifyCommand(rest, io);
      default:
        throw new UsageError(`Unknown command "${command}". Commands: seal, tally, judge, verify (see sugarpill --help)`);
    }
  } catch (err) {
    if (err instanceof UsageError) {
      io.stderr(`sugarpill: ${err.message}\n`);
      return 2;
    }
    io.stderr(`sugarpill: ${(err as Error).message ?? String(err)}\n`);
    return 1;
  }
}

export { JUDGE_HELP, SEAL_HELP, TALLY_HELP, VERIFY_HELP };
