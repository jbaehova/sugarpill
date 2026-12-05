// Shared strings used by the app shell and several screens.
export const en = {
  brand: 'sugarpill',
  tagline: 'Does your AI beat a sugar pill?',
  navVote: 'Vote',
  navTally: 'Count votes',
  navCreate: 'Make your own',
  tamper:
    'This file was changed after it was sealed. Its fingerprint does not match its content, so do not trust votes or results from it.',
  badTrial: (msg: string) => `This file holds a trial that could not be read: ${msg}`,
  fingerprint: 'Trial',
  fingerprintHelp: 'The fingerprint changes if anyone edits the trial. Ballots carry part of it.',
  demoBadge: 'demo',
  footer: 'Everything runs in this file. Nothing is uploaded.',
  loading: 'Loading…',
  /** Arm names used when talking about the two sides in general. */
  realAi: 'Real AI',
  sugarPill: 'Sugar pill',
  /** Unit for percentage-point effects: "+6 pts". */
  ptsUnit: ' pts',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Copy failed. Select the text and copy it yourself.',
};
