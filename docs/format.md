# Trial format, version 1

This page describes what a sugarpill envelope contains and how it is sealed, so other tools can read, write, and check trials. The reference implementation is in [`src/core`](../src/core). For other implementations, [`spec/README.md`](../spec/README.md) has test vectors to check against.

## Envelope

An envelope is a self-contained HTML file. The trial lives in one tag:

```html
<script id="sugarpill-trial" type="application/json">{ …trial JSON… }</script>
```

- The content is a `Trial` object as JSON, or `null` for a blank envelope.
- When the JSON is embedded, `<` is written as `\u003c`, and U+2028 and U+2029 are written as `\u2028` and `\u2029`. Answer text therefore cannot close the script tag. `JSON.parse` restores the original characters.
- Readers use the first `<script>` tag whose `id` is exactly `sugarpill-trial`.
- `sugarpill seal --json <file>` writes the same `Trial` object to a standalone file. `sugarpill tally` accepts either form.

### Built envelope

A released envelope is built from five parts, each found by its `id` (`ENVELOPE_IDS` in [`src/core/html.ts`](../src/core/html.ts)):

| Part | Element and `id` | Content |
|---|---|---|
| `csp` | `<meta id="sugarpill-csp" http-equiv="Content-Security-Policy" content="…">` | the Content-Security-Policy |
| `icon` | `<link id="sugarpill-icon" rel="icon" type="image/svg+xml" href="…">` | the page icon, a `data:` URI |
| `style` | `<style id="sugarpill-style">` | the app's stylesheet |
| `script` | `<script id="sugarpill-app" type="module">` | the app |
| `notices` | `<script id="sugarpill-notices" type="text/plain">` | third-party license notices, inert text (the same text as `THIRD_PARTY_NOTICES.md`) |

`buildEnvelopeHtml(parts, trial)` writes the whole file from these parts and the trial, always in this order, one element per line:

1. `<!doctype html>`, `<html lang="en">`, `<head>`
2. `<meta charset="utf-8">`
3. the CSP meta
4. the trial script
5. the viewport, `color-scheme` (`light`) and `generator` (`sugarpill`) metas, and `<title>sugarpill</title>`
6. the icon link
7. the style, the app script and the notices script
8. `</head>`, then a body with `<div id="app"></div>` and a `<noscript>` line

Attribute values escape `&` and `"`. The style, script and notices must not contain a closing tag of their element.

**Content-Security-Policy.** The CSP lets only the envelope's own script run, and blocks every network request:

```
default-src 'none'; script-src 'sha256-<hash>'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'
```

`<hash>` is the base64 SHA-256 of the app script's text. The CSP is a `<meta>` tag, so it applies from the moment the browser reads it: it comes right after the charset, before any script.

**Making new trials.** When an envelope starts, it reads its five parts from its own page by their ids and rebuilds a blank envelope with `buildEnvelopeHtml`. Sealing a new trial injects the trial into that rebuilt copy, never into a copy of the live page. So nothing a browser extension or a script added to the page ends up in the files it makes, and every envelope made from a release is byte for byte the same apart from the trial JSON. The CLI injects the trial into the blank envelope it bundles (or the file in `SUGARPILL_TEMPLATE`).

`isBuiltEnvelope(html)` is true only when the file is exactly `buildEnvelopeHtml` of its own parts and trial. Any added element or attribute makes it false. CR LF and lone CR are read as LF before comparing, as browsers do. Envelopes from releases before the built layout, and the dev server's page, are not built envelopes.

### Code hash

The code hash identifies the program inside an envelope. It is the same for a blank envelope and for every trial made from it, because trials only change the trial JSON.

```
envelopeCodeHash = lowercase hex SHA-256 of canonical JSON of
  { "format": "sugarpill-envelope-code", "version": 1, "script": S, "style": [ … ], "csp": [ … ] }
```

