# sugarpill spec vectors

Language-neutral test vectors for the sugarpill core. If you write another implementation (a Go CLI, a Python reader, a Rust verifier), it should reproduce every file in [`vectors/`](vectors). The TypeScript reference implementation in [`src/core`](../src/core) is checked against the same files by [`test/spec/vectors.test.ts`](../test/spec/vectors.test.ts).

The trial format itself is described in [`docs/format.md`](../docs/format.md), and the statistics in [`docs/method.md`](../docs/method.md). This page specifies the exact algorithms, down to the details that decide byte-identical output.

## Vector format

Each file is a UTF-8 JSON array of vectors:

```json
{ "name": "unique within the file", "input": { … }, "expected": { … } }
```

- Files with several operations put the operation in `input.op`.
- When the operation must fail, `expected` is `{ "error": "<message>" }`. An implementation must fail on these inputs. Matching the message text is recommended but optional.
- A JSON number can't be infinite, so the non-finite numbers are written as the strings `"Infinity"`, `"-Infinity"` and `"NaN"`. No current vector needs one; the rule is there so results stay lossless.
- Characters that are invisible or easy to mangle are written as `\uXXXX` escapes: U+007F–U+00A0, U+00AD, U+2000–U+200F, U+2028–U+202F, U+205F–U+206F, U+3000, U+FE00–U+FE0F and U+FEFF. This affects only how the file looks. A JSON parser reads the same string either way.

## Comparing results

Compare `expected` with your result structurally:

- Objects compare by member set and values; member order doesn't matter. A member that is absent in `expected` must be absent in the result. `null` is a value, not absence.
- Arrays compare by length and position.
- Strings and booleans must be equal.
- Numbers must satisfy `|actual − expected| ≤ 1e-9 · max(1, |expected|)`. In practice this is exact for the integer counts used in these files.
- **Exceptions:** `util.json` and `ballot-encode.json` hold 32-bit hashes and RNG words, and those compare exactly.

Output that is itself a string must match byte for byte. That covers canonical JSON, envelope HTML, prompts, ballot codes and emoji lines.

## Files

