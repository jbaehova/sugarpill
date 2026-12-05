import '@cloudscape-design/global-styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { buildEnvelopeHtml, envelopeCodeHash, ENVELOPE_IDS, injectTrial, parseTrial, TRIAL_SCRIPT_ID } from '../core';
import type { EnvelopeParts, Trial } from '../core';
import { App } from './app';
import './styles.css';
import { applyInkTheme } from './theme';

/**
 * The parts sugarpill built into this file, read before anything renders. A new trial is
 * rebuilt from these parts alone, so nothing a browser extension adds to the page (styles,
 * scripts, attributes) is ever copied into the files this envelope makes.
 */
function builtParts(): EnvelopeParts | null {
  const el = (id: string) => document.getElementById(id);
  const csp = el(ENVELOPE_IDS.csp)?.getAttribute('content');
  const icon = el(ENVELOPE_IDS.icon)?.getAttribute('href');
  const style = el(ENVELOPE_IDS.style)?.textContent;
  const script = el(ENVELOPE_IDS.script)?.textContent;
  const notices = el(ENVELOPE_IDS.notices)?.textContent;
  if (csp == null || icon == null || style == null || script == null || notices == null) return null;
  return { csp, icon, style, script, notices };
}

const parts = builtParts();
// The dev server serves envelope.html unbuilt: there are no parts, so copy the page as it is.
const template = parts ? buildEnvelopeHtml(parts) : '<!doctype html>\n' + document.documentElement.outerHTML;

function blankTemplate(): string {
  try {
    return injectTrial(template, null);
  } catch {
    return template;
  }
}

function readEmbedded(): { trial: Trial | null; error: string | null } {
  const el = document.getElementById(TRIAL_SCRIPT_ID);
  const text = (el?.textContent ?? '').trim();
  if (!text || text === 'null') return { trial: null, error: null };
  try {
    return { trial: parseTrial(JSON.parse(text)), error: null };
  } catch (e) {
    return { trial: null, error: e instanceof Error ? e.message : String(e) };
  }
}

// Always light, in black ink on white: the envelope does not follow the system's dark setting.
applyInkTheme();

const { trial, error } = readEmbedded();
const demo = !trial && !error && new URLSearchParams(location.search).has('demo');
const codeHash: Promise<string | null> = parts ? envelopeCodeHash(template).catch(() => null) : Promise.resolve(null);

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App embedded={trial} embeddedError={error} demo={demo} getBlankTemplate={blankTemplate} codeHash={codeHash} />
  </StrictMode>,
);
