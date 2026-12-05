# Method

This page explains what sugarpill counts, how it turns votes into a verdict, how it checks that the test was really blind, and how to run a trial that tells you something. The statistics are in [`src/core/stats.ts`](../src/core/stats.ts), the style check in [`src/core/tells.ts`](../src/core/tells.ts), and the model judge in [`src/core/judge.ts`](../src/core/judge.ts).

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
- **Win rate** is treatment votes divided by decisive votes.
- **Effect** is (win rate − 0.5) × 100, in percentage points. An effect of +6 means 56% of decisive votes went to your AI.

## The 95% range

Two intervals are computed for the win rate. The verdict uses whichever one is wider.

### Anytime-valid confidence sequence

The count screen invites people to count again every time a new ballot arrives. Ordinary intervals and p-values assume you look once, at a sample size fixed in advance. If you check after every ballot and stop as soon as the result looks good, a fixed-sample 5% test raises false alarms far more than 5% of the time. In the repository's own simulation, a fair coin was checked after every vote from the 10th to the 150th, and the fixed-sample sign test crossed p < 0.05 at some point in more than 12% of runs. The anytime-valid test stayed under 5%.

sugarpill therefore uses an interval that stays valid however often you look.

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

The result shows whichever interval is wider (high − low) and names it: `anytime` or `two-way-bootstrap`. The CLI calls them "anytime-valid" and "resampling questions and voters".

This is a conservative compromise, not a formal guarantee for both problems at once. The bootstrap is not anytime-valid, and the anytime interval assumes independent votes. Taking the wider of the two guards against whichever problem is larger in a given trial.

## Verdict

| Condition | Verdict |
|---|---|
| fewer than 10 decisive votes (`MIN_DECISIVE_VOTES`) | not enough votes |
| interval low end above 0.5 | your AI beats the sugar pill |
| interval high end below 0.5 | the sugar pill wins |
| otherwise | can't tell them apart |

## Per-question results

- For each question, the **winner** is the side with more decisive votes. Equal counts, including 0–0, are a tie.
- A question's result is **clear** only when its own decisive votes give an e-value of at least 20 (`E_THRESHOLD`). A question needs at least 8–0, 11–1, 14–2 or 16–3 to be clear. With a handful of voters, most questions are "too close to call", and that is expected. The trial-wide verdict is what pools them.
- **Items won** counts the majority winners on each side, whether or not they are clear.
- When the creator sealed a prediction, the report compares it with the number of questions your AI won by majority. The prediction is part of the fingerprint, so it can't be changed after sealing.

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

**Cost per usable answer** divides each arm's cost per answer by its usable share. The low end uses the high share. The high end uses the low share, and it has no upper bound when the low share is 0. It is shown only when both arms have a cost.

In the README example, the company assistant's usable answers cost USD 0.133–0.192 each, and the sugar pill's cost USD 0.000889–0.00178. That gap is often the real finding, whatever the verdict says.

## Blinding check

A blind test is only blind if voters can't tell the answers apart. sugarpill measures this instead of assuming it.

**Guesses.** After voting, each voter is asked about up to 3 randomly chosen questions (`GUESS_ITEMS`): which answer came from your AI? They pick one of the two answers or "can't tell". The guesses come after all the votes, so they can't change them. They travel in the ballot code (`SP2.`; see [format.md](format.md#ballot-code)).

**Numbers.** Correct and incorrect guesses are the *named* guesses. "Can't tell" counts as unsure.

- **Accuracy** = correct / named, with an exact (Clopper-Pearson) 95% interval.
- **Blinding index** = (correct − incorrect) / (named + unsure), from −1 to 1. This follows Bang's blinding index from clinical trials. 0 means voters did no better than chance, 1 means every voter knew, and a negative value means voters were systematically wrong.

**Status.**

| Status | When |
|---|---|
| `broken` | the accuracy interval is entirely above 50%: voters could tell which answer was which |
| `held` | at least 10 guesses in total (`MIN_GUESSES`, unsure included) and no evidence that voters could tell |
| `too-few` | fewer than 10 guesses |

A `broken` blind adds the `unblinded` warning. The verdict is not changed, but read it with care: voters' picks may reflect what they expect from the company AI rather than the answers themselves.

`held` means there is no evidence that voters could tell. It does not prove that they couldn't. Guesses are self-reported. Ballots from older envelopes (`SP1.`) carry no guesses, and the CLI reports their blinding as "not checked".

## Style tells

Some differences give the answers away before anyone reads them closely. sugarpill compares the style of the two arms' answers and lists the differences.

| Tell | Flagged when |
|---|---|
| `length` | the median answer length (characters, trimmed) of one arm is at least 1.5× the other's |
| `formatting` | the share of answers with list items, bold, headings, inline code, or table rows differs by at least 40 points |
| `citations` | the same, for source references such as `[1]`, `Sources:`, `section 5.1`, `§ 3`, `according to the …`, `제12조`, `출처:` |
| `links` | the same, for `http(s)://` and `www.` URLs |
| `self-reference` | the same, for the system talking about itself or its documents: "as an AI", "language model", "I couldn't find", "documents I have", product names such as ChatGPT or Claude, `AI 어시스턴트`, `제공된 문서` |