- `S` is the text of the first `<script type="module">` (an empty string when there is none).
- `style` holds the text of every `<style>` element, in document order.
- `csp` holds the `content` of every `<meta http-equiv="Content-Security-Policy">`, in document order.
- Newlines are normalized to LF first. Canonical JSON is the same as for the [fingerprint](#fingerprint).

The icon and the notices are not part of the code hash. `isBuiltEnvelope` still covers them, since it compares the whole file.

The hash is computed the same way for any file, including envelopes made before the built layout (their `csp` list is empty). Where to find it:

- The build writes it to `dist/envelope.code.txt`, and the website publishes it as `sugarpill-envelope.code.txt`.
- The envelope shows its first 8 characters in its footer, as "Code #…".
- `sugarpill verify` prints it.

### Verifying an envelope

`sugarpill verify <envelope.html> [--expect <hash>] [--json]` runs three checks:

| Check | Passes when |
|---|---|
| Trial | the trial's fingerprint matches its content, or the envelope is blank |
| Code | the code hash starts with `--expect` (the full hash, or its first 8 to 64 hex characters), or without `--expect`, equals the code hash of the blank envelope bundled with the CLI (or `SUGARPILL_TEMPLATE`) |
| Structure | `isBuiltEnvelope` is true |

Exit codes: 0 when all three pass, 3 when any fails, 1 when the file can't be read or is not an envelope, 2 for a usage error. `--json` prints `{ ok, codeHash, reference, checks }`. An envelope from an older release fails the Structure check, and its Code check fails against a newer CLI.

The checks show that the file holds sugarpill's code and nothing else, unchanged since it was built. Like the fingerprint, they don't show who made the file: anyone can build an envelope from sugarpill's source. Comparing the code hash with the one published for a release is what ties the file to that release.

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
| `source` | string, optional | short description set by the CLI: `cmd:<program name>`, `http`, `openai:<model>`, `openai-compatible:<model>` (a custom base URL) or `file:<file name>`; never contains URLs, full commands or credentials |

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

Two versions are accepted. Current envelopes write `SP2`, which adds the voter's blinding-check guesses. `SP1` codes from older envelopes have no guesses and are still counted.

```
ballot1 = "SP1." fp "." voter "." choices "." check
ballot2 = "SP2." fp "." voter "." choices "." guesses "." check
fp      = 6 lowercase hex characters           ; first 6 of the trial fingerprint
voter   = 4 characters from a-z and 2-7        ; random per voter
choices = 1 or more of "a" "b" "t" "n" "-"     ; one per item, in item order
guesses = 1 or more of "a" "b" "u" "-"         ; one per item, same length as choices
check   = 2 characters from 0-9 and a-z
```

| Choice character | Meaning |
|---|---|
| `a` | picked answer A (A is usable) |
| `b` | picked answer B (B is usable) |
| `t` | both fine (both are usable) |
| `n` | neither usable |
| `-` | skipped |

| Guess character | Meaning |
|---|---|
| `a` | guessed that the treatment's answer was A |
| `b` | guessed that the treatment's answer was B |
| `u` | can't tell |
| `-` | not asked |

Envelopes ask each voter for a guess on up to 5 randomly chosen items (`GUESS_ITEMS`), after all the votes. See [method.md](method.md#blinding-check) for how guesses are scored.

Choices and guesses refer to sides A and B, not to arms, so a ballot reveals nothing without the mapping.

**Checksum:** compute FNV-1a (32-bit, offset basis `0x811c9dc5`, prime `0x01000193`, over UTF-16 code units) of the body, which is everything before the last dot. For `SP2`, the body includes the guesses. Take that value modulo 1296, write it in base 36, and left-pad it with `0` to 2 characters.

Examples:

```
SP1.3f9a2c.k7xq.abbatbnaba.8i
SP2.3f9a2c.k7xq.abbatbnaba.-a-b-u--ba.j1
```

The second code picked A on items 1, 4, 8 and 10, B on items 2, 3, 6 and 9, both fine on item 5, and neither on item 7. Asked about items 2, 4, 6, 9 and 10, the voter guessed A, B, couldn't tell, B, and A.

**Parsing** finds every code in arbitrary text, such as a whole exported chat. Matching is case-insensitive, and fields are normalized to lowercase. After the 2-character checksum the code must end: the next character must not be a letter or digit, unless another code starting with `SP1.` or `SP2.` follows right there. So a code followed by a period still matches, and two codes glued together both count.

Codes are often damaged on their way back from voters. A code that doesn't match as it stands is **recovered** when exactly one reading of it passes the checksum:

- **Invisible characters** are ignored: zero-width space, non-joiner and joiner, word joiner and the invisible operators after it, BOM, soft hyphen, Mongolian vowel separator, and direction marks, embeddings and isolates.
- **Dash look-alikes** (U+2010 to U+2015, U+2212, U+FE58, U+FE63, U+FF0D) in the choices and guesses are read as `-` or as `--`, because smart punctuation often turns `--` into one dash. With up to 12 look-alikes in one code, every combination is tried. With more, or after 64 such searches in one parse, only the uniform readings are tried: every look-alike as `-`, every one as `--`, and long dashes (U+2014, U+2015, U+FE58) as `--` with short ones as `-`, and the other way round.
- **Breaks** inside the code are skipped: a line break with the spaces and `>` email quote marks around it, or a run of 1 to 3 spaces (tab, no-break space and ideographic space included). At most 6 breaks are skipped in one code, and two in a row (a blank line) end it.
- A damaged code is read over at most 480 characters.
- A reading counts only when its checksum matches and, for `SP2`, its guesses are as long as its choices. When there are several readings and the item count is known, only readings with that many choices count, because a wrong reading passes the checksum about once in 1,296 tries. If no reading or more than one different code is left, the code is not recovered.

A code is rejected for one of five reasons, checked in this order:

- `unreadable`: the text starts like a code (`SP1.` or `SP2.`, 6 hex characters, a dot, and up to 4 voter characters) but no code can be read from it, even with recovery. The reported text is the rest of that line, at most 60 characters.
- `malformed`: an `SP1` code with guesses, an `SP2` code without them, or guesses whose length differs from the choices
- `checksum`: the checksum doesn't match
- `other-trial`: `fp` doesn't match the trial
- `length`: the number of choices differs from the item count

`unreadable` codes are worth showing to people, since they usually mean a voter's code was cut or mangled. The envelope and the CLI ask for those voters to copy their code again.

When the same voter id appears more than once, the last occurrence is kept and the rest are counted as duplicates. A parsed `SP2` code becomes a ballot with `version: 2` and a `guesses` array, where `null` means not asked. A parsed `SP1` code has `version: 1` and no `guesses` field.

## Emoji line

Voters see an emoji line above their code. It is for people to read and share. Only the code is counted.

| Emoji | Meaning |
|---|---|
| 💊 | picked the treatment (your AI) |
| 🍬 | picked the sugar pill |
| ⬜ | both fine |
| ⬛ | neither usable |
| ▫️ | skipped |
| 🔒 | voted, but the trial is sealed until the creator reveals it (creator mode) |

Guesses are not shown in the emoji line.

## Versioning

Trials carry `format: "sugarpill"` and `version: 1`. Ballot codes start with `SP1.` or `SP2.`. `SP2` added guesses without changing the trial format, so both kinds are read for any version-1 trial. A change to canonical JSON or sealing will bump the trial version. A change to the ballot grammar will use a new ballot prefix. The code hash carries its own `version: 1` inside the hashed object, and a change to what it covers will bump that.
