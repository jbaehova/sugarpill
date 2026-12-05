<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.png">
    <img src="assets/readme/hero.png" width="520" alt="Two capsules that look the same, printed in halftone dots. Under one: $0.12 per answer. Under the other: $0.0008 per answer.">
  </picture>
</p>

<h1 align="center">sugarpill</h1>

<p align="center">
  <em>Every new drug has to beat a placebo. Your AI never had to.</em>
</p>

sugarpill is a placebo-controlled trial for the AI your company deployed. For each real question from work you collect two answers: one from that AI, one from a cheap plain model. The cheap one is the sugar pill. The people who do the work pick the answer they would use, without knowing which is which. It all happens in one HTML file you send around in chat.

**[Open a blank envelope](https://jbaehova.github.io/sugarpill/sugarpill-envelope.html#create)** to try it on your own questions. It runs in your browser and nothing is uploaded.

## Why

A new drug has to beat a placebo before anyone believes it works. AI rollouts rarely get a control group. They get a demo, a satisfaction survey, or an estimate of hours saved. None of these show whether the expensive system does better than the cheapest alternative: asking a small general-purpose model the same question with no setup at all.

sugarpill runs that comparison.

## How it works

1. **Two answers per question.** For each real question, you collect one answer from your AI (the *treatment*) and one from a cheap plain model (the *sugar pill*).
2. **Blind vote.** Voters see the two answers side by side, unlabeled and in random order. For each question they pick the one they would use, "both fine", or "neither usable".
3. **Guess.** Then, on 3 of the questions, voters guess which answer came from your AI. This checks that the test was really blind.
4. **Lock and reveal.** Voters lock in their ballot before they see which answer was which, so nobody can change a vote after the reveal.
5. **Count.** You get a verdict with a 95% range, the share of usable answers and the cost per usable answer for each system, whether the blind held, and how your own prediction held up.

<p align="center"><img src="assets/readme/facts.png" width="620" alt="Trial Facts. Uses: finds out whether the AI you deployed beats a cheap plain model on your own real questions. Directions: collect 10 to 30 real questions and two answers to each, seal them into one HTML file, send it to the people who do the work, and count what comes back. Active ingredients: blind side-by-side vote, a check that the blind held, a 95% range that stays valid however often you count, cost per usable answer. Inactive ingredients: no server, no account, no install, nothing uploaded. Warnings: preference is not correctness; ten questions tell you about those ten. Side effects: may include budget reviews."></p>

## The envelope

A trial travels as a single HTML file, the *envelope*.

- It holds the questions, the shuffled answers, the voting screens, and the statistics. The interface is built with [Cloudscape](https://cloudscape.design), and everything it needs, fonts included, is inside the file.
- It needs no server, install, or account, and it opens offline in any modern browser.
- The answer key is sealed inside it (encrypted). The file has a fingerprint that changes if anyone edits the trial.
- Each voter finishes with a two-line ballot to paste back into chat:

  ```
  💊💊💊⬜💊🍬💊🍬⬛⬛
  SP2.681b81.minj.bbbtbaaann.--ab-----u.wo
  ```

  Each emoji is one question: 💊 means the voter picked your AI, 🍬 the sugar pill, ⬜ both fine, ⬛ neither usable. Only the `SP2.` code is counted, and it also carries the voter's guesses. Codes from older envelopes start with `SP1.` and still count.
- You can paste all the ballots, or the whole chat log, into the envelope's count screen.
- Anyone who receives an envelope can use it to make a trial of their own.

## Quickstart: no code

1. **Get a blank envelope.** Build one with `npm run build:envelope` (output: `dist/envelope.html`), or open any envelope you received and choose "Make your own".
2. **Collect answers.** Ask your AI 10 to 30 real questions. Ask a cheap plain model the same questions. Paste each question with both answers.
3. **Optionally add more.** Enter the cost per answer for each system and your prediction of how many questions your AI will win.
4. **Seal.** If the two systems' answers look different (one much longer, or the only one using lists or citing sources), the envelope warns you before sealing. A new file downloads. Send it to people who know the work. You have already seen the answers, so don't vote on your own trial.
5. **Count.** Paste the ballots people send back into the envelope's "Count votes" screen.

## Quickstart: developers

```sh
npx sugarpill seal \
  --questions questions.txt \
  --treatment "cmd:python my_agent.py" \
  --placebo openai:<cheap-model> \
  --predict 7
```

This asks every question to both arms, shuffles and seals the answers, and writes `sugarpill-<title>.html`. Answers are cached in `.sugarpill/cache`, so re-running is cheap.

Before writing the envelope, `seal` compares the style of the two arms' answers. If voters could tell them apart by length, formatting, citations, links, or the system talking about itself, it prints a "Blinding risks" block. The seal still goes ahead. Give the placebo a matching style with `--placebo-system`, or trim the answers, and seal again.

<details>
<summary>Arms: where the answers come from, with more examples</summary>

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

</details>

Count the ballots from any text that contains them:

```sh
npx sugarpill tally sugarpill-my-trial.html ballots.txt
pbpaste | npx sugarpill tally sugarpill-my-trial.html          # macOS clipboard
npx sugarpill tally trial.html chat-export.txt --code ABCD-EFGH-JKLM --json
```

Run `npx sugarpill seal --help` for every option. From a clone of this repository, run `npm install && npm run build` and use `node dist/cli.js` in place of `npx sugarpill`.

[`examples/`](examples/) has a complete made-up trial you can seal without any API keys.

## Model judge for CI

People are the reference, but you can't ask them to vote again after every prompt change. `sugarpill judge` lets a model vote in their place, once people have shown that it agrees with them: humans calibrate the judge once, then CI uses it.

```sh
# Once: run the judge on a trial people voted on, and compare it with their ballots
npx sugarpill judge trial.html --judge openai:<judge-model> --humans ballots.txt --min-agreement 0.8

# In CI: seal a fresh trial and fail the build unless the judge finds your AI beats the sugar pill
npx sugarpill seal --questions q.txt --treatment "cmd:python my_agent.py" --placebo openai:<cheap-model> --out ci-trial.html
npx sugarpill judge ci-trial.html --judge openai:<judge-model> --require treatment
```

<details>
<summary>How the judge works, its gates and exit codes</summary>

- **Both orders.** The judge reads each question twice, with the answers swapped, and never sees which system wrote which. A pick counts only when it survives the swap. This removes the judge's habit of favouring one position. The report shows how many picks were consistent.
- **Counted like a voter.** Each run of the judge becomes one ballot (`--runs <n>` for more), counted with the same rules as people's ballots. `--out` saves the judge's ballot lines.
- **Agreement with people.** With `--humans`, the report adds how often the judge matches the people's majority on each question, and Cohen's kappa. The judge is trusted when it matches on at least 80% of at least 10 questions and its kappa is at least 0.6.
- **Gates.** `--require treatment` fails unless the judge finds that your AI beats the sugar pill. `--require not-placebo` fails only if the judge finds that the sugar pill wins. `--min-agreement <0..1>` fails when agreement with people is below that share.

| Exit code | Meaning |
|---|---|
| 0 | done; every gate passed |
| 1 | error, such as an unreadable file, a wrong reveal code, or no usable reply from the judge |
| 2 | usage error |
| 3 | `--require` failed |
| 4 | the judge is not trustworthy: agreement is below `--min-agreement`, or `--require` is used with `--humans` and the judge is not at the trust level. 4 wins when 3 also applies. |

One judge run gives at most one vote per question, and the 95% range has to hold up however often you check. With 20 questions and a decisive pick on each, the judge needs 17 of them for your AI to pass `--require treatment`. Use 30 or more questions for that gate, or use `--require not-placebo` as a regression guard. Run `npx sugarpill judge --help` for every option. [docs/method.md](docs/method.md#model-judge) has the prompt and the agreement rules.

</details>

## Reading the result

<p align="center">
  <a href="https://jbaehova.github.io/sugarpill/"><img src="assets/readme/result.png" width="760" alt="An example verdict: Can't tell them apart. The company AI costs 150× more per answer, and the people who do the work did not reliably prefer it. The blinding check held."></a>
</p>

<details>
<summary>Example report</summary>

Example `sugarpill tally` output for the made-up trial in [`examples/`](examples/), with 8 voters (abridged):

```
🤷 Can't tell them apart.
   Voters did not reliably prefer Acme Assistant over the sugar pill (Small plain model).

  Effect      +12.1 pts   Acme Assistant picked in 62% of decisive votes
  95% CI      41% – 84%   (resampling questions and voters; 50% = no difference)
  Votes       80 from 8 ballots · 58 decisive · 14 both fine · 8 neither usable
  p-value     1.00   (anytime-valid, e = 0.9; treats every vote as independent)
  Cost        Acme Assistant costs 150× the sugar pill (Small plain model)   (USD 0.12 vs USD 0.0008 per answer)
  Prediction  predicted Acme Assistant wins 8 of 10 · actual 6

  Usable answers (share of each system's answers voters could use)
    Acme Assistant     63% – 90%
    Small plain model  45% – 90%

  Cost per usable answer
    Acme Assistant     USD 0.133 – 0.192
    Small plain model  USD 0.000889 – 0.00178

  Blinding  ✅ held
    Voters guessed which answer was Acme Assistant's right 11 of 20 times (55%, 95% range 32% – 77%) · 4 unsure · blinding index +0.08
    Voters could not reliably tell which answer was which: the blind held.
```

The full report also lists the style tells, a row per question, and notes.

</details>

### The verdict

| Verdict | Meaning |
|---|---|
| **… beats the sugar pill** | Voters preferred your AI, and the whole 95% range is above 50%. |
| **The sugar pill wins** | Voters preferred the cheap model, and the whole range is below 50%. |
| **Can't tell them apart** | There are enough votes, but the range includes 50%. |
| **Not enough votes yet** | Fewer than 10 decisive votes. |

*Effect* is the share of decisive votes (picks of one side over the other) that went to your AI, minus 50%. "Both fine" and "neither usable" don't count toward it.

The 95% range stays valid however often you count. The envelope's count screen invites you to count again every time a ballot arrives, and an ordinary interval checked that often raises far more false alarms than 5%. When several people judge the same questions, sugarpill also resamples questions and voters, and shows whichever range is wider. [docs/method.md](docs/method.md) explains the statistics.

"Can't tell them apart" is a finding, not a failure. On these questions, the people who do the work did not reliably prefer the expensive system.

### Cost per usable answer

Every vote also says which answers were usable. Picking an answer means it is usable, "both fine" means both are, and "neither usable" means neither is. The loser of a pick might have been usable too, so each system's usable share is a range.

Dividing the cost per answer by that share gives the cost of one usable answer. In the example, a usable answer from Acme Assistant costs USD 0.13–0.19. One from the sugar pill costs less than USD 0.002. Put that next to the verdict when you decide whether the expensive system is worth it.

### Is the blind real?

A blind test only means something if voters can't tell which answer is which. sugarpill checks this two ways.

- **Guesses.** After voting, each voter guesses which answer came from your AI on 3 random questions. If the guesses are right clearly more often than chance, the blind is **broken**: the verdict may reflect what people expect from the company AI, not the answers. Otherwise it **held**. With fewer than 10 guesses, it is **too few** to say.
- **Style tells.** sugarpill compares the two systems' answers for length, formatting, citations, links, and the system talking about itself. It flags big differences in `seal`, on the envelope's create screen, and in the result.

## Limitations

- **Preference is not correctness.** A fluent wrong answer can win a vote. That is why voters should know the domain and why "neither usable" is an option.
- **Grounded systems need a fair placebo.** An assistant built on company documents will beat a model that has never seen them on questions about those documents. That result is real but rarely interesting. To test the pipeline itself, give the cheap model the same documents. sugarpill does not build that placebo for you yet.
- **Valid at any time means wider.** Because the 95% range holds however often you count, it is wider than a fixed-sample interval. A modest preference needs a few hundred decisive votes to show. A large one shows within a few dozen.
- **The blinding check relies on what voters say.** Guesses are self-reported, and only 3 per voter. "Held" means there is no evidence that voters could tell, not proof that they couldn't.
- **Style tells are heuristics.** The check uses simple patterns, for English. It misses tells it doesn't know, such as tone, and it can flag harmless differences.
- **Immediate reveal is obfuscation, not secrecy.** In the default mode the answer key ships inside the file, so a determined voter can find it. Use `--reveal creator` when that matters.
- **There is no voter authentication.** Duplicate ballots are dropped, but someone could fabricate ballots. sugarpill is meant for teams that trust each other.
- **A judge is only as good as its calibration.** Agreement is measured on one set of questions with one group of people. Calibrate again when the questions or the systems change a lot.
- **The result is about these questions.** Ten questions tell you about those ten. Use real questions, and pick them before you see any answers.

## Privacy

- The envelope makes no network requests. A vote stays on the voter's machine until they paste their ballot somewhere.
- A ballot holds only the choices, the guesses, a random voter id, and part of the trial's fingerprint. It contains no names and no question text.
- The CLI contacts only the arms and the judge you configure. API keys are read from environment variables and are never written to the envelope.
- The envelope contains the full questions and answers. Share it only with people allowed to see them.

## Roadmap

- **Sampling from usage logs**, so the questions are drawn at random and nobody can cherry-pick the test.
- **A pretend-to-know check**: questions about policies that don't exist, scored by whether the AI admits it doesn't know.
- **A browser overlay** that runs blind comparisons inside the AI tool people already use.

## Docs

- [docs/method.md](docs/method.md): what is counted, the statistics, the blinding check, the model judge, and how to run a fair trial
- [docs/format.md](docs/format.md): the trial format, sealing, fingerprints, and the ballot code
- [spec/README.md](spec/README.md): test vectors for other implementations
- [examples/](examples/): a sample trial and a keyless command arm
- [Website](https://jbaehova.github.io/sugarpill/): the landing page and a blank envelope, built from this repository by `npm run site` and deployed to GitHub Pages on every push to main

## Development

Building needs Node 22 or newer; the published CLI runs on Node 20+.

```sh
npm install
npm run build        # dist/envelope.html, dist/cli.js and the library
npm test
npm run e2e          # builds, then runs the Playwright browser tests
npm run readme:shots  # redraws the picture at the top of this README
npm run dev          # envelope dev server; open it with ?demo for a sample trial
```

The core works in Node 20+ and in browsers, and it is exported as a library:

```ts
import { sealTrial, unsealMapping, parseBallots, tally } from 'sugarpill';
```

## License

MIT