The check runs in three places:

- `sugarpill seal` prints a "Blinding risks" block before writing the envelope. It never stops the seal.
- The envelope's create screen shows the same warnings before sealing.
- `sugarpill tally` and the count screen list the tells and add the `style-tells` warning.

These are heuristics built from regular expressions, mostly English with a few Korean patterns. They miss tells they don't know about, such as tone, and they can flag harmless differences. The fix for a real tell is to make the answers look alike before sending: give the placebo a style instruction (`--placebo-system`), or trim the formatting.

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

People are the reference, but they are slow to gather. A model judge can vote on every change in CI. Model judges have known biases, though: they tend to prefer whichever answer comes first, and they tend to prefer longer answers. sugarpill handles this in three steps. The code is in [`src/core/judge.ts`](../src/core/judge.ts).

**The prompt.** The judge sees the question and two answers labelled "answer 1" and "answer 2", never the arm labels. It is asked which answer a knowledgeable colleague would actually use. An answer counts as usable if it is correct, relevant, and safe to act on, and the judge is told to prefer substance over style and length. It replies on its last line with `1`, `2`, `BOTH`, or `NEITHER`, the same four options a person has. The last of those words in the reply is the verdict. A reply with none of them counts as a failed reading.

**Position consistency.** Each item is read twice: once with answer A first and once with answer B first. Both replies are turned back into A/B choices.

- If the two readings agree, that is the judge's vote.
- If they disagree, the judge was swayed by the order. The item is skipped and counted as inconsistent.
- If either reading failed, the item is skipped and counted as failed.

Each run of the judge becomes one ordinary `SP1` ballot (no guesses), counted with the same verdict rules as people's ballots. `sugarpill judge --runs <n>` makes several. The report counts consistent, inconsistent, and failed readings. For inconsistent ones, it also counts how often the judge simply took whichever answer came first or second. It skips the blinding check, since the judge never guesses.

One run gives at most one decisive vote per question, so a judge's verdict needs many questions. With 20 questions and a decisive pick on each, your AI needs 17 of them for the range to clear 50%. With 30 it needs 24, and with 50 it needs 36. More runs add votes, but with 2 or more runs the range also resamples questions, so runs can't stand in for questions.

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

**CI gates.** `--require treatment` passes only when the judge's verdict is that your AI beats the sugar pill. `--require not-placebo` passes unless the verdict is that the sugar pill wins, which makes it a regression guard. `--min-agreement <0..1>` (with `--humans`) fails when the agreement rate is below that share. Exit code 3 means a `--require` gate failed. Exit code 4 means the judge can't be trusted: the agreement is below `--min-agreement`, or `--require` is used with `--humans` and the status is not `trust`. When both apply, the exit code is 4.

Agreement is measured on one set of questions with one group of people. If the questions, the systems, or the judge model change a lot, calibrate again. A judge from the same model family as your AI may favour its own style, so a judge from another provider is the safer choice. The judge never replaces the blind human trial. It lets you repeat a check that people have already validated.

## Running a fair trial

**Questions**

- Use real questions that people actually asked, in their original wording. The ideal source is a random sample from usage logs or a week of support tickets.
- Fix the list before you see any answers. Swapping out questions after seeing how they went is the easiest way to fool yourself.
- Keep the boring and the hard questions along with the impressive ones.
- 10 to 30 questions work well. The bootstrap resamples questions, so a trial with very few questions stays uncertain however many people vote.

**Voters**

- Choose people who do the work and could tell a right answer from a wrong one.
- 5 to 10 voters is usually enough. The bootstrap resamples voters too, so one voter's habits can't decide the result. For the number of votes a given preference needs, see the table under [Anytime-valid confidence sequence](#anytime-valid-confidence-sequence).
- The creator has seen the answers and should not vote.
- Counting as ballots arrive is fine. The anytime interval is built for it.

**The placebo**

- The default control is the cheapest reasonable general model, with no special prompt, documents, or tools. This answers the question "is the whole system worth it compared to doing almost nothing?"
- If your AI answers from company documents, consider a second trial in which the cheap model gets the same documents pasted into its prompt. This answers a different question: "is our pipeline worth it compared to a simple prompt?"
- Read the "Blinding risks" block before you send the envelope. If one arm's style gives it away (much longer, always in lists, always citing sections), give the placebo a system prompt that asks for a similar format (`--placebo-system`), or trim the formatting. Both answers are always rendered with the same layout.

**Prediction and reveal**

- Write down your prediction before sealing. The gap between predicted and actual results is often the most useful number in the report.
- Use the default immediate reveal when the point is for voters to learn something. Voters lock their ballot before they see which answer was which, so nobody can change a vote after the reveal. Use creator mode (`--reveal creator`) when voters could have a stake in the result.
