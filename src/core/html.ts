import { parseTrial } from './seal';
import type { Trial } from './types';

/** id of the <script type="application/json"> tag that carries the trial inside an envelope. */
export const TRIAL_SCRIPT_ID = 'sugarpill-trial';

/** The script tag whose id attribute is exactly "sugarpill-trial" (not data-id, not sugarpill-trial-v2). */
const TRIAL_TAG_RE =
  /(<script\b[^>]*\sid\s*=\s*(?:"sugarpill-trial"|'sugarpill-trial'|sugarpill-trial(?=[\s>]))[^>]*>)([\s\S]*?)(<\/script\s*>)/i;

/**
 * Replace the content of <script id="sugarpill-trial" type="application/json">…</script>
 * in an envelope HTML with the trial JSON (or `null` for a blank envelope).
 * `<` is escaped as < so answer text can never close the script tag.
 * Throws if the template has no such tag.
 */
export function injectTrial(templateHtml: string, trial: Trial | null): string {
  if (!TRIAL_TAG_RE.test(templateHtml)) {
    throw new Error(`Envelope template has no <script id="${TRIAL_SCRIPT_ID}"> tag`);
  }
  const json = serializeTrial(trial);
  // A function replacement keeps "$&"-style sequences in answers literal.
  return templateHtml.replace(TRIAL_TAG_RE, (_m, open: string, _old: string, close: string) => open + json + close);
}

/** Read the trial embedded in an envelope HTML string. Returns null for a blank envelope. Throws if malformed. */
export function extractTrial(html: string): Trial | null {
  const match = TRIAL_TAG_RE.exec(html);
  if (!match) throw new Error(`No <script id="${TRIAL_SCRIPT_ID}"> tag found; is this a sugarpill envelope?`);
  return parseEmbeddedTrial(match[2]!);
}

/** Parse the text content of the trial script tag (as found in the DOM). */
export function parseEmbeddedTrial(text: string): Trial | null {
  const content = text.trim();
  if (content === '' || content === 'null') return null;
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    throw new Error('The embedded trial is not valid JSON');
  }
  return value === null ? null : parseTrial(value);
}

/** JSON for embedding inside a <script> tag. */
export function serializeTrial(trial: Trial | null): string {
  return JSON.stringify(trial)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
