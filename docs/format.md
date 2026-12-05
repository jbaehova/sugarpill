# Trial format, version 1

This page describes what a sugarpill envelope contains and how it is sealed, so other tools can read, write, and check trials. The reference implementation is in [`src/core`](../src/core).

## Envelope

An envelope is a self-contained HTML file. The trial lives in one tag:

```html
<script id="sugarpill-trial" type="application/json">{ …trial JSON… }</script>
```

- The content is a `Trial` object as JSON, or `null` for a blank envelope.
- When the JSON is embedded, `<` is written as `<`, and U+2028 and U+2029 are written as ` ` and ` `. Answer text therefore cannot close the script tag. `JSON.parse` restores the original characters.
- Readers use the first `<script>` tag whose `id` is `sugarpill-trial`.
- `sugarpill seal --json <file>` writes the same `Trial` object to a standalone file. `sugarpill tally` accepts either form.

## Trial object

| Field | Type | Notes |
|---|---|---|
| `format` | `"sugarpill"` | |
| `version` | `1` | |
| `id` | string | 12 random characters from `a-z2-7` |
| `title` | string | |
| `createdAt` | string | ISO 8601 timestamp |
| `treatment` | `ArmInfo` | the AI being tested |
| `placebo` | `ArmInfo` | the cheap plain model |
| `currency` | string | used for costs; default `"USD"` |
| `prediction` | integer, optional | the creator's prediction of how many items the treatment will win, from 0 to the item count |
| `reveal` | `"immediate"` or `"creator"` | see [Sealing](#sealing) |
| `items` | `TrialItem[]` | at least 2 |
| `sealed` | `SealedMapping` | the encrypted answer key |
| `fingerprint` | string | see [Fingerprint](#fingerprint) |

`ArmInfo`:

| Field | Type | Notes |
|---|---|---|
| `label` | string | shown after the reveal |
| `costPerAnswer` | number, optional | in `currency` |
| `medianLatencyMs` | number, optional | filled in by the CLI |
| `source` | string, optional | short description such as `openai:<model>` or `cmd`; never contains credentials |

`TrialItem`:

| Field | Type | Notes |
|---|---|---|
| `id` | string | `q1`, `q2`, … |
| `question` | string | |
| `answers` | `{ "A": string, "B": string }` | one answer from each arm, in sealed order |

The *mapping* (the secret) records, for each item index, which side holds the treatment answer:

```json
{ "treatment": ["B", "A", "A", "B"] }
```

## Sealing

- For each item, one cryptographically random bit decides whether the treatment answer goes in `A` or `B`.
- The mapping is serialized as JSON and encrypted with AES-256-GCM. The IV is 12 random bytes, and the additional authenticated data is the UTF-8 trial `id`, so a sealed mapping cannot be moved to another trial.
- All binary values are base64url without padding.

`SealedMapping`:

| Field | Present when | Notes |
|---|---|---|
| `alg` | always | `"AES-GCM"` |
| `kdf` | always | `"raw"` or `"PBKDF2"` |
| `key` | `kdf` is `"raw"` | the 32-byte AES key |
| `salt` | `kdf` is `"PBKDF2"` | 16 random bytes |
| `iterations` | `kdf` is `"PBKDF2"` | 200,000 |
| `iv` | always | 12 bytes |
| `data` | always | ciphertext and GCM tag |

**Immediate mode** (`reveal: "immediate"`, `kdf: "raw"`): the key is stored in the file, so voters can see which answer was which right after voting. This keeps the answer key out of plain view. It does not stop someone who reads the source.

**Creator mode** (`reveal: "creator"`, `kdf: "PBKDF2"`): sealing produces a reveal code of 12 random base32 characters, shown as `XXXX-XXXX-XXXX` (60 bits). The AES key is PBKDF2-SHA-256 of the normalized code with the stored salt and iteration count. The code is not stored anywhere in the trial.

Reveal codes are normalized before key derivation. The code is uppercased, `0`, `1`, and `8` are read as `O`, `I`, and `B`, and everything outside `A–Z` and `2–7` is removed. Case, spaces, and dashes therefore don't matter.

After decryption, the mapping must have one entry per item, and each entry must be `A` or `B`.

## Fingerprint

`fingerprint` is the lowercase hex SHA-256 of the canonical JSON of the trial without the `fingerprint` field.

Canonical JSON:

- object keys sorted with the default JavaScript string order (UTF-16 code units)
- members whose value is `undefined` dropped
- arrays kept in order
- no whitespace
- strings and numbers written as `JSON.stringify` writes them; non-finite numbers are rejected

The fingerprint covers everything else in the trial, including the prediction, costs, and sealed mapping. Envelopes recompute it on load and show a warning when it doesn't match.

The fingerprint shows that a file was changed. It does not prove who made the file, because anyone who edits a trial can compute a new fingerprint. What it does guarantee is that ballots for different versions of a trial never mix, and that people can compare the short fingerprint to confirm they received the same file.

Interfaces display the first 8 characters. Ballots carry the first 6.

## Ballot code

```
ballot  = "SP1." fp "." voter "." choices "." check
fp      = 6 lowercase hex characters           ; first 6 of the trial fingerprint
voter   = 4 characters from a-z and 2-7        ; random per voter
choices = 1 or more of "a" "b" "t" "n" "-"     ; one per item, in item order
check   = 2 characters from 0-9 and a-z
```

| Choice character | Meaning |
|---|---|
| `a` | picked answer A |
| `b` | picked answer B |
| `t` | about the same |
| `n` | neither usable |
| `-` | skipped |

Choices refer to sides A and B, not to arms, so a ballot reveals nothing without the mapping.

**Checksum:** compute FNV-1a (32-bit, offset basis `0x811c9dc5`, prime `0x01000193`, over UTF-16 code units) of the body, which is everything before the last dot. Take that value modulo 1296, write it in base 36, and left-pad it with `0` to 2 characters.

Example: `SP1.3f9a2c.k7xq.abbatbnaba.8i`

**Parsing** finds every match in arbitrary text, such as a whole exported chat. Matching is case-insensitive: the prefix is normalized to `SP1` and the rest to lowercase. A code is rejected for one of three reasons:

- `checksum`: the checksum doesn't match
- `other-trial`: `fp` doesn't match the trial
- `length`: the number of choices differs from the item count

When the same voter id appears more than once, the last occurrence is kept and the rest are counted as duplicates.

## Emoji line

Voters see an emoji line above their code. It is for people to read and share. Only the code is counted.

| Emoji | Meaning |
|---|---|
| 💊 | picked the treatment (your AI) |
| 🍬 | picked the sugar pill |
| ⬜ | about the same |
| ⬛ | neither usable |
| ▫️ | skipped |
| 🔒 | voted, but the trial is sealed until the creator reveals it (creator mode) |

## Versioning

Trials carry `format: "sugarpill"` and `version: 1`. Ballot codes start with `SP1.`. Any change to canonical JSON, sealing, or the ballot grammar will bump both.
