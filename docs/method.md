# Method

This page explains what sugarpill counts, how it turns votes into a verdict, and how to run a trial that tells you something. The statistics are implemented in [`src/core/stats.ts`](../src/core/stats.ts).

## Why a placebo control

"Our assistant answers 85% of questions correctly" sounds good until you learn that a small general model with no setup answers 80% of the same questions to the same standard. The number that matters is the difference from the cheapest alternative, not the absolute score.

In practice, AI deployments are judged by demos, satisfaction surveys, and estimates of time saved. A demo shows the best case. A survey measures how people feel about having a new tool. Time-saved estimates rarely subtract the time spent checking and fixing answers. None of these compare the system against something cheaper.

A sugarpill trial adds two things those methods lack:

- **A control arm.** Every question is also answered by a cheap plain model.
- **Blinding.** Voters don't know which answer came from which system, so the brand name, the price, and the effort that went into the project can't affect their choice.

## What gets counted

- Each ballot holds one choice per question: answer A, answer B, about the same, neither usable, or skipped.
- The sealed mapping turns each A/B choice into an **outcome**: treatment, placebo, tie, or neither. Skipped questions count for nothing.
- Ballots whose number of choices differs from the number of questions are ignored.
- **Decisive votes** are the treatment votes plus the placebo votes. Ties and "neither" votes are left out of the win rate, but they are reported.
- **Win rate** is treatment votes divided by decisive votes.
- **Effect** is (win rate − 0.5) × 100, in percentage points. An effect of +6 means 56% of decisive votes went to your AI.

## The 95% range

Two intervals are computed for the win rate. The verdict uses whichever one is wider.

**Exact (Clopper-Pearson) interval.** This treats every vote as independent. It excludes 50% exactly when the two-sided sign test below gives p < 0.05, so this interval and the p-value always agree.

**Item-level cluster bootstrap.** Votes are not independent when several people judge the same questions. If your AI is excellent on three questions, those three questions contribute three votes per voter, and the exact interval overstates how sure the result is. So when a trial has at least 5 questions and at least 2 ballots, sugarpill also does the following:

1. Draw as many questions as the trial has, at random with replacement. Each question brings all of its votes with it.
2. Pool the votes of the drawn questions and compute the win rate. If a draw has no decisive votes, skip it.
3. Repeat 2,000 times. The 2.5th and 97.5th percentiles of the win rates form the interval (the value at index ⌊q × (count − 1)⌋ of the sorted list).
4. If fewer than half of the draws had decisive votes, drop the bootstrap and use the exact interval alone.

The random draws are seeded from the first 8 hex characters of the trial fingerprint, so the same ballots always give the same result.

The result names the method that produced the interval it shows: `exact` or `cluster-bootstrap`.

## p-value

The report also shows a two-sided exact binomial (sign) test of treatment votes against placebo votes, with p = 0.5:

p = min(1, 2 × P(X ≤ min(k, n − k))), with X ~ Binomial(n, 0.5)

Here k is the number of treatment votes and n is the number of decisive votes. Like the exact interval, this test treats votes as independent. The verdict is based on the interval, not on the p-value. When the exact interval is the one in use, the two always agree. When the wider bootstrap interval is in use, the p-value can look more certain than the verdict.

## Verdict

| Condition | Verdict |
|---|---|
| fewer than 10 decisive votes (`MIN_DECISIVE_VOTES`) | not enough votes |
| interval low end above 0.5 | your AI beats the sugar pill |
| interval high end below 0.5 | the sugar pill wins |
| otherwise | can't tell them apart |

## Per-question results

For each question, the **winner** is the side with more decisive votes. Equal counts, including 0–0, are a tie. **Items won** counts the winners on each side.

When the creator sealed a prediction, the report compares it with the number of questions the treatment actually won. The prediction is part of the fingerprint, so it can't be changed after sealing.

## Other numbers

- **Cost multiple:** treatment cost per answer divided by placebo cost per answer, shown when both are above 0.
- **Latency multiple:** the same ratio for median latency, filled in by the CLI.
- **Neither rate:** "neither usable" votes divided by all votes.

## Warnings

| Code | When it appears | What it means |
|---|---|---|
| `few-votes` | fewer than 10 decisive votes | A few more ballots could change the result a lot. |
| `clustered` | 2 or more ballots | Several people judged the same questions. The interval accounts for this when the trial has 5 or more questions. |
| `many-neither` | 25% or more of votes are "neither usable" | Both systems often fail on these questions. |
| `few-items` | fewer than 5 questions | The trial says little about the system in general. |

## Running a fair trial

**Questions**

- Use real questions that people actually asked, in their original wording. The ideal source is a random sample from usage logs or a week of support tickets.
- Fix the list before you see any answers. Swapping out questions after seeing how they went is the easiest way to fool yourself.
- Keep the boring and the hard questions along with the impressive ones.
- 10 to 30 questions work well. More questions narrow the range more than more voters do, because the bootstrap resamples questions.

**Voters**

- Choose people who do the work and could tell a right answer from a wrong one.
- 3 to 10 voters is usually enough. As a rough guide, telling a 60/40 preference apart from 50/50 takes around 100 decisive votes even when votes are treated as independent, and more once clustering is taken into account.
- The creator has seen the answers and should not vote.

**The placebo**

- The default control is the cheapest reasonable general model, with no special prompt, documents, or tools. This answers the question "is the whole system worth it compared to doing almost nothing?"
- If your AI answers from company documents, consider a second trial in which the cheap model gets the same documents pasted into its prompt. This answers a different question: "is our pipeline worth it compared to a simple prompt?"
- If one arm's style gives it away (always much longer, always in tables), give the placebo a system prompt that asks for a similar format (`--placebo-system`). Both answers are always rendered with the same layout.

**Prediction and reveal**

- Write down your prediction before sealing. The gap between predicted and actual results is often the most useful number in the report.
- Use the default immediate reveal when the point is for voters to learn something. Use creator mode (`--reveal creator`) when voters could have a stake in the result.
