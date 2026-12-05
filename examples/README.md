# Examples

A small, made-up trial you can seal and vote on without any API keys.

| File | What it is |
|---|---|
| `questions.txt` | 10 everyday workplace questions, one per line |
| `answers-treatment.txt` | Answers from "Acme Assistant", a fictional company AI with access to an equally fictional handbook |
| `answers-placebo.txt` | Answers from a plain model that knows nothing about Acme |
| `fake-agent.mjs` | A tiny command-line "agent" that reads a question on stdin and prints an answer |

Answer files are aligned with `questions.txt` and separated by lines containing only `---`.
[`ko/`](ko/) has the same trial in Korean (amounts in KRW). The [demo site](https://jbaehova.github.io/sugarpill/) seals both and lets you vote and count in the browser.
Acme Assistant is better on some questions, worse on others, and about the same on a few, so the result is not a foregone conclusion.
Its answers also use lists and bold text and the plain model's don't, which lets you see the blinding check at work.

## Seal the example trial

From a clone of the repository (after `npm install && npm run build`), replace `npx sugarpill` with `node dist/cli.js`.

```sh
npx sugarpill seal \
  --questions examples/questions.txt \
  --treatment file:examples/answers-treatment.txt \
  --treatment-label "Acme Assistant" \
  --treatment-cost 0.12 \
  --placebo file:examples/answers-placebo.txt \
  --placebo-label "Small plain model" \
  --placebo-cost 0.0008 \
  --title "Acme Assistant vs a sugar pill" \
  --predict 8 \
  --out acme-trial.html
```

Before writing the file, `seal` compares the two arms' answers and prints a warning, because 7 of Acme Assistant's 10 answers use lists or bold text and none of the plain model's do:

```
⚠️  Blinding risks: voters may be able to tell which answer is which.
  Formatting: 70% of Acme Assistant answers vs 0% of Small plain model answers use lists, bold, headings, tables or code
  Hint: make both sides look alike before sending: give an openai placebo the same style with --placebo-system "…", or trim the formatting from the answers.
```

The warning never stops the seal. In a real trial, fix the difference first. In this example it stays in: the tally lists it under "Style tells", and the voters' guesses show whether it actually gave the answers away.

This writes `acme-trial.html`. Open it in a browser, or send it to a few people and ask them to pick the answer they would actually use. Each voter votes on every question, guesses which answer was Acme Assistant's on 3 of them, locks in, and ends with a short ballot such as:

```
💊💊💊⬜💊🍬💊🍬⬛⬛
SP2.681b81.minj.bbbtbaaann.--ab-----u.wo
```

Your codes will differ: `681b81` is the start of this trial's fingerprint, and every seal gets a new one.

Collect those lines (a pasted chat log is fine) and count them:

```sh
npx sugarpill tally acme-trial.html ballots.txt
```

You can also paste the lines into the envelope itself: open `acme-trial.html` and use its "Count votes" screen.

The report shows the verdict, each system's usable-answer share and cost per usable answer, whether the blind held, and the style tells. [The main README](../README.md#reading-the-result) shows an example report for this trial with 8 voters.

## Try a command arm

`fake-agent.mjs` shows the contract for testing any program: the question arrives on stdin (and in `$SUGARPILL_QUESTION`), and whatever the program prints to stdout is the answer.

```sh
npx sugarpill seal \
  --questions examples/questions.txt \
  --treatment "cmd:node examples/fake-agent.mjs" \
  --treatment-label "Acme keyword bot" \
  --placebo file:examples/answers-placebo.txt \
  --placebo-label "Small plain model"
```

Without `--out`, the envelope is written as `sugarpill-<title>.html` in the current directory. The keyword bot's answers are much shorter than the plain model's, so this seal prints a `Length` blinding risk.
