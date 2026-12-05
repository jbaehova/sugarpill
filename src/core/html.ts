import type { Trial } from './types';

/** id of the <script type="application/json"> tag that carries the trial inside an envelope. */
export const TRIAL_SCRIPT_ID = 'sugarpill-trial';

/**
 * Replace the content of <script id="sugarpill-trial" type="application/json">…</script>
 * in an envelope HTML with the trial JSON (or `null` for a blank envelope).
 * `<` is escaped as < so answer text can never close the script tag.
 * Throws if the template has no such tag.
 */
export function injectTrial(templateHtml: string, trial: Trial | null): string {
  throw new Error('not implemented');
}

/** Read the trial embedded in an envelope HTML string. Returns null for a blank envelope. Throws if malformed. */
export function extractTrial(html: string): Trial | null {
  throw new Error('not implemented');
}
