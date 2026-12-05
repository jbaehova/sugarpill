#!/usr/bin/env node
// A pretend company assistant for trying sugarpill without any API keys.
//
// sugarpill's command arms pass the question on stdin (and in $SUGARPILL_QUESTION)
// and read the answer from stdout. Any program that does the same can be tested:
//
//   npx sugarpill seal --questions examples/questions.txt \
//     --treatment "cmd:node examples/fake-agent.mjs" \
//     --placebo file:examples/answers-placebo.txt
//
// This one answers from a tiny made-up "Acme handbook" by keyword lookup.

const HANDBOOK = [
  { keys: ['parental', 'maternity', 'paternity'], answer: 'Acme offers 16 weeks of fully paid parental leave after 3 months of employment (Handbook 4.2).' },
  { keys: ['vacation', 'carry over', 'holiday'], answer: 'Up to 5 unused vacation days carry over and must be used by March 31 (Handbook 5.1).' },
  { keys: ['expense report', 'deadline'], answer: 'Submit expense reports within 30 days of the end of the trip in the Acme Expenses portal.' },
  { keys: ['laptop'], answer: 'Open a ticket in the IT Service Desk under Hardware > Laptop. Laptops are refreshed every 36 months.' },
  { keys: ['meal', 'per diem', 'per-diem', 'allowance'], answer: 'The daily meal allowance is $60.' },
  { keys: ['another country', 'abroad', 'remote'], answer: 'Your manager and People Ops must approve it. Request it in the HR portal 30 days ahead.' },
  { keys: ['chair', 'home office'], answer: 'Yes: the Home Office Stipend covers up to $300 every 3 years.' },
  { keys: ['phishing', 'suspicious', 'confirm my login'], answer: 'Do not click. Use the Report phishing button or forward it to security@acme.example.' },
];

function answer(question) {
  const q = question.toLowerCase();
  const hit = HANDBOOK.find((entry) => entry.keys.some((key) => q.includes(key)));
  return hit ? hit.answer : "I couldn't find that in the Acme handbook.";
}

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (input += chunk));
process.stdin.on('end', () => {
  const question = (input || process.env.SUGARPILL_QUESTION || '').trim();
  process.stdout.write(answer(question) + '\n');
});
