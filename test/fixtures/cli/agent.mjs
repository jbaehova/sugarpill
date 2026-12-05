// Fake command arm for tests. Reads the question on stdin and prints an answer.
// argv[2] = answer prefix. Env knobs:
//   FAIL_ON=<text>     exit 1 when the question contains <text>
//   EMPTY_ON=<text>    print nothing when the question contains <text>
//   FLAKY_DIR=<dir>    fail the first call for each question, succeed afterwards
//   COUNT_FILE=<file>  append one "x" per call (to count real calls)
//   SLEEP_MS=<n>       wait before answering
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', async () => {
  const q = input;
  if (process.env.SUGARPILL_QUESTION !== q) {
    console.error('SUGARPILL_QUESTION does not match stdin');
    process.exit(3);
  }
  if (process.env.COUNT_FILE) appendFileSync(process.env.COUNT_FILE, 'x');
  if (process.env.SLEEP_MS) await new Promise((r) => setTimeout(r, Number(process.env.SLEEP_MS)));
  if (process.env.FAIL_ON && q.includes(process.env.FAIL_ON)) {
    console.error('boom: refused');
    process.exit(1);
  }
  if (process.env.FLAKY_DIR) {
    mkdirSync(process.env.FLAKY_DIR, { recursive: true });
    const marker = join(process.env.FLAKY_DIR, createHash('sha1').update(q).digest('hex'));
    if (!existsSync(marker)) {
      writeFileSync(marker, '1');
      console.error('flaky failure');
      process.exit(1);
    }
  }
  if (process.env.EMPTY_ON && q.includes(process.env.EMPTY_ON)) process.exit(0);
  process.stdout.write(`${process.argv[2] ?? 'A'}: answer to ${q}\n`);
});
