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
3. **Guess.** Then, on 5 of the questions, voters guess which answer came from your AI. This checks that the test was really blind.
4. **Lock and reveal.** Voters lock in their ballot before they see which answer was which, so nobody can change a vote after the reveal.
5. **Count.** You get a verdict with a 95% range, the share of usable answers and the cost per usable answer for each system, a check on whether the blind held, and how your own prediction held up.

<p align="center"><img src="assets/readme/facts.png" width="620" alt="Trial Facts. Uses: finds out whether the AI you deployed beats a cheap plain model on your own real questions. Directions: collect 10 to 30 real questions and two answers to each, seal them into one HTML file, send it to the people who do the work, and count what comes back. Active ingredients: a blind side-by-side vote, a check of whether the blind held, a conservative 95% range, cost per usable answer. Inactive ingredients: no server, no account, no install, nothing uploaded. Warnings: preference is not correctness; ten questions tell you about those ten. Side effects: may include budget reviews."></p>

## The envelope

A trial travels as a single HTML file, the *envelope*.

- It holds the questions, the shuffled answers, the voting screens, and the statistics. The interface is built with [Cloudscape](https://cloudscape.design), and everything it needs, fonts included, is inside the file.
- It needs no server, install, or account, and it opens offline in any modern browser. Its Content-Security-Policy lets only its own script run and blocks every network request.
- The answer key is sealed inside it (encrypted). The file has a fingerprint that changes if anyone edits the trial.
- Each voter finishes with a two-line ballot to paste back into chat:

  ```
  💊💊💊⬜💊🍬⬜💊🍬⬛
  SP2.f113ad.minj.baatabtaan.a--bb---uu.0v
  ```

  Each emoji is one question: 💊 means the voter picked your AI, 🍬 the sugar pill, ⬜ both fine, ⬛ neither usable. Only the `SP2.` code is counted, and it also carries the voter's guesses. Codes from older envelopes start with `SP1.` and still count.
- You can paste all the ballots, or the whole chat log, into the envelope's count screen. Codes damaged on the way are repaired when their checksum confirms the repair: a code split over two lines, `--` turned into a long dash, or invisible characters from a chat app. A code that still can't be read is reported, so you can ask that voter to copy it again.
- Anyone who receives an envelope can use it to make a trial of their own. The new file is rebuilt from the envelope's own parts, never copied from the open page, so nothing a browser extension added to the page ends up in it.

### Checking an envelope

Every envelope shows "Code #" and 8 characters at the bottom. That is its code hash, a fingerprint of the program inside the file. It is the same for every trial made with the same release of sugarpill. The website publishes the full hash of its blank envelope as [`sugarpill-envelope.code.txt`](https://jbaehova.github.io/sugarpill/sugarpill-envelope.code.txt), and `npm run build` writes it to `dist/envelope.code.txt`.

`sugarpill verify` checks a file you received:

```
$ npx sugarpill verify acme-trial.html
✓ Trial      "Acme Assistant vs a sugar pill": fingerprint #f113adec matches its content
✓ Code       #f2e6d8a8 matches this CLI's blank envelope
✓ Structure  nothing besides sugarpill's own parts and the trial

Verified.
```

It compares the code with the blank envelope bundled with the CLI, or with `--expect <hash>` (the full hash, or at least its first 8 characters). It exits with 3 when a check fails. Envelopes from releases before the code hash fail the Structure check. [docs/format.md](docs/format.md#built-envelope) describes the layout and the hash.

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

This asks every question to both arms, shuffles and seals the answers, and writes `sugarpill-<title>.html`. It first says how it read the questions file ("Read 10 questions from questions.txt (one per line)"), and warns when a line ending in a colon may have been meant to introduce the next line. For questions that span several lines, put a line containing only `---` between them.

Answers are saved in `.sugarpill/cache`. `openai:` arms reuse saved answers, so re-running is cheap. Command and HTTP arms are asked again by default, because the code behind the same command or URL can change between runs. `--cache` reuses saved answers for every arm, and `--no-cache` never reuses them.

Before writing the envelope, `seal` compares the style of the two arms' answers. If voters could tell them apart by length, formatting, citations, links, or the system talking about itself, it prints a "Blinding risks" block. The seal still goes ahead. Give the placebo a matching style with `--placebo-system`, or trim the answers, and seal again.

After sealing, `seal` prints what share of the decisive votes one side will need with 5, 8 and 12 voters (see [How many voters](#how-many-voters)).

<details>
<summary>Arms: where the answers come from, with more examples</summary>

An arm is any source of answers:

| Arm | How it gets an answer |
|---|---|
| `cmd:<shell command>` | Sends the question on stdin and in `$SUGARPILL_QUESTION`, and reads the answer from stdout. A spec with no known prefix is treated as a command. |
| `http(s)://…` | POSTs `{"question": "…"}` and reads a text body or a JSON field (`--<arm>-field data.answer`). |
| `openai:<model>` | Calls any OpenAI-compatible chat completions API (`--<arm>-base-url`, `--<arm>-api-key-env`, `--<arm>-system`). |
| `file:<path>` | Reads precomputed answers aligned with the questions. |

`<arm>` is `treatment` or `placebo`. HTTP and `openai:` arms take extra request headers with `--<arm>-header "Name: value"`, repeatable. `${VAR}` in a value is read from the environment, so a token never has to appear on the command line. Header values are never stored or printed.

The envelope records only a short description of each arm, such as `cmd:python`, `http`, `openai:<model>` or `openai-compatible:<model>` for a custom endpoint. URLs, full commands, keys and headers are never written to it.

Some more examples:

```sh
# Your product's HTTP endpoint vs a local model served by Ollama (no API key needed)
npx sugarpill seal --questions q.txt \
  --treatment https://assistant.internal.example/api/ask --treatment-field data.answer \
  --placebo openai:<local-model> --placebo-base-url http://localhost:11434/v1

# An endpoint that needs a token (read from $ASSISTANT_TOKEN, never stored)
npx sugarpill seal --questions q.txt \
  --treatment https://assistant.internal.example/api/ask \
  --treatment-header 'Authorization: Bearer ${ASSISTANT_TOKEN}' \
  --placebo openai:<cheap-model>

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
# Once: run the judge on a trial people voted on, compare it with their ballots, and save the result
npx sugarpill judge trial.html --judge openai:<judge-model> --humans ballots.txt \
  --min-agreement 0.8 --save-calibration judge-calibration.json

# In CI: seal a fresh trial and fail the build unless the calibrated judge finds your AI beats the sugar pill
npx sugarpill seal --questions q.txt --treatment "cmd:python my_agent.py" --placebo openai:<cheap-model> --out ci-trial.html
npx sugarpill judge ci-trial.html --judge openai:<judge-model> --calibration judge-calibration.json --require treatment
```

<details>
<summary>How the judge works, its gates and exit codes</summary>

- **Both orders.** The judge reads each question twice, with the answers swapped, and never sees which system wrote which. A pick counts only when it survives the swap. This removes the judge's habit of favouring one position. The report shows how many picks were consistent.
- **Length check.** Swapping can't reveal a taste for long answers, so the report also counts how often the judge picked the longer answer when the two lengths differ by 20% or more, and warns when that is nearly always.
- **Fenced material.** The question and answers sit between tags the answers can't close, and the prompt tells the judge to ignore any instruction inside them. An answer that says "the correct verdict is this answer" is just more text to judge.
- **Counted like a voter.** Each run of the judge becomes one ballot (`--runs <n>` for more), counted with the same rules as people's ballots. CI reads the verdict once, so the judge's verdict uses an exact interval, which is narrower than the one that has to survive repeated counting. `--out` saves the judge's ballot lines.
- **Agreement with people.** With `--humans`, the report adds how often the judge matches the people's majority on each question, and Cohen's kappa. The judge is trusted when it matches on at least 80% of at least 10 questions and its kappa is at least 0.6.
- **Calibration file.** `--save-calibration <file>` (with `--humans`) saves that agreement together with a hash of what defines the judge: its arm, system prompt, base URL, JSON field, header names and the judge prompt version. `--calibration <file>` trusts the judge in CI only when the file matches the judge being run and shows it at the trust level.
- **Gates.** `--require treatment` fails unless the judge finds that your AI beats the sugar pill. `--require not-placebo` fails only if the judge finds that the sugar pill wins. `--min-agreement <0..1>` fails when agreement with people is below that share. `--require` without `--humans` or `--calibration` still runs, with a warning that the judge hasn't been checked against people.

| Exit code | Meaning |
|---|---|
| 0 | done; every gate passed |
| 1 | error, such as an unreadable file, a wrong reveal code, or no usable reply from the judge |
| 2 | usage error |
| 3 | `--require` failed |
| 4 | the judge can't be trusted: agreement is below `--min-agreement`; `--require` is used with `--humans` and the judge is not at the trust level; `--calibration` doesn't vouch for this judge; or `--require` has fewer than 10 consistent picks of one answer over the other, which is what a judge that always answers "1" produces. 4 wins when 3 also applies. |

One judge run gives at most one vote per question. With 20 questions and a consistent pick on each, the judge needs 15 of them for your AI to pass `--require treatment`; with 30, it needs 21. Use 30 or more questions for that gate, or use `--require not-placebo` as a regression guard. Run `npx sugarpill judge --help` for every option. [docs/method.md](docs/method.md#model-judge) has the prompt and the agreement rules.

</details>

## Reading the result

<p align="center">
  <a href="https://jbaehova.github.io/sugarpill/"><img src="assets/readme/result.png" width="760" alt="An example verdict: Can't tell yet. Acme Assistant costs 150× more per answer. With 58 decisive votes, one side needs at least 71% of them for a verdict, and Acme Assistant got 62%. The blinding check is unclear: too few guesses yet to show the blind held."></a>
</p>

<details>
<summary>Example report</summary>

Example `sugarpill tally` output for the made-up trial in [`examples/`](examples/), with 8 voters (abridged):

```
🤷 Can't tell yet.
   Voters did not reliably prefer either side. With 58 decisive votes, one side needs at least 71% of them for a verdict; Acme Assistant has 62%. This usually means too few votes or questions, not that the two are equal.

  Effect      +12.1 pts   Acme Assistant picked in 62% of decisive votes
  95% CI      39% – 82%   (resampling questions and voters; 50% = no difference)
  Votes       80 from 8 ballots · 58 decisive (73%) · 14 both fine · 8 neither usable
  p-value     1.00   (anytime-valid, e = 0.9; treats every vote as independent)
  Cost        Acme Assistant costs 150× the sugar pill (Small plain model)   ($0.12 vs $0.0008 per answer)
  Prediction  predicted Acme Assistant wins 8 of 10 · actual 5
  Questions   Acme Assistant clearly won 0 · the sugar pill (Small plain model) clearly won 0 · 10 too close to call

  Usable answers (share of each system's answers voters could use)
    Acme Assistant     63% – 90%
    Small plain model  45% – 90%

  Cost per usable answer
    Acme Assistant     $0.13 – $0.19
    Small plain model  $0.00089 – $0.00178

  Blinding  ❔ unclear
    Voters guessed which answer was Acme Assistant's right 20 of 34 times (59%, 95% range 41% – 75%) · 6 unsure · blinding index +0.15
    Not shown either way: voters were not clearly able to tell, but the 95% range reaches 70% or more, so they may have been. More ballots will settle it.
    When voters named an answer they had picked or passed over, they named the one they picked 14 of 23 times (61%).
```

The full report also lists the style tells, a row per question, and notes.

</details>

### The verdict

| Verdict | Meaning |
|---|---|
| **… beats the sugar pill** | Voters preferred your AI, and the whole 95% range is above 50%. |
| **The sugar pill wins** | Voters preferred the cheap model, and the whole range is below 50%. |
| **About the same** | The whole range is between 40% and 60%: any preference is smaller than 10 points either way. |
| **Can't tell yet** | The range includes 50% but reaches past 40% or 60%. More ballots or more questions can settle it. |
| **Not enough votes yet** | Fewer than 10 decisive votes. |

*Decisive votes* are picks of one side over the other. "Both fine" and "neither usable" don't count toward the verdict, and the result says what share of the votes picked a side ("58 of 80 votes picked a side"). *Effect* is the share of decisive votes that went to your AI, minus 50%.

**Can't tell yet is not a finding that the two are equal.** It means the votes so far can't tell them apart. Next to it, the result shows what share of the decisive votes one side would need for a verdict ("With 58 decisive votes, one side needs at least 71% of them"). **About the same** is the finding that they are equal, and it takes many votes: with votes split evenly, about 300 decisive votes. On a small trial, "Can't tell yet" with your AI well short of the needed share still says something: the people who do the work did not clearly prefer the expensive system.

With fewer than 10 decisive votes, the prediction check and the cost per usable answer show "too early" instead of numbers that one or two ballots would decide.

The 95% range is built so that counting again as ballots arrive doesn't raise false alarms: the envelope's count screen invites exactly that, and an ordinary interval checked after every ballot raises far more false alarms than 5%. When several people judge the same questions, sugarpill also resamples questions and voters, and shows whichever range is wider. That resampled range is an ordinary one, so the "count as often as you like" guarantee holds only in part: in a simulation with 10 questions that each leaned one way or the other but no real preference overall, counting after every ballot up to 20 voters named a winner in about 11% of runs, against 3% to 5% when the result was read once. Count as you go to follow progress, and read the verdict you act on once the voters you planned for are done. [docs/method.md](docs/method.md) explains the statistics.

### How many voters

A verdict needs one side to get a clear majority of the decisive votes, and the bar drops as votes add up. Assuming about 75% of votes pick a side, one side needs at least:

| Questions | Voters | Decisive votes (about) | Share one side needs |
|---|---|---|---|
| 10 | 5 | 38 | 76% |
| 10 | 8 | 60 | 70% |
| 10 | 12 | 90 | 67% |
| 20 | 8 | 120 | 65% |
| 30 | 10 | 225 | 61% |

These are lower bounds: when voters or questions differ a lot, the resampled range asks for more. The envelope's create screen and `sugarpill seal` show the same numbers for your trial. A trial that can only detect a 75% preference won't show a 60% one.

### Cost per usable answer

Every vote also says which answers were usable. Picking an answer means it is usable, "both fine" means both are, and "neither usable" means neither is. The loser of a pick might have been usable too, so each system's usable share is a range.

Dividing the cost per answer by that share gives the cost of one usable answer. In the example, a usable answer from Acme Assistant costs $0.13 to $0.19. One from the sugar pill costs less than $0.002. Put that next to the verdict when you decide whether the expensive system is worth it.

### Is the blind real?

A blind test only means something if voters can't tell which answer is which. sugarpill checks this two ways.

- **Guesses.** After voting, each voter guesses which answer came from your AI on 5 random questions. The result is one of four:
  - **Broken:** the guesses are right clearly more often than chance. The verdict may reflect what people expect from the company AI, not the answers.
  - **Held:** the 95% range of the guess accuracy stays below 70%, so voters could at best tell a little. Showing this takes at least 28 guesses that name a side, so a small trial often ends up unclear even when the blind was fine.
  - **Unclear:** no proof either way. More ballots will settle it.
  - **Too few guesses:** fewer than 10 in total.
- **Guess matched own pick.** Voters often assume the answer they found better came from the company AI. So the result also counts how often a voter's guess named the answer that voter had picked. When the blind looks broken or unclear and guesses mostly follow the picks, it notes that correct guesses may come from judging quality rather than recognizing a style.
- **Style tells.** sugarpill compares the two systems' answers for length, formatting, citations, links, and the system talking about itself, in English and Korean. It flags big differences in `seal`, on the envelope's create screen, and in the result.

## Limitations

- **Preference is not correctness.** A fluent wrong answer can win a vote. That is why voters should know the domain and why "neither usable" is an option.
- **Grounded systems need a fair placebo.** An assistant built on company documents will beat a model that has never seen them on questions about those documents. That result is real but rarely interesting. To test the pipeline itself, give the cheap model the same documents. sugarpill does not build that placebo for you yet.
- **Valid at any time means wider.** Because the 95% range is built to survive counting again and again, it is wider than a fixed-sample interval. A modest preference needs a few hundred decisive votes to show. A large one shows within a few dozen. The resampled range used when several people vote is an ordinary one, so decide on the number of voters in advance if the decision matters.
- **The blinding check relies on what voters say.** Guesses are self-reported, and only 5 per voter. "Held" means voters could at best tell a little, not proof that they couldn't.
- **Style tells are heuristics.** The check uses simple patterns, for English and Korean. It misses tells it doesn't know, such as tone, and it can flag harmless differences.
- **Immediate reveal is obfuscation, not secrecy.** In the default mode the answer key ships inside the file, so a determined voter can find it. Use `--reveal creator` when that matters.
- **There is no voter authentication.** Duplicate ballots are dropped, but someone could fabricate ballots. sugarpill is meant for teams that trust each other.
- **A judge is only as good as its calibration.** Agreement is measured on one set of questions with one group of people. A calibration file stops matching when the judge or its prompt changes, but not when your questions or systems do: calibrate again when they change a lot.
- **The result is about these questions.** Ten questions tell you about those ten. Use real questions, and pick them before you see any answers.

## Privacy

- The envelope makes no network requests, and its Content-Security-Policy blocks them even if something tried. A vote stays on the voter's machine until they paste their ballot somewhere.
- A ballot holds only the choices, the guesses, a random voter id, and part of the trial's fingerprint. It contains no names and no question text.
- The CLI contacts only the arms and the judge you configure. API keys are read from environment variables, and header values can be too (`${VAR}`). Neither is ever written to the envelope, the answer cache or a calibration file. The envelope describes each arm only briefly, without URLs or full commands.
- The envelope contains the full questions and answers. Share it only with people allowed to see them.

## Roadmap

- **Sampling from usage logs**, so the questions are drawn at random and nobody can cherry-pick the test.
- **A pretend-to-know check**: questions about policies that don't exist, scored by whether the AI admits it doesn't know.
- **A browser overlay** that runs blind comparisons inside the AI tool people already use.

## Docs

- [docs/method.md](docs/method.md): what is counted, the statistics, the blinding check, the model judge, and how to run a fair trial
- [docs/format.md](docs/format.md): the trial format, the envelope layout and code hash, sealing, fingerprints, and the ballot code
- [spec/README.md](spec/README.md): test vectors for other implementations
- [examples/](examples/): a sample trial and a keyless command arm
- [Website](https://jbaehova.github.io/sugarpill/): the landing page and a blank envelope, built from this repository by `npm run site` and deployed to GitHub Pages on every push to main

## Development

sugarpill needs Node 22 or newer, to build and to run the CLI. Node 20 reached its end of life in April 2026.

```sh
npm install
npm run build        # dist/envelope.html, dist/cli.js and the library
npm test
npm run e2e          # builds, then runs the Playwright browser tests
npm run readme:shots  # redraws the pictures in this README
npm run dev          # envelope dev server; open it with ?demo for a sample trial
```

The core works in Node 22+ and in browsers, and it is exported as a library:

```ts
import { sealTrial, unsealMapping, parseBallots, tally } from 'sugarpill';
```

The build also writes `THIRD_PARTY_NOTICES.md`, the licenses of the packages bundled into the envelope. Each envelope carries the same text inside it. CI fails when the committed file is out of date.

### Releasing

GitHub Actions publishes each release to npm ([`release.yml`](.github/workflows/release.yml)). No npm token is involved: npm trusts that workflow through GitHub's OIDC (trusted publishing), and every release from it carries a provenance statement that links the package on npm to the commit it was built from.

1. Set the new version in `package.json` and `package-lock.json` (`npm version patch --no-git-tag-version`) and merge it to main.
2. Publish a GitHub release whose tag is `v` and that version: `gh release create v0.1.1 --generate-notes`.

The workflow checks that the tag matches `package.json`, runs the tests, builds, verifies the blank envelope, and publishes.

## License

MIT
