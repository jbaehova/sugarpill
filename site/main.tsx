import '@cloudscape-design/global-styles/index.css';
import { applyMode, Mode } from '@cloudscape-design/global-styles';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Landing } from './Landing';
import './site.css';

// Follow the system light/dark setting, like the envelope does.
const dark = window.matchMedia?.('(prefers-color-scheme: dark)');
const syncMode = () => applyMode(dark?.matches ? Mode.Dark : Mode.Light);
syncMode();
dark?.addEventListener?.('change', syncMode);

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <Landing demo={__DEMO__} />
  </StrictMode>,
);
