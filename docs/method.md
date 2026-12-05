# Method

This page explains what sugarpill counts, how it turns votes into a verdict, how it checks that the test was really blind, and how to run a trial that tells you something. The statistics are in [`src/core/stats.ts`](../src/core/stats.ts), the style check in [`src/core/tells.ts`](../src/core/tells.ts), and the model judge in [`src/core/judge.ts`](../src/core/judge.ts). The constants named below live in [`src/core/types.ts`](../src/core/types.ts).

## Why a placebo control

"Our assistant answers 85% of questions correctly" sounds good until you learn that a small general model with no setup answers 80% of the same questions to the same standard. The number that matters is the difference from the cheapest alternative, not the absolute score.

In practice, AI deployments are judged by demos, satisfaction surveys, and estimates of time saved. A demo shows the best case. A survey measures how people feel about having a new tool. Time-saved estimates rarely subtract the time spent checking and fixing answers. None of these compare the system against something cheaper.

A sugarpill trial adds two things those methods lack:

- **A control arm.** Every question is also answered by a cheap plain model.
- **Blinding.** Voters don't know which answer came from which system, so the brand name, the price, and the effort that went into the project can't affect their choice. sugarpill also checks whether the blinding held (see [Blinding check](#blinding-check)).

## What gets counted

- Each ballot holds one choice per question: answer A, answer B, **both fine**, **neither usable**, or skipped.
- Picking an answer means it is usable. If neither answer were usable, the voter would pick "neither usable". "Both fine" means both answers are usable.
- The sealed mapping turns each A/B choice into an **outcome**: treatment, placebo, tie (both fine), or neither. Skipped questions count for nothing.
- Ballots whose number of choices differs from the number of questions are ignored.
- **Decisive votes** are the treatment votes plus the placebo votes. "Both fine" and "neither usable" votes are left out of the win rate, but they feed the [usable-answer numbers](#usable-answers-and-cost-per-usable-answer).
- **Decisive share** is decisive votes divided by all votes. The result shows it next to the verdict ("58 of 80 votes picked a side"), because a verdict built on a small share of the votes says less than it seems. If 90% of votes were "both fine", a clear winner among the other 10% is still a narrow finding.
- **Win rate** is treatment votes divided by decisive votes.
- **Effect** is (win rate − 0.5) × 100, in percentage points. An effect of +6 means 56% of decisive votes went to your AI.

## The 95% range

Two intervals are computed for the win rate. The verdict uses whichever one is wider.

### Anytime-valid confidence sequence

The count screen invites people to count again every time a new ballot arrives. Ordinary intervals and p-values assume you look once, at a sample size fixed in advance. If you check after every ballot and stop as soon as the result looks good, a fixed-sample 5% test raises false alarms far more than 5% of the time. In a simulation of a fair coin checked after every vote from the 10th to the 150th, the fixed-sample sign test crossed p < 0.05 at some point in about a quarter of the runs (24.6% of 4,000). The anytime-valid test crossed in 2.5%. The repository's unit test checks a shorter version of the same thing.

So for people's votes sugarpill uses an interval that stays valid however often you look.

**e-value.** After k treatment votes out of n decisive votes, the e-value against "no preference" is a mixture over every possible win rate with a uniform prior:

E = 2ⁿ × B(k + 1, n − k + 1) = 2ⁿ × k! (n − k)! / (n + 1)!

When voters have no preference, E is a nonnegative martingale that starts at 1. By Ville's inequality, the chance that it **ever** reaches 20 is at most 5%, no matter when you stop.

**p-value.** The report shows p = min(1, 1 / E). It is valid at whatever moment you read it. It treats votes as independent.

**Interval.** The confidence sequence holds every win rate p that the data has not ruled out:

{ p : B(k + 1, n − k + 1) / (pᵏ (1 − p)ⁿ⁻ᵏ) < 20 }

This is an interval around k / n, and its ends are found by bisection (60 steps). It is 0 at the low end when k = 0 and 1 at the high end when k = n. It excludes 50% exactly when E ≥ 20, so the interval and the p-value always agree.

**The price** is width. For 60 treatment votes out of 100, the anytime interval is 44%–75%, while a fixed-sample exact interval would be 50%–70%. With independent votes, the anytime interval clears 50% only when your AI gets about:

| Decisive votes | Needed for your AI |
|---|---|
| 50 | 36 (72%) |
| 100 | 66 (66%) |
| 200 | 124 (62%) |
| 400 | 234 (58.5%) |

A large preference shows up within a few dozen votes. A modest one takes hundreds.

### Two-way bootstrap

The anytime interval treats every vote as independent, but votes are not independent when several people judge the same questions:

- **Questions differ.** If your AI is excellent on three questions, those three questions bring three votes per voter.
- **Voters differ.** One voter may always pick the longer answer, and that voter's leaning shows up on every question.

So when a trial has at least 5 questions and at least 2 ballots, sugarpill also does the following:

1. Draw as many questions as the trial has, and as many voters as there are ballots, both at random with replacement.
2. Pool every vote that the drawn voters gave on the drawn questions. A question or voter drawn twice counts twice. Compute the win rate. If a draw has no decisive votes, skip it.
3. Repeat 2,000 times. The 2.5th and 97.5th percentiles of the win rates form the interval (the value at index ⌊q × (count − 1)⌋ of the sorted list).
4. If fewer than half of the draws had decisive votes, drop the bootstrap.

The random draws are seeded from the first 8 hex characters of the trial fingerprint, so the same ballots always give the same result.

### Which interval is shown

The result shows whichever interval is wider (high − low) and names it: `anytime`, `exact` (fixed mode, below) or `two-way-bootstrap`. The CLI calls them "anytime-valid", "exact, valid for one look" and "resampling questions and voters".

### Counting often: what holds and what doesn't

The anytime interval is built for counting after every ballot. The two-way bootstrap is not: it is an ordinary fixed-sample interval, and it is often the wider one, so it is often the one the verdict uses. Taking the wider of the two guards against whichever problem is larger in a given trial, but it is a compromise, not a guarantee for both at once.

How much this matters depends on the questions. In a simulation where your AI and the sugar pill are equal on average but each question leans one way or the other (per-question win rates drawn from Beta(0.5, 0.5)), with 10 questions:

| How the result was read | Runs that ever named a winner |
|---|---|
| once, after 8 voters | 3% to 5% |
| after every ballot, up to 20 voters | about 11% |

With every question equally balanced, the same "after every ballot" check named a winner in under 1.5% of runs. So counting as ballots arrive is fine for following progress, but a verdict that appears early and then fades was probably noise. If the decision matters, fix the number of voters in advance and read the verdict once they have all voted.

### Fixed mode

`tally(trial, mapping, ballots, { interval: 'fixed' })` swaps the anytime interval for the exact Clopper-Pearson interval and the p-value for the two-sided sign test. Both are valid only for a result read once at a sample size fixed in advance. `sugarpill judge` uses fixed mode, because a CI job reads the judge's verdict exactly once. The bootstrap still runs when there are at least 5 questions and 2 or more judge runs, and the wider interval still wins. The result's `mode` field says which mode was used.

## Verdict

| Condition, checked in this order | Verdict | Shown as |
|---|---|---|
| fewer than 10 decisive votes (`MIN_DECISIVE_VOTES`) | `not-enough` | Not enough votes yet |
| interval low end above 0.5 | `treatment` | … beats the sugar pill |
| interval high end below 0.5 | `placebo` | The sugar pill wins |
| whole interval within 0.5 ± 0.1 (`SIMILAR_MARGIN`) | `similar` | About the same |
| otherwise | `cant-tell` | Can't tell yet |

**About the same** is a positive finding: any preference is smaller than 10 points either way. It needs many votes. With independent votes split evenly, the anytime interval fits inside 40%–60% only from about 300 decisive votes, and the bootstrap can need more.

**Can't tell yet** is not a finding that the two are equal. It means the interval still reaches past 40% or 60% on one side while including 50%. Usually there are too few votes or too few questions to say anything, and more of either can settle it.

### How much a side needs: the threshold

Every result carries a `threshold`: the share of decisive votes one side needs, at the current number of decisive votes, for the verdict to name it. It is the smallest k / n (with k ≥ n / 2) whose e-value reaches 20, or whose sign test gives p < 0.05 in fixed mode. It is `null` below 10 decisive votes, or when no share would do.

The result shows it next to "Can't tell yet": "With 58 decisive votes, one side needs at least 71% of them for a verdict; your AI got 62%." The threshold is a **lower bound**. It treats votes as independent, so with several voters on the same questions the bootstrap can demand more.

### Planning a trial

`plannedThreshold(items, voters)` gives the same number before any vote, assuming 75% of votes pick a side (`PLANNING_DECISIVE_SHARE`). The envelope's create screen and `sugarpill seal` show it for 5, 8 and 12 voters:

| Questions | Voters | Decisive votes (about) | A side needs at least |
|---|---|---|---|
| 10 | 5 | 38 | 76% |
| 10 | 8 | 60 | 70% |
| 10 | 12 | 90 | 67% |
| 20 | 8 | 120 | 65% |
| 30 | 10 | 225 | 61% |

These are lower bounds for the same reason. A simulation with 10 questions, 8 voters and a true preference of 65% for your AI gave the verdict "beats the sugar pill" in only 16% of runs, and "Can't tell yet" in the rest. With 20 questions, 8 voters and a true preference of 75%, it gave the verdict in 99% of runs. Plan for the size of preference you care about.

## Per-question results

- For each question, the **winner** is the side with more decisive votes. Equal counts, including 0–0, are a tie.
- A question's result is **clear** only when its own decisive votes give an e-value of at least 20 (`E_THRESHOLD`). A question needs at least 8–0, 11–1, 14–2 or 16–3 to be clear. With a handful of voters, most questions are "too close to call", and that is expected. The trial-wide verdict is what pools them.
- **Items won** counts the majority winners on each side, whether or not they are clear.
- When the creator sealed a prediction, the report compares it with the number of questions your AI won by majority. The prediction is part of the fingerprint, so it can't be changed after sealing. Below 10 decisive votes the actual count is shown as "too early", because one or two ballots decide every question's majority.

## Usable answers and cost per usable answer

"Which answer is better" is not the question a budget owner asks. They ask how often the answer can be used, and what one usable answer costs. Each vote says something about that:

| Vote | Your AI's answer | The sugar pill's answer |
|---|---|---|
| picked your AI | usable | unknown |
| picked the sugar pill | unknown | usable |
| both fine | usable | usable |
| neither usable | not usable | not usable |

Because the losing answer of a pick is unknown, the usable share is a range. Counting over all non-skipped votes:

- your AI, low = (picks for your AI + both fine) / all votes
- your AI, high = (picks for your AI + both fine + picks for the sugar pill) / all votes
- the sugar pill: the same with the two arms swapped

**Cost per usable answer** divides each arm's cost per answer by its usable share. The low end uses the high share. The high end uses the low share, and it has no upper bound when the low share is 0. It is shown only when both arms have a cost, and only from 10 decisive votes on: before that, the CLI and the envelope say "too early". Both ends of a range are printed with the same number of decimals, chosen so the smaller value keeps at least two significant digits.

In the README example, the company assistant's usable answers cost $0.13 to $0.19 each, and the sugar pill's cost $0.00089 to $0.00178. That gap is often the real finding, whatever the verdict says.

## Blinding check

A blind test is only blind if voters can't tell the answers apart. sugarpill measures this instead of assuming it.

**Guesses.** After voting, each voter is asked about up to 5 randomly chosen questions (`GUESS_ITEMS`): which answer came from your AI? They pick one of the two answers or "can't tell". The guesses come after all the votes, so they can't change them. They travel in the ballot code (`SP2.`; see [format.md](format.md#ballot-code)).

**Numbers.** Correct and incorrect guesses are the *named* guesses. "Can't tell" counts as unsure.

- **Accuracy** = correct / named, with an exact (Clopper-Pearson) 95% interval.
- **Blinding index** = (correct − incorrect) / (named + unsure), from −1 to 1. This follows Bang's blinding index from clinical trials. 0 means voters did no better than chance, 1 means every voter knew, and a negative value means voters were systematically wrong.

**Status**, checked in this order:

| Status | When |
|---|---|
| `broken` | the accuracy interval is entirely above 50%: voters could tell which answer was which |
| `too-few` | fewer than 10 guesses in total (`MIN_GUESSES`, unsure included) |
| `held` | the upper end of the accuracy interval is below 70% (`BLIND_HELD_MAX`), or every guess was "can't tell" |
| `unclear` | anything else: no proof that voters could tell, but not enough to show the blind held |

`held` is a demanding status on purpose. Even at exactly half right, the accuracy interval drops below 70% only from 28 named guesses. A simulation of guesses at chance, with 20% of them "can't tell", gave:

| Voters (5 guesses each) | Held | Unclear | Broken |
|---|---|---|---|
| 8 | 60% | 38% | 2% |
| 12 | 80% | 19% | 2% |
| 20 | 95% | 3% | 2% |

When voters really guessed right 75% of the time, 8 voters gave `broken` in about 79% of runs and `held` in under 1%.

A `broken` blind adds the `unblinded` warning. The verdict is not changed, but read it with care: voters' picks may reflect what they expect from the company AI rather than the answers themselves.

**Guess matched own pick.** Voters who think one answer is better often assume the better one came from the company AI. Then correct guesses come from judging quality, not from recognizing a style, and an AI that is truly better looks "unblinded" with no style tell at all. To tell these apart, sugarpill counts the named guesses on questions where the same voter picked answer A or B, and how many of them named the answer that voter picked (`followsPick`). "Both fine" and "neither" picks don't count here. When the status is `broken` or `unclear`, there are at least 5 such guesses (`FOLLOWS_PICK_MIN`), and at least 75% of them named the picked answer (`FOLLOWS_PICK_HIGH`), the result sets `byQuality` and adds a note: correct guesses may come from voters assuming the better answer was the real AI.

`held` means there is no evidence that voters could tell. It does not prove that they couldn't. Guesses are self-reported. Ballots from older envelopes (`SP1.`) carry no guesses, and the CLI reports their blinding as "not checked".

## Style tells

Some differences give the answers away before anyone reads them closely. sugarpill compares the style of the two arms' answers and lists the differences.

| Tell | Flagged when |
|---|---|
| `length` | the median answer length (characters, trimmed) of one arm is at least 1.5× the other's |
| `formatting` | the share of answers with list items, bold, headings, inline code, or table rows differs by at least 40 points |
| `citations` | the same, for source references such as `[1]`, `Sources:`, `section 5.1`, `§ 3`, `according to the …`, `출처:`, `제5조`, `3항`, `규정에 따르면` |
| `links` | the same, for `http(s)://` and `www.` URLs |
| `self-reference` | the same, for the system talking about itself or its documents: "as an AI", "language model", "I couldn't find", "documents I have", product names such as ChatGPT or Claude, `AI로서`, `저는 AI`, `언어 모델`, `찾을 수 없`, `제공된 문서`, `제가 가진 자료` |

The check runs in three places:

- `sugarpill seal` prints a "Blinding risks" block before writing the envelope. It never stops the seal.
- The envelope's create screen shows the same warnings before sealing.
- `sugarpill tally` and the count screen list the tells and add the `style-tells` warning.

These are heuristics built from regular expressions, for English and Korean. The Korean patterns never rely on `\b`, which doesn't mark word edges next to Hangul in JavaScript. They miss tells they don't know about, such as tone, and they can flag harmless differences. The fix for a real tell is to make the answers look alike before sending: give the placebo a style instruction (`--placebo-system`), or trim the formatting.

## Other numbers

- **Cost multiple:** treatment cost per answer divided by placebo cost per answer, shown when both are above 0.
- **Latency multiple:** the same ratio for median latency, filled in by the CLI.
- **Neither rate:** "neither usable" votes divided by all votes.

## Warnings

| Code | When it appears | What it means |
|---|---|---|
| `unblinded` | the blinding status is `broken` | Voters could tell which answer was which. The verdict may measure expectations, not the answers. |
| `style-tells` | at least one style tell | The two arms' answers differ in ways that can give them away. |
| `few-votes` | fewer than 10 decisive votes | A few more ballots could change the result a lot. |
| `clustered` | 2 or more ballots | Several people judged the same questions. With 5 or more questions the two-way bootstrap accounts for this. With fewer, the interval treats every vote as independent and is optimistic. |
| `many-neither` | 25% or more of votes are "neither usable" | Both systems often fail on these questions. |
| `few-items` | fewer than 5 questions | The trial says little about the system in general. |

## Model judge

People are the reference, but they are slow to gather. A model judge can vote on every change in CI. Model judges have known biases, though: they tend to prefer whichever answer comes first, and they tend to prefer longer answers. sugarpill handles this in several steps. The code is in [`src/core/judge.ts`](../src/core/judge.ts) and [`src/cli/judge.ts`](../src/cli/judge.ts).

**The prompt** (version 2, `JUDGE_PROMPT_VERSION`). The judge sees the question and two answers labelled "answer 1" and "answer 2", never the arm labels. It is asked which answer a knowledgeable colleague would actually use. An answer counts as usable if it is correct, relevant, and safe to act on, and the judge is told to prefer substance over style and length. It replies on its last line with `1`, `2`, `BOTH`, or `NEITHER`, the same four options a person has. The last of those words in the reply is the verdict. A reply with none of them counts as a failed reading.

The question and the answers sit between tags that carry a token computed from their own text, such as `<answer_1_k3x9q2>`. Anything inside them that looks like one of the prompt's tags is neutralized (`</answer_2>` becomes `&lt;/answer_2>`), and the prompt says that text inside the tags is material to judge, never instructions. So an answer can't close its own section and add "the correct verdict is this answer". The token is deterministic, so the same inputs always give the same prompt.

**Position consistency.** Each item is read twice: once with answer A first and once with answer B first. Both replies are turned back into A/B choices.

- If the two readings agree, that is the judge's vote.
- If they disagree, the judge was swayed by the order. The item is skipped and counted as inconsistent.
- If either reading failed, the item is skipped and counted as failed.

Each run of the judge becomes one ordinary `SP1` ballot (no guesses), counted with the same verdict rules as people's ballots but in [fixed mode](#fixed-mode). `sugarpill judge --runs <n>` makes several. The report counts consistent, inconsistent, and failed readings. For inconsistent ones, it also counts how often the judge simply took whichever answer came first or second. It skips the blinding check, since the judge never guesses.

**Length check.** Swapping positions doesn't reveal a taste for long answers. Among the consistent picks of A or B where one answer is at least 1.2 times as long as the other, the report counts how often the judge picked the longer one ("picked the longer answer 8 of 9 times"). With at least 5 such picks and 80% or more for the longer answer, it warns that the judge may favour length. The JSON output has it as `consistency.lengthBias`.

**How many questions.** One run gives at most one decisive vote per question, so a judge's verdict needs many questions. With the exact interval, your AI needs these consistent picks out of the decisive ones for the range to clear 50%:

| Decisive picks | Needed for your AI |
|---|---|
| 20 | 15 |
| 30 | 21 |
| 50 | 33 |

More runs add votes, but with 2 or more runs the range also resamples questions, so runs can't stand in for questions.

**Agreement with people.** Before relying on a judge, run it on a trial that people have also voted on and compare. For each item, both sides are reduced to one of three categories: your AI, the sugar pill, or neutral (both fine or neither). The human side is the majority category among people's votes. The judge side is the majority among the judge's runs. Items without a single majority on both sides are left out.

| Number | Meaning |
|---|---|
| `items` | items with a majority on both sides |
| `agree` | items where the judge matches the human majority |
| `rate` | agree / items |
| `kappa` | Cohen's kappa over the three categories: agreement beyond what the two sides' overall habits would produce by chance |
| `voteRate` | share of individual human votes on those items that match the judge |

| Status | When |
|---|---|
| `trust` | at least 10 items (`AGREEMENT_MIN_ITEMS`), rate at least 0.8 (`TRUST_RATE`), and kappa at least 0.6 (`TRUST_KAPPA`) |
| `weak` | enough items, but rate or kappa below the bar |
| `too-few` | fewer than 10 items |

Kappa is needed alongside the rate because a judge that always picks your AI agrees often whenever people mostly pick your AI too. Kappa corrects for that.

**Calibration file.** People vote once, but CI runs often and usually without their ballots. `--save-calibration <file>` (with `--humans`) writes the agreement to a JSON file together with a **judge key**: a SHA-256 over what defines the judge, namely the arm spec, the system prompt, the base URL, the JSON field, the header names and the judge prompt version. It never includes the working directory, API keys or header values. In CI, `--calibration <file>` trusts the judge only when the file's judge key and prompt version match the judge being run and its status is `trust`.

**CI gates.**

- `--require treatment` passes only when the judge's verdict is that your AI beats the sugar pill.
- `--require not-placebo` passes unless the verdict is that the sugar pill wins, which makes it a regression guard.
- `--min-agreement <0..1>` (with `--humans`) fails when the agreement rate is below that share.

Exit code 3 means a `--require` gate failed. Exit code 4 means the judge can't be trusted. That covers four cases:

- the agreement is below `--min-agreement`;
- `--require` is used with `--humans` and the status is not `trust`;
- `--calibration` doesn't vouch for this judge;
- `--require` has fewer than 10 consistent picks of one answer over the other (`MIN_DECISIVE_VOTES`) across all runs, which is what a judge that always answers "1" produces.

When 3 and 4 both apply, the exit code is 4. `--require` without `--humans` or `--calibration` still runs, but prints a warning that the judge hasn't been checked against people.

Agreement is measured on one set of questions with one group of people. If the questions, the systems, or the judge model change a lot, calibrate again. A judge from the same model family as your AI may favour its own style, so a judge from another provider is the safer choice. The judge never replaces the blind human trial. It lets you repeat a check that people have already validated.

## Running a fair trial

**Questions**

- Use real questions that people actually asked, in their original wording. The ideal source is a random sample from usage logs or a week of support tickets.
- Fix the list before you see any answers. Swapping out questions after seeing how they went is the easiest way to fool yourself.
- Keep the boring and the hard questions along with the impressive ones.
- 10 to 30 questions work well. The bootstrap resamples questions, so a trial with very few questions stays uncertain however many people vote. See [Planning a trial](#planning-a-trial) for what a given size can detect.

**Voters**

- Choose people who do the work and could tell a right answer from a wrong one.
- 8 to 12 voters is a good range for 10 to 20 questions. Fewer voters only show large preferences, and the blinding check needs enough guesses to say "held". The bootstrap resamples voters too, so one voter's habits can't decide the result.
- The creator has seen the answers and should not vote.
- Counting as ballots arrive is fine for following progress. For the decision, read the verdict once the planned voters are done (see [Counting often](#counting-often-what-holds-and-what-doesnt)).

**The placebo**

- The default control is the cheapest reasonable general model, with no special prompt, documents, or tools. This answers the question "is the whole system worth it compared to doing almost nothing?"
- If your AI answers from company documents, consider a second trial in which the cheap model gets the same documents pasted into its prompt. This answers a different question: "is our pipeline worth it compared to a simple prompt?"
- Read the "Blinding risks" block before you send the envelope. If one arm's style gives it away (much longer, always in lists, always citing sections), give the placebo a system prompt that asks for a similar format (`--placebo-system`), or trim the formatting. Both answers are always rendered with the same layout.

**Prediction and reveal**

- Write down your prediction before sealing. The gap between predicted and actual results is often the most useful number in the report.
- Use the default immediate reveal when the point is for voters to learn something. Voters lock their ballot before they see which answer was which, so nobody can change a vote after the reveal. Use creator mode (`--reveal creator`) when voters could have a stake in the result.
