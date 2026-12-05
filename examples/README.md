# Examples

A small, made-up trial you can seal and vote on without any API keys.

| File | What it is |
|---|---|
| `questions.txt` | 10 everyday workplace questions, one per line |
| `answers-treatment.txt` | Answers from "Acme Assistant", a fictional company AI with access to an equally fictional handbook |
| `answers-placebo.txt` | Answers from a plain model that knows nothing about Acme |
| `fake-agent.mjs` | A tiny command-line "agent" that reads a question on stdin and prints an answer |

Answer files are aligned with `questions.txt` and separated by lines containing only `---`.
Acme Assistant is better on some questions, worse on others, and about the same on a few, so the result is not a foregone conclusion.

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

This writes `acme-trial.html`. Open it in a browser, or send it to a few people and ask them to pick the answer they would actually use. Each voter ends with a short ballot line such as:

```
💊🍬🍬💊⬜🍬⬛💊🍬💊
SP1.3f9a2c.k7xq.abbatbnaba.8i
```

Collect those lines (a pasted chat log is fine) and count them:

```sh
npx sugarpill tally acme-trial.html ballots.txt
```

You can also paste the lines into the envelope itself: open `acme-trial.html` and use its tally screen.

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

Without `--out`, the envelope is written as `sugarpill-<title>.html` in the current directory.
