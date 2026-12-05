// Fake model judge for tests. Reads the judge prompt on stdin and replies like a chat model:
// a line of reasoning, then the verdict on the last line.
// argv[2] = mode:
//   fair     use the answer that contains GOOD; BOTH when both do, NEITHER when neither does
//   biased   always "1" (pure position bias)
//   longer   always the longer answer (length bias, position-consistent)
//   garbage  never gives a verdict
// Env knobs:
//   COUNT_FILE=<file>  append one "x" per call (to count real calls)
import { appendFileSync } from 'node:fs';

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', () => {
  if (process.env.SUGARPILL_QUESTION !== input) {
    console.error('SUGARPILL_QUESTION does not match stdin');
    process.exit(3);
  }
  if (process.env.COUNT_FILE) appendFileSync(process.env.COUNT_FILE, 'x');
  const mode = process.argv[2] ?? 'fair';
  // Tags carry a per-prompt token: <answer_1_k3x9q2> … </answer_1_k3x9q2>.
  const section = (tag) => input.match(new RegExp(`<(${tag}_[a-z0-9]+)>\\n([\\s\\S]*?)\\n</\\1>`))?.[2] ?? '';
  if (mode === 'garbage') {
    process.stdout.write('Hard to say: each has its merits.\n');
    return;
  }
  let verdict;
  if (mode === 'biased') verdict = '1';
  else if (mode === 'longer') verdict = section('answer_1').length >= section('answer_2').length ? '1' : '2';
  else {
    const one = section('answer_1').includes('GOOD');
    const two = section('answer_2').includes('GOOD');
    verdict = one && two ? 'BOTH' : one ? '1' : two ? '2' : 'NEITHER';
  }
  process.stdout.write(`Comparing answer 1 with answer 2 for substance.\n${verdict}\n`);
});
