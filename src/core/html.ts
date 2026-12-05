import { parseTrial } from './seal';
import type { Trial } from './types';
import { canonicalJson, sha256Hex } from './util';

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

// ---------------------------------------------------------------- envelope structure and code hash

/**
 * The parts of an envelope that sugarpill builds. Everything else in the file is fixed markup
 * (see buildEnvelopeHtml), so an envelope can rebuild itself from these parts alone: that is how
 * a new trial is made without copying anything a browser extension added to the page.
 */
export interface EnvelopeParts {
  /** Content of the Content-Security-Policy meta tag. */
  csp: string;
  /** href of the page icon (a data: URI). */
  icon: string;
  /** The app's stylesheet. */
  style: string;
  /** The app's module script. */
  script: string;
  /** Third-party license notices (inert text). */
  notices: string;
}

/** id attributes of the built parts in an envelope. */
export const ENVELOPE_IDS = {
  csp: 'sugarpill-csp',
  icon: 'sugarpill-icon',
  style: 'sugarpill-style',
  script: 'sugarpill-app',
  notices: 'sugarpill-notices',
} as const;

/** The Content-Security-Policy every built envelope carries: only its own script runs, nothing is fetched. */
export function envelopeCsp(scriptSha256Base64: string): string {
  return [
    "default-src 'none'",
    `script-src 'sha256-${scriptSha256Base64}'`,
    "style-src 'unsafe-inline'",
    'img-src data: blob:',
    'font-src data:',
    "connect-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

const attr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const unattr = (value: string) => value.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/**
 * The whole envelope file from its parts. Built envelopes are exactly this string (with the
 * trial injected), and every new trial an envelope makes is rebuilt from the same parts, so
 * all generations of a release are byte-identical apart from the trial JSON.
 */
export function buildEnvelopeHtml(parts: EnvelopeParts, trial: Trial | null = null): string {
  return assembleEnvelope(parts, serializeTrial(trial));
}

function assembleEnvelope(parts: EnvelopeParts, trialJson: string): string {
  for (const [name, text] of [
    ['style', parts.style],
    ['script', parts.script],
    ['notices', parts.notices],
  ] as const) {
    if (new RegExp(`</${name === 'style' ? 'style' : 'script'}`, 'i').test(text)) {
      throw new Error(`Envelope ${name} must not contain a closing tag`);
    }
  }
  const id = ENVELOPE_IDS;
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<meta id="${id.csp}" http-equiv="Content-Security-Policy" content="${attr(parts.csp)}">`,
    `<script id="${TRIAL_SCRIPT_ID}" type="application/json">${trialJson}</script>`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light">',
    '<meta name="generator" content="sugarpill">',
    '<title>sugarpill</title>',
    `<link id="${id.icon}" rel="icon" type="image/svg+xml" href="${attr(parts.icon)}">`,
    `<style id="${id.style}">${parts.style}</style>`,
    `<script id="${id.script}" type="module">${parts.script}</script>`,
    `<script id="${id.notices}" type="text/plain">${parts.notices}</script>`,
    '</head>',
    '<body>',
    '<div id="app"></div>',
    '<noscript>This sugarpill trial needs JavaScript to run.</noscript>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/** Browsers read CR LF and lone CR as LF; hashing and comparing do the same. */
const normalizeNewlines = (html: string) => html.replace(/\r\n?/g, '\n');

interface RawElement {
  tag: 'script' | 'style';
  attrs: string;
  text: string;
}

/**
 * Raw-text elements (script, style) in document order, plus the markup outside them.
 * Scanning past each element's text means a "<style" inside a script is never mistaken for a tag.
 */
function scan(html: string): { elements: RawElement[]; markup: string } {
  const elements: RawElement[] = [];
  const re = /<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi;
  let markup = '';
  let last = 0;
  for (const m of html.matchAll(re)) {
    markup += html.slice(last, m.index) + `<${m[1]}${m[2]}></${m[1]}>`;
    last = m.index! + m[0].length;
    elements.push({ tag: m[1]!.toLowerCase() as RawElement['tag'], attrs: m[2]!, text: m[3]! });
  }
  markup += html.slice(last);
  return { elements, markup };
}

const attrOf = (attrs: string, name: string): string | undefined => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+))`, 'i').exec(attrs);
  return m ? unattr(m[1] ?? m[2] ?? m[3] ?? '') : undefined;
};

/** Every start tag of `tag` in markup, as its attribute string. */
const startTags = (markup: string, tag: string) =>
  [...markup.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, 'gi'))].map((m) => m[1]!);

/**
 * The parts of a built envelope, found by their ids. null when the file was not built this way
 * (envelopes from releases before the code hash, or a dev build).
 */
export function readEnvelopeParts(html: string): EnvelopeParts | null {
  const { elements, markup } = scan(normalizeNewlines(html));
  const byId = (tag: RawElement['tag'], id: string) => elements.find((e) => e.tag === tag && attrOf(e.attrs, 'id') === id);
  const style = byId('style', ENVELOPE_IDS.style);
  const script = byId('script', ENVELOPE_IDS.script);
  const notices = byId('script', ENVELOPE_IDS.notices);
  const csp = startTags(markup, 'meta').find((a) => attrOf(a, 'id') === ENVELOPE_IDS.csp);
  const icon = startTags(markup, 'link').find((a) => attrOf(a, 'id') === ENVELOPE_IDS.icon);
  if (!style || !script || !notices || csp === undefined || icon === undefined) return null;
  const cspContent = attrOf(csp, 'content');
  const iconHref = attrOf(icon, 'href');
  if (cspContent === undefined || iconHref === undefined) return null;
  return { csp: cspContent, icon: iconHref, style: style.text, script: script.text, notices: notices.text };
}

/**
 * True when the file is exactly a built envelope: its parts, the fixed markup around them, and a
 * trial. Anything added to the file (another script, a style, an attribute) makes this false.
 */
export function isBuiltEnvelope(html: string): boolean {
  const text = normalizeNewlines(html);
  const parts = readEnvelopeParts(text);
  const trial = TRIAL_TAG_RE.exec(text);
  if (!parts || !trial) return false;
  try {
    return assembleEnvelope(parts, trial[2]!) === text;
  } catch {
    return false;
  }
}

/**
 * SHA-256 (lowercase hex) of the code in an envelope: its module script, its stylesheet(s) and
 * its Content-Security-Policy. The same for a blank envelope and for every trial made from it,
 * since trials only change the trial JSON. Works on any envelope, including ones built before
 * envelopes had ids (then the CSP is empty).
 */
export async function envelopeCodeHash(html: string): Promise<string> {
  const { elements, markup } = scan(normalizeNewlines(html));
  const script = elements.find((e) => e.tag === 'script' && attrOf(e.attrs, 'type')?.toLowerCase() === 'module');
  const style = elements.filter((e) => e.tag === 'style').map((e) => e.text);
  const csp = startTags(markup, 'meta')
    .filter((a) => attrOf(a, 'http-equiv')?.toLowerCase() === 'content-security-policy')
    .map((a) => attrOf(a, 'content') ?? '');
  return sha256Hex(
    canonicalJson({ format: 'sugarpill-envelope-code', version: 1, script: script?.text ?? '', style, csp }),
  );
}
