# 🍬 sugarpill

**Does your AI beat a sugar pill?**

sugarpill runs a blind test between the AI you deployed and a cheap plain model, using your own real questions. The people who do the work pick the answer they would actually use without knowing which system wrote it. Then the labels come off.

[한국어](README.ko.md)

## Why

A new drug has to beat a placebo before anyone believes it works. AI rollouts rarely get a control group. They get a demo, a satisfaction survey, or an estimate of hours saved. None of these show whether the expensive system does better than the cheapest alternative: asking a small general-purpose model the same question with no setup at all.

sugarpill runs that comparison.

## How it works

1. **Two answers per question.** For each real question, you collect one answer from your AI (the *treatment*) and one from a cheap plain model (the *sugar pill*).
2. **Blind vote.** Voters see the two answers side by side, unlabeled and in random order. For each question they pick the one they would use, "about the same", or "neither usable".
3. **Reveal.** You get a verdict, an effect size with a 95% range, the cost difference, and how your own prediction held up.

## The envelope

A trial travels as a single HTML file, the *envelope*.

- It holds the questions, the shuffled answers, the voting screen, and the statistics.
- It needs no server, install, or account, and it opens offline in any modern browser.
- The answer key is sealed inside it (encrypted). The file has a fingerprint that changes if anyone edits the trial.
- Each voter finishes with a two-line ballot to paste back into chat:

  ```
  💊🍬🍬💊⬜🍬⬛💊🍬💊
  SP1.3f9a2c.k7xq.abbatbnaba.8i
  ```

  Each emoji is one question: 💊 means the voter picked your AI, 🍬 the sugar pill, ⬜ about the same, ⬛ neither usable. Only the `SP1.` code is counted.
- You can paste all the ballots, or the whole chat log, into the envelope to count them.
- Anyone who receives an envelope can use it to make a trial of their own.

## Quickstart: no code

1. **Get a blank envelope.** Build one with `npm run build:envelope` (output: `dist/envelope.html`), or open any envelope you received and choose "Make your own".
2. **Collect answers.** Ask your AI 10 to 30 real questions. Ask a cheap plain model the same questions. Paste each question with both answers.
3. **Optionally add more.** Enter the cost per answer for each system and your prediction of how many questions your AI will win.
4. **Seal.** A new file downloads. Send it to people who know the work. You have already seen the answers, so don't vote on your own trial.
5. **Count.** Paste the ballots people send back into the envelope's count screen.

## Quickstart: developers

```sh
npx sugarpill seal \
  --questions questions.txt \
  --treatment "cmd:python my_agent.py" \
  --placebo openai:<cheap-model> \
  --predict 7
```

This asks every question to both arms, shuffles and seals the answers, and writes `sugarpill-<title>.html`. Answers are cached in `.sugarpill/cache`, so re-running is cheap.

An arm is any source of answers:

| Arm | How it gets an answer |
|---|---|
| `cmd:<shell command>` | Sends the question on stdin and in `$SUGARPILL_QUESTION`, and reads the answer from stdout. A spec with no known prefix is treated as a command. |
| `http(s)://…` | POSTs `{"question": "…"}` and reads a text body or a JSON field (`--<arm>-field data.answer`). |
| `openai:<model>` | Calls any OpenAI-compatible chat completions API (`--<arm>-base-url`, `--<arm>-api-key-env`, `--<arm>-system`). |
| `file:<path>` | Reads precomputed answers aligned with the questions. |

`<arm>` is `treatment` or `placebo`. Some more examples:

```sh
# Your product's HTTP endpoint vs a local model served by Ollama (no API key needed)
npx sugarpill seal --questions q.txt \
  --treatment https://assistant.internal.example/api/ask --treatment-field data.answer \
  --placebo openai:<local-model> --placebo-base-url http://localhost:11434/v1

# Results stay sealed until you share the reveal code
npx sugarpill seal --questions q.txt --treatment file:ours.txt --placebo file:plain.txt --reveal creator
```

Count the ballots from any text that contains them:

