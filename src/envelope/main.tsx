import '@cloudscape-design/global-styles/index.css';
import { applyMode, Mode } from '@cloudscape-design/global-styles';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { injectTrial, parseTrial, TRIAL_SCRIPT_ID } from '../core';
import type { Trial } from '../core';
import { App } from './app';
import './styles.css';

// Capture the untouched page source before anything renders. A new trial is
// this same file with a different JSON payload, so the envelope can copy itself.
const pristine = '<!doctype html>\n' + document.documentElement.outerHTML;

function blankTemplate(): string {
  try {
    return injectTrial(pristine, null);
  } catch {
    return pristine;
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

// Follow the system light/dark setting with Cloudscape's visual modes.
const dark = window.matchMedia?.('(prefers-color-scheme: dark)');
const syncMode = () => applyMode(dark?.matches ? Mode.Dark : Mode.Light);
syncMode();
dark?.addEventListener?.('change', syncMode);

const { trial, error } = readEmbedded();
const demo = !trial && !error && new URLSearchParams(location.search).has('demo');

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App embedded={trial} embeddedError={error} demo={demo} getBlankTemplate={blankTemplate} />
  </StrictMode>,
);