| File | Vectors | Covers |
| --- | ---: | --- |
| `canonical-json.json` | 28 | `canonicalJson(value)`: key order, string escaping, number formatting |
| `fingerprint.json` | 6 | Canonical form, SHA-256 fingerprint and validity of whole trials, both kdfs, including a tampered trial |
| `seal.json` | 21 | `op: unseal` decrypts known ciphertexts. Covers a raw key, PBKDF2 at 200 000 and at 1 000 iterations, wrong and missing codes, tampering, a changed AAD and bad mappings. Each vector also gives the exact plaintext and, for PBKDF2, the derived key. `op: normalize-reveal-code` covers reveal-code normalization. |
| `ballot-encode.json` | 13 | `encodeBallot`: SP1/SP2 codes, body, FNV-1a, checksum, validation errors |
| `ballot-parse.json` | 23 | `parseBallots(text, opts)`: SP1, SP2, uppercase, chat noise, trailing period, glued codes, duplicates, other-trial, checksum, length, malformed, non-ASCII look-alikes |
| `emoji-line.json` | 6 | `emojiLine(choices, mapping?)` |
| `tells.json` | 44 | `detectTells(pairs)`: length (median, trim, UTF-16), every feature pattern, near misses, Unicode whitespace, share-gap float edges |
| `stats-primitives.json` | 1144 | `eValue`, `anytimeInterval`, `exactInterval`, `signTestP` on a k × n grid (n = 0 … 1000), plus α = 0.1 / 0.01 |
| `util.json` | 15 | `fnv1a(text)` and `mulberry32(seed)` sequences (as uint32 words and floats) |
| `tally.json` | 18 | `tally(trial, mapping, ballots)` → the full `TrialResult`, covering every CI path (anytime without bootstrap, anytime beating the bootstrap, two-way bootstrap), blinding broken/held/too-few, tells, prediction, costs, latency and the all-"neither" case |
| `judge.json` | 76 | `op: prompt`, `parse-reply`, `reply-to-choice`, `combine` (position consistency), `agreement` (judge vs humans: rate, Cohen's κ, status) |
| `envelope.json` | 21 | `op: inject`, `extract` and `serialize`, with hostile text: `</script>`, `$&` replacement patterns, U+2028/U+2029, `<!--`, a fake trial tag inside an answer, and tag-matching quirks |

All trial inputs are complete, valid trials. They were sealed from fixed inputs: id, `createdAt`, sides, AES key or PBKDF2 salt plus reveal code, and IV. So `unseal`, `tally` and `envelope` vectors work on real, verifiable trials.

## Algorithms

The reference is ECMAScript, so several details follow JavaScript semantics. Where it matters, this is called out.

### Text, numbers and regular expressions

- **Strings are UTF-16.** Any "length" or "character" here means UTF-16 code units: an emoji outside the BMP counts as 2. This applies to answer lengths in tells, FNV-1a and the key order in canonical JSON.
- **Number to text** follows ECMAScript `Number::toString`: the shortest digits that round-trip, in plain decimal notation for 10⁻⁶ ≤ |x| < 10²¹ and in exponent form otherwise. Examples: `0.1 + 0.2` → `0.30000000000000004`, `1e20` → `100000000000000000000`, `1e21` → `1e+21`, `1e-7` → `1e-7`, `0.000001` → `0.000001`. Go's `strconv` writes `1e-07` and `1e+20`, so it doesn't match.
- **JSON string escaping** follows `JSON.stringify`:
  - `"` and `\` are escaped.
  - U+0000–U+001F use `\b \t \n \f \r` or `\u00xx` with lowercase hex.
  - Lone surrogates become `\udxxx`.
  - Everything else is written literally, including `<`, `&`, DEL, U+2028 and U+2029.
- **Regular expressions** use ECMAScript syntax without the `u` flag:
  - `\s` matches all Unicode white space and line terminators, including NBSP and U+3000.
  - `\d` is `[0-9]`. `\b` uses ASCII word characters.
  - With `m`, `^` and `$` match at `\n`, `\r`, U+2028 and U+2029.
  - `.` matches anything except those line terminators.
  - `i` folds ASCII letters only. RE2 (Go, Rust) folds `k` to U+212A KELVIN SIGN and `s` to U+017F LONG S, which ECMAScript does not.
  - Lookahead `(?!…)` is used once, in ballot parsing.
- **Uppercasing** (reveal codes, judge replies) is the full, locale-independent Unicode mapping: `ß` → `SS`, `ı` → `I`.

### Canonical JSON and fingerprint

`canonicalJson(value)`:

- `null`, booleans, numbers and strings are written as by `JSON.stringify` (above). A non-finite number is an error.
- Arrays are written as `[` + elements joined by `,` + `]`.
- Objects drop members whose value is undefined (absent in JSON). The remaining keys are sorted by **UTF-16 code units**, the default JavaScript sort. Output is `{` + `"key":value` pairs joined by `,` + `}`. Astral characters therefore sort before U+E000–U+FFFF.
- There is no whitespace anywhere.

`fingerprint = lowercase hex SHA-256( UTF-8( canonicalJson(trial without its "fingerprint" member) ) )`. Every other member counts, unknown ones included. A trial is valid when its `fingerprint` equals this value. Ballots carry the first 6 hex characters, and the bootstrap seed uses the first 8.

### Sealing

- **Cipher:** AES-256-GCM with a 12-byte IV and a 128-bit tag appended to the ciphertext, as WebCrypto does. The AAD is `UTF-8(trial.id)`.
- **Plaintext:** `JSON.stringify(mapping)` with no spaces, for example `{"treatment":["B","A","A","B"]}`.
- **Encoding:** `sealed.iv`, `sealed.data`, `sealed.key` and `sealed.salt` are base64url without padding.
- **`kdf: "raw"`:** the key is `sealed.key`, 32 bytes.
- **`kdf: "PBKDF2"`:** the key is PBKDF2-HMAC-SHA-256 with password `UTF-8(normalizeRevealCode(code))`, salt `sealed.salt` (16 bytes), `sealed.iterations` iterations (sealTrial uses 200 000) and a 32-byte output.
- **Errors**, in order:
  - `kdf: "raw"` without `sealed.key` → `Sealed mapping is missing its key`.
  - `kdf: "PBKDF2"` and the code is missing or blank → `This trial needs the reveal code`. Without `sealed.salt` or `sealed.iterations` → `Sealed mapping is missing its salt`.
  - Decryption fails → `Wrong reveal code` (PBKDF2) or `Sealed mapping is corrupted` (raw).
  - The plaintext isn't `{"treatment": [...]}` with one `"A"` or `"B"` per item → `Sealed mapping does not match the trial`.

  A code that is blank only after normalization, such as `"  - "`, passes the first check and fails decryption.

`normalizeRevealCode(code)`:

1. Uppercase with the full Unicode mapping.
2. Replace `0` → `O`, `1` → `I`, `8` → `B`.
3. Delete every character outside `[A-Z2-7]`.

### Ballot codes

```
SP1.<fp6>.<voter4>.<choices>.<check2>
SP2.<fp6>.<voter4>.<choices>.<guesses>.<check2>
```

- `choices` has one character per item: `a`=A, `b`=B, `t`=tie (both fine), `n`=neither, `-`=skipped.
- `guesses` has one character per item: `a`, `b`, `u`=unsure, `-`=not asked.
- `encodeBallot` writes SP2 exactly when `guesses` is present, whatever `version` says.
- `encodeBallot` validates in this order: `fp` matches `^[0-9a-f]{6}$`, `voter` matches `^[a-z2-7]{4}$`, choices are non-empty, and guesses have the same length.

**Checksum:** `check2 = base36( fnv1a(body) mod 1296 )`, left-padded with `0` to 2 characters. `body` is everything before the last `.`, all lowercase.

**FNV-1a 32:**

```
h = 0x811C9DC5
for each UTF-16 code unit c: h = ((h XOR c) × 0x01000193) mod 2^32
```

**Parsing** (`parseBallots(text, {fp?, itemCount?})`) scans with:

```
/SP([12])\.([0-9a-f]{6})\.([a-z2-7]{4})\.([abtn-]+)(?:\.([abu-]+))?\.([0-9a-z]{2})(?![0-9a-z])/gi
```

The scan is leftmost-first with backtracking. After each match it resumes at the match's end, and there is no left boundary, so `xSP1…` matches. A code followed directly by a letter or digit doesn't match. That is why two glued codes yield only the second one.

For each match:

1. Lowercase every group.
2. If (version is 2) ≠ (a guesses group is present), or the guesses length ≠ the choices length → reject `malformed`.
3. Rebuild the body from the lowercase parts. A wrong checksum → `checksum`.
4. If `opts.fp` is given and `fp ≠ lowercase(first 6 chars of opts.fp)` → `other-trial`.
5. If `opts.itemCount` is given and the choices length differs → `length`.
6. Otherwise accept it. If the voter was already accepted, increment `duplicates`, remove the earlier ballot and append the new one: the last occurrence wins and takes the later position.

`rejected[].raw` is the matched text as written. Accepted ballots are `{version, fp, voter, choices, guesses?}`.

### Emoji line

One symbol per item:

| Symbol | Code points | Meaning |
| --- | --- | --- |
| 💊 | U+1F48A | Picked the treatment |
| 🍬 | U+1F36C | Picked the sugar pill |
| ⬜ | U+2B1C | Tie |
| ⬛ | U+2B1B | Neither |
| ▫️ | U+25AB U+FE0F | Skipped |

Without a mapping, every voted item shows 🔒 (U+1F512) and skips still show ▫️.

### Style tells

`detectTells(pairs)` returns `[]` for no pairs. Otherwise, in this order:

1. **length**: `t` and `p` are the medians of the trimmed UTF-16 lengths. Trimming uses ECMAScript `trim`: Unicode white space and line terminators. For an even count the median is the mean of the middle two. Emit `{code:"length", treatment:t, placebo:p}` when `t > 0`, `p > 0` and `max/min ≥ 1.5`.
2. **formatting, citations, links, self-reference**: an answer has a feature when any of its patterns matches. Each share is `(#answers with the feature) / pairs.length` as a double. Emit `{code, treatment: shareT, placebo: shareP}` when the share gap is at least 2/5, compared exactly in integers: `5·|countT − countP| ≥ 2·pairs.length`. (Don't subtract the doubles: `3/5 − 1/5` is `0.39999999999999997` there, but it is a tell.)

The patterns, all ECMAScript:

| Feature | Patterns |
| --- | --- |
| formatting | `/^\s{0,3}(?:[-*+]\|\d{1,2}[.)])\s+\S/m`, `/\*\*[^*\n]+\*\*\|__[^_\n]+__/`, `/^\s{0,3}#{1,6}\s+\S/m`, ``/`[^`\n]+`/``, `/^\s*\|.*\|\s*$/m` |
| citations | `/\[\d{1,3}\]/`, `/\b(?:sources?\|references?)\s*:/i`, `/\b(?:section\|sec\.\|article\|clause\|chapter\|policy)\s*\d+(?:\.\d+)*/i`, `/§\s*\d/`, `/\baccording to (?:the\|our\|your)\b/i`, `/제\s*\d+\s*조/`, `/출처\s*[:：]/` |
| links | `/\bhttps?:\/\/\S+/i`, `/\bwww\.\S+/i` |
| self-reference | `/\bas an ai\b/i`, `/\b(?:large )?language model\b/i`, `/\bI (?:don't\|do not\|can't\|cannot\|couldn't\|could not) (?:have access\|access\|find)\b/i`, `/\b(?:documents?\|knowledge base\|sources?\|files?) (?:I have\|I can\|available to me\|you provided\|provided to me)\b/i`, `/\b(?:ChatGPT\|GPT-\d\|Claude\|Gemini\|Llama\|Copilot\|Mistral)\b/`, `/AI\s*(?:어시스턴트\|모델)/`, `/(?:제공된\|참고한\|검색된\|등록된)\s*(?:문서\|자료)/` |

(In the table, `\|` is the regex alternation `|`.)

### Statistics primitives

`lnFact[0] = 0` and `lnFact[i] = lnFact[i−1] + ln(i)`, summed in that order.

**`eValue(k, n)`:** 1 if `n ≤ 0`. Otherwise:

```
exp( lnFact[k] + lnFact[n−k] − lnFact[n+1] + n·ln 2 )
```

This is the uniform-prior mixture `2^n · B(k+1, n−k+1)`.

**`anytimeInterval(k, n, α)`:** `[0, 1]` if `n ≤ 0`. Otherwise:

```
logB     = lnFact[k] + lnFact[n−k] − lnFact[n+1]
limit    = ln(1/α)
logE(p)  = logB − (k·ln p + (n−k)·log1p(−p))
boundary(inside, outside): repeat 60×:
    mid = (inside + outside)/2
    if logE(mid) < limit then inside = mid else outside = mid
  return (inside + outside)/2
low  = k = 0 ? 0 : boundary(k/n, 0)
high = k = n ? 1 : boundary(k/n, 1)
```

**`exactInterval(k, n, α)`** (Clopper-Pearson): `[0, 1]` if `n ≤ 0`. Otherwise:

```
lnC(i) = lnFact[n] − lnFact[i] − lnFact[n−i]
term(i, p) = exp(lnC(i) + i·ln p + (n−i)·log1p(−p))
upper(p) = Σ_{i=k..n} term(i, p)
lower(p) = Σ_{i=0..k} term(i, p)
solve(f, rising): lo = 0, hi = 1; repeat 60×:
    mid = (lo + hi)/2
    if (f(mid) < α/2) = rising then lo = mid else hi = mid
  return (lo + hi)/2
low  = k = 0 ? 0 : solve(upper, true)
high = k = n ? 1 : solve(lower, false)
```

**`signTestP(k, n)`:** 1 if `n ≤ 0`. Otherwise `min(1, 2 · Σ_{i=0..min(k, n−k)} exp(lnFact[n] − lnFact[i] − lnFact[n−i] − n·ln 2))`.

### mulberry32

mulberry32 is the bootstrap RNG. In uint32 arithmetic (all operations mod 2^32, `>>` logical):

```
state = seed
next():
  state = state + 0x6D2B79F5
  t = state
  t = (t XOR (t >> 15)) × (t OR 1)
  t = t XOR (t + (t XOR (t >> 7)) × (t OR 61))
  return (t XOR (t >> 14)) / 2^32          // a double in [0, 1)
```

`floor(next() × m)` for an integer `m < 2^21` is exact and equals `(x × m) >> 32`, where `x` is the uint32 word.

### Tally

`tally(trial, mapping, ballots)` with `n = trial.items.length`:

1. **Valid ballots and outcomes.** Valid ballots are those whose `choices.length = n`, kept in input order. `ballots = #valid`. Each non-null choice becomes an outcome: `tie` and `neither` stay as they are, and A/B become `treatment` if they equal `mapping.treatment[i]`, otherwise `placebo`.
2. **Items.** For each item, count `treatment`, `placebo`, `tie` and `neither`. `winner` is the larger of treatment and placebo, or `tie` when they are equal. `clear = eValue(T, T+P) ≥ 20`.
3. **Totals.** `votes` sums the item counts, plus `total`. `decisive = T + P`.
4. **If `decisive > 0`:**
   - `winRate = T/decisive` and `effectPts = (winRate − 0.5)·100`.
   - `eValue = eValue(T, decisive)` and `pValue = min(1, 1/eValue)`.
   - `ci = anytimeInterval(T, decisive)` with method `anytime`.
   - If `n ≥ 5` and `#valid ≥ 2`, run the bootstrap below. When it returns an interval **strictly wider** than `ci`, it replaces `ci` with method `two-way-bootstrap`.

   Otherwise these fields are all `null`.
5. **Verdict.** `not-enough` unless `ci` exists and `decisive ≥ 10`. Then: `treatment` if `ci.low > 0.5`, `placebo` if `ci.high < 0.5`, otherwise `cant-tell`.
6. **itemsWon** counts the winners. `prediction` is present only when the trial has one: `{predicted, actual: itemsWon.treatment, of: n}`.
7. **Multiples.** `costMultiple = tc/pc` when both costs are present and > 0, otherwise `null`. `latencyMultiple` works the same way.
8. **Neither rate.** `neitherRate = neither/total`, or `0` when there are no votes.
9. **Usable share.** `usable` is `null` when `total = 0`. Otherwise, per arm, with `own` and `other` the decisive counts:
   - `low = (own + tie)/total`
   - `high = (own + tie + other)/total`
10. **Cost per usable answer.** `costPerUsable` is `null` when `usable` is null, either cost is missing, or `usable.treatment.high = 0` (every vote was "neither usable"; both arms share that upper bound). Otherwise, per arm:
    - `low = cost/usable.high`
    - `high = usable.low > 0 ? cost/usable.low : null`
11. **Blinding.** Go over every valid ballot's `guesses`. Skip null entries. `unsure` counts as unsure. Otherwise the guess is correct when it equals `mapping.treatment[i]`, and incorrect when it doesn't.
    - `named = correct + incorrect`
    - `index = (correct − incorrect)/(named + unsure)`, or `null` when there are no guesses
    - `accuracy = correct/named` and `accuracyCi = exactInterval(correct, named)`, both `null` when `named = 0`
    - `status`: `broken` if `accuracyCi.low > 0.5`; else `held` if `named + unsure ≥ 10`; else `too-few`
12. **Tells.** `tells = detectTells` over `{treatment: answers[side], placebo: answers[other side]}` per item.
13. **Warnings,** in this order:
    - `unblinded`: blinding is broken
    - `style-tells`: there are tells
    - `few-votes`: `decisive < 10`
    - `clustered`: `#valid ≥ 2`
    - `many-neither`: `total > 0` and `neitherRate ≥ 0.25`
    - `few-items`: `n < 5`

**Two-way bootstrap** (resamples items and voters together):

```
win[v][i] = outcome is treatment ? 1 : 0
dec[v][i] = outcome is treatment or placebo ? 1 : 0     (null outcomes count 0 in both)
V = #valid ballots
seed = parseInt(fingerprint[0..8], 16)                   // uint32; 1 if not a number
rand = mulberry32(seed)
rates = []
repeat 2000×:
  count = [0] × n
  repeat n×:  count[floor(rand() × n)] += 1             // n draws: items first
  t = d = 0
  repeat V×:                                             // then V draws: voters
    p = floor(rand() × V)
    for i in 0..n−1: t += count[i]·win[p][i];  d += count[i]·dec[p][i]
  if d > 0: rates.push(t/d)
if #rates < 1000: no bootstrap interval
sort rates ascending (numeric)
at(q) = rates[ clamp(floor(q × (#rates − 1)), 0, #rates − 1) ]   // q × … in doubles
interval = [at(0.025), at(0.975)]
```

Every resample uses exactly `n + V` draws, so 2000·(n + V) draws in total, even when `d = 0`. With 2000 rates the indices are 49 and 1949.

### Model judge

**`judgePrompt(question, first, second)`** joins these lines with `\n`:

1. A fixed three-line instruction
2. `""`
3. `<question>`, question, `</question>`
4. `""`
5. `<answer_1>`, first, `</answer_1>`
6. `""`
7. `<answer_2>`, second, `</answer_2>`
8. `""`
9. Two fixed reply-format lines

Answers are inserted verbatim, not escaped. The vectors hold the exact text.

**`parseJudgeReply(text)`:**

1. Uppercase the whole text with the full Unicode mapping.
2. Split it on `\r?\n`.
3. In each line, delete the characters `` * _ ` # > " ' “ ” ‘ ’ ( ) [ ] . ! ``, then trim the line and drop it if empty.
4. From the bottom up, the first line that wholly matches `^(?:(?:FINAL\s+)?(?:VERDICT|ANSWER|CHOICE|DECISION)\s*[:=-]?\s*)?(?:ANSWER\s*)?(1|2|BOTH|NEITHER)$` wins.
5. If no line does, look at the last line. When its matches of `\b(1|2|BOTH|NEITHER)\b` name exactly one distinct token, that token wins.
6. Otherwise the result is `null`.

Tokens map as `1`→`first`, `2`→`second`, `BOTH`→`both` and `NEITHER`→`neither`.

**`replyToChoice(reply, firstSide)`:** `both`→`tie` and `neither`→`neither`. `first` gives `firstSide` and `second` gives the other side. `null` stays `null`.

**`combineJudgeReadings(aFirst, bFirst)`:** for each index of `aFirst`, let `b = bFirst[i]`, with a missing entry counting as null. If either reading is null the item is `failed`. Equal readings are `consistent` and keep the choice. Otherwise the item is `inconsistent` and the choice is null.

**`judgeAgreement(trial, mapping, humans, judge)`:**

1. **Categories.** Map each outcome to `treatment`, `placebo` or `neutral` (tie or neither).
2. **Majorities.** Per item, count the categories over ballots whose `choices.length = n`, skipping nulls. The majority is the unique top category with count > 0. A tie for the top gives no majority.
3. **Pairs.** Keep the items where both the human and the judge majority exist.
4. **Results.**
   - `items` is the number of pairs and `agree` the number of equal pairs. `rate = agree/items`.
   - `kappa = (po − pe)/(1 − pe)` with `po = rate` and `pe = Σ_c (human share of c)·(judge share of c)`, summed in the order treatment, placebo, neutral. `kappa` is `null` when `pe ≥ 1`.
   - `voteRate` = the human votes on paired items that match the judge's category, divided by all human votes on paired items.
   - `rate`, `kappa` and `voteRate` are `null` when their denominator is 0.
5. **Status.** `too-few` if `items < 10`. Otherwise `trust` if `rate ≥ 0.8` and `kappa ≥ 0.6`, and `weak` in every other case, including `kappa = null`.

### Envelope

The trial lives in the first match of:

```
/(<script\b[^>]*\sid\s*=\s*(?:"sugarpill-trial"|'sugarpill-trial'|sugarpill-trial(?=[\s>]))[^>]*>)([\s\S]*?)(<\/script\s*>)/i
```

The `id` attribute must be exactly `sugarpill-trial`: `data-id="sugarpill-trial"` and `id="sugarpill-trial-v2"` don't match. The vectors pin both down.

- **`serializeTrial(trial)`** is `JSON.stringify(trial)`, then every `<` becomes `\u003c`, U+2028 becomes `\u2028` and U+2029 becomes `\u2029`.
  - The members keep **the order of the input object**, not canonical order. Read the vector's `trial` preserving member order.
  - `>` and `&` are not escaped. Go's `encoding/json` escapes `<`, `>`, `&`, U+2028 and U+2029 by default, so disable HTML escaping and escape only these three yourself.
- **`injectTrial(template, trial)`** replaces group 2 of the first match with `serializeTrial(trial)` (`null` for a blank envelope). Everything else stays byte for byte, and `$` sequences in the trial are not replacement patterns. A template without a match is an error.
- **`extractTrial(html)`** takes group 2 of the first match and trims it.
  - `""` or `null` gives no trial.
  - Otherwise the text is parsed as JSON. Invalid JSON → `The embedded trial is not valid JSON`.
  - Then the shape is validated (`parseTrial`, errors prefixed `Not a valid sugarpill trial:`). The fingerprint is **not** checked here.
  - No match is an error.

## Regenerating

```sh
node scripts/gen-vectors.mjs          # rewrite spec/vectors/*.json (and delete stale files)
node scripts/gen-vectors.mjs --check  # exit 1 if any file would change (for CI)
npx vitest run test/spec              # check the TypeScript core against the files
npx tsc --noEmit -p scripts           # type-check the generator
```

The generator ([`scripts/vectors/build.ts`](../scripts/vectors/build.ts)) is loaded through Vite's SSR module loader, so it runs against `src/core` without a build step.

- **Inputs are literals.** It never calls `sealTrial`, which draws random sides, ids, keys and IVs. Instead it seals with WebCrypto from fixed inputs exactly as `sealTrial` would. Random ballots come from `mulberry32` with fixed seeds.
- **Output is stable.** Running it twice produces identical files.
- **It guards against fragile vectors.** It refuses to write a tally vector where an item's e-value is within 1e-6 of 20, a CI bound is within 1e-9 of 0.5, or the blinding accuracy bound is within 1e-9 of 0.5. Such a vector's booleans would depend on the last bit of a float. It also checks that the tally vectors cover all three CI paths.

When the core changes on purpose, regenerate, review the diff of `spec/vectors/` like any other change, and commit both together. A diff in the vectors is a format or behaviour change that other implementations have to follow.
