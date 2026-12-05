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

`seal` first says how it read the questions file. Before writing the envelope, it compares the two arms' answers and prints a warning, because 7 of Acme Assistant's 10 answers use lists or bold text and none of the plain model's do:

```
Read 10 questions from examples/questions.txt (one per line).
Asking 10 questions to Acme Assistant and Small plain model…
  ✓ Acme Assistant (file:answers-treatment.txt): 10 answers
  ✓ Small plain model (file:answers-placebo.txt): 10 answers

⚠️  Blinding risks: voters may be able to tell which answer is which.
  Formatting: 70% of Acme Assistant answers vs 0% of Small plain model answers use lists, bold, headings, tables or code
  Hint: make both sides look alike before sending: give an openai placebo the same style with --placebo-system "…", or trim the formatting from the answers.
```

The warning never stops the seal. In a real trial, fix the difference first. In this example it stays in: the tally lists it under "Style tells", and the voters' guesses show whether it actually gave the answers away.

This writes `acme-trial.html`. The summary after sealing also says how lopsided the votes must be for a verdict: with 10 questions and 8 voters, one side needs at least 70% of the decisive votes.

Open the file in a browser, or send it to a few people and ask them to pick the answer they would actually use. Each voter votes on every question, guesses which answer was Acme Assistant's on 5 of them, locks in, and ends with a short ballot such as:

```
💊💊💊⬜💊🍬⬜💊🍬⬛
SP2.f113ad.minj.baatabtaan.a--bb---uu.0v
```

Your codes will differ: `f113ad` is the start of this trial's fingerprint, and every seal gets a new one.

Collect those lines (a pasted chat log is fine) and count them:

```sh
npx sugarpill tally acme-trial.html ballots.txt
```

You can also paste the lines into the envelope itself: open `acme-trial.html` and use its "Count votes" screen. A code that a chat app split over two lines or changed slightly is still read when its checksum confirms it; one that can't be read is listed, so you can ask that voter to send it again.

The report shows the verdict, each system's usable-answer share and cost per usable answer, the blinding check, and the style tells. [The main README](../README.md#reading-the-result) shows an example report for this trial with 8 voters: "Can't tell yet", with the blinding check still unclear. Eight voters on ten questions only show large preferences.

To check that a file you received is an unchanged sugarpill envelope, run `npx sugarpill verify acme-trial.html`.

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

Without `--out`, the envelope is written as `sugarpill-<title>.html` in the current directory. The keyword bot's answers are much shorter than the plain model's, so this seal prints a `Length` blinding risk:

```
  Length: Small plain model answers are 2.5× longer (median 207 vs 84 chars)
```

Command arms are asked again on every run, because the program behind a command can change. Their answers are still saved in `.sugarpill/cache`, and `--cache` reuses them. `openai:` arms reuse saved answers by default, and `--no-cache` turns that off.