```sh
npx sugarpill tally sugarpill-my-trial.html ballots.txt
pbpaste | npx sugarpill tally sugarpill-my-trial.html          # macOS clipboard
npx sugarpill tally trial.html chat-export.txt --code ABCD-EFGH-JKLM --json
```

Run `npx sugarpill seal --help` for every option. From a clone of this repository, run `npm install && npm run build` and use `node dist/cli.js` in place of `npx sugarpill`.

[`examples/`](examples/) has a complete made-up trial you can seal without any API keys.

## Reading the result

Example (abridged `sugarpill tally` output):

```
🤷 Can't tell them apart.
   Voters did not reliably prefer Acme Assistant over the sugar pill (Small plain model).

  Effect      +6.0 pts   Acme Assistant picked in 56% of decisive votes
  95% CI      41% – 71%   (resampling questions; 50% = no difference)
  Votes       120 from 12 ballots · 100 decisive · 14 about the same · 6 neither usable
  Cost        Acme Assistant costs 150× the sugar pill (Small plain model)
  Prediction  predicted Acme Assistant wins 8 of 10 · actual 5
```

| Verdict | Meaning |
|---|---|
| **… beats the sugar pill** | Voters preferred your AI, and the whole 95% range is above 50%. |
| **The sugar pill wins** | Voters preferred the cheap model, and the whole range is below 50%. |
| **Can't tell them apart** | There are enough votes, but the range includes 50%. |
| **Not enough votes yet** | Fewer than 10 decisive votes. |

*Effect* is the share of decisive votes (picks of one side over the other) that went to your AI, minus 50%. "About the same" and "neither usable" don't count toward it, but they are reported. When several people judge the same questions, the range is widened to account for it. [docs/method.md](docs/method.md) explains the statistics.

"Can't tell them apart" is a finding, not a failure. On these questions, the people who do the work did not reliably prefer the expensive system.

## Limitations

- **Preference is not correctness.** A fluent wrong answer can win a vote. That is why voters should know the domain and why "neither usable" is an option.
- **Grounded systems need a fair placebo.** An assistant built on company documents will beat a model that has never seen them on questions about those documents. That result is real but rarely interesting. To test the pipeline itself, give the cheap model the same documents. sugarpill does not build that placebo for you yet.
- **Immediate reveal is obfuscation, not secrecy.** In the default mode the answer key ships inside the file, so a determined voter can find it. Use `--reveal creator` when that matters.
- **There is no voter authentication.** Duplicate ballots are dropped, but someone could fabricate ballots. sugarpill is meant for teams that trust each other.
- **Style can give the answers away.** Both answers are rendered the same way, but if one system always writes three times as much, voters may guess which is which.
- **The result is about these questions.** Ten questions tell you about those ten. Use real questions, and pick them before you see any answers.

## Privacy

- The envelope makes no network requests. A vote stays on the voter's machine until they paste their ballot somewhere.
- A ballot holds only the choices, a random voter id, and part of the trial's fingerprint. It contains no names and no question text.
- The CLI contacts only the arms you configure. API keys are read from environment variables and are never written to the envelope.
- The envelope contains the full questions and answers. Share it only with people allowed to see them.

## Roadmap

- **Model judges**, so a trial can run in CI and fail a build when your AI stops beating the sugar pill.
- **Sampling from usage logs**, so the questions are drawn at random and nobody can cherry-pick the test.
- **A pretend-to-know check**: questions about policies that don't exist, scored by whether the AI admits it doesn't know.
- **A browser overlay** that runs blind comparisons inside the AI tool people already use.

## Docs

- [docs/method.md](docs/method.md): what is counted, the statistics, and how to run a fair trial
- [docs/format.md](docs/format.md): the trial format, sealing, fingerprints, and the ballot code
- [examples/](examples/): a sample trial and a keyless command arm

## Development

Building needs Node 22 or newer; the published CLI runs on Node 20+.

```sh
npm install
npm run build        # dist/envelope.html and dist/cli.js
npm test
npm run dev          # envelope dev server; open it with ?demo for a sample trial
```

The core works in Node 20+ and in browsers, and it is exported as a library:

```ts
import { sealTrial, unsealMapping, parseBallots, tally } from 'sugarpill';
```

## License

MIT
