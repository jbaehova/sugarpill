// Strings for the Create screen (making and sealing a new trial).
const fmtRatio = (x: number) => (x >= 10 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, ''));
const fmtPct = (x: number) => `${Math.round(x * 100)}%`;

export const en = {
  title: 'Make a trial',
  intro:
    'Put real questions in, with the answer your AI gave and the answer a cheap plain model gave. sugarpill shuffles and seals them into one file you can send to anyone.',
  tryDemo: 'Try a demo trial',

  // Sections
  trialSection: 'Trial',
  trialSectionDesc: 'Voters see the title before they start.',
  armsSection: 'The two AIs',
  armsSectionDesc: 'Names are hidden while people vote and shown when the answers are revealed.',
  settingsSection: 'Settings',
  itemsSection: 'Questions and answers',
  itemsSectionDesc:
    'Use real questions people asked, picked before you saw the answers. Empty rows are ignored.',

  // Fields
  fTitle: 'Title',
  fTitlePh: 'Helpdesk assistant vs. sugar pill',
  fTreatment: 'Real AI',
  fTreatmentDesc: 'The system you are testing.',
  fPlacebo: 'Sugar pill',
  fPlaceboDesc: 'A cheap plain model with no setup.',
  fLabel: 'Name',
  fCost: 'Cost per answer',
  fCostHint: 'Used to compare the cost of one usable answer.',
  optional: 'optional',
  fCurrency: 'Currency',
  fPrediction: 'Your prediction',
  fPredictionHint: (n: number) =>
    `On how many of the ${n} questions will the real AI win? Sealed with the trial and shown next to the result.`,
  fReveal: 'When do voters see which answer was which?',
  fRevealImmediate: 'Right after they vote',
  fRevealImmediateDesc: 'Each voter locks in their answers, then sees which AI wrote what.',
  fRevealCreator: 'Only after I reveal it',
  fRevealCreatorDesc: 'Results stay sealed until you enter a reveal code you get now.',
  fQuestion: 'Question',
  fTreatmentAnswer: 'Real AI answer',
  fPlaceboAnswer: 'Sugar pill answer',
  itemHeader: (i: number) => `Question ${i}`,
  addItem: 'Add question',
  removeItem: 'Remove',

  // Import
  importJson: 'Import JSON',
  importJsonHelp: 'An array of {"question", "treatment", "placebo"} objects. Imported rows are added after the filled ones.',
  importApply: 'Import',
  importBad: 'Could not read that JSON. Expected an array of {"question", "treatment", "placebo"} objects.',
  importDone: (n: number) => `Imported ${n} question${n === 1 ? '' : 's'}.`,

  // Validation
  needTitle: 'Give the trial a title.',
  needItems: 'Add at least 2 questions, each with both answers.',
  needAll: 'Fill in the question and both answers, or remove this question.',
  required: 'Required',
  badCost: 'Enter a number of 0 or more.',
  badPrediction: (n: number) => `Enter a whole number from 0 to ${n}.`,
  fixErrors: 'Fix the highlighted fields, then seal again.',

  // Planning: how big a preference this many questions can show
  planVoters: [5, 8, 12] as const,
  planHeader: (n: number, parts: { voters: number; share: string | null }[]) =>
    `With ${n} questions, a verdict needs at least this share of the decisive votes for one side: ` +
    parts.map((p) => `${p.voters} voters, ${p.share ?? 'out of reach'}`).join('; ') +
    '.',
  planBody:
    'Smaller preferences need more questions or voters. Trials work best with 10 to 30 real questions. These are lower bounds: votes by the same people on the same questions can need more.',

  // Blinding risks (tells)
  tellsHeader: 'Voters may be able to tell the two AIs apart',
  tellsIntro:
    'The answers differ in ways that can give away which AI wrote them. If voters recognize the real AI, the trial measures their expectations, not the answers.',
  tellsHint:
    'Consider editing the answers so they look alike, or ask the sugar pill to answer in the same style. The trial also asks voters to guess, so the result will show whether blinding held.',
  tellLength: (longer: string, shorter: string, ratio: number, a: number, b: number) =>
    `${longer} answers are ${fmtRatio(ratio)}× longer than ${shorter} answers (median ${a} vs ${b} characters).`,
  tellFormatting: (t: string, p: string, a: number, b: number) =>
    `Formatting (lists, bold, headings, tables): ${fmtPct(a)} of ${t} answers vs ${fmtPct(b)} of ${p} answers.`,
  tellCitations: (t: string, p: string, a: number, b: number) =>
    `Source references ("[1]", "section 5.1", "according to the handbook"): ${fmtPct(a)} of ${t} answers vs ${fmtPct(b)} of ${p} answers.`,
  tellLinks: (t: string, p: string, a: number, b: number) =>
    `Links: ${fmtPct(a)} of ${t} answers vs ${fmtPct(b)} of ${p} answers.`,
  tellSelfReference: (t: string, p: string, a: number, b: number) =>
    `Talking about itself or its documents ("as an AI", "in the documents I have"): ${fmtPct(a)} of ${t} answers vs ${fmtPct(b)} of ${p} answers.`,

  // Actions
  seal: 'Seal and download',
  sealing: 'Sealing…',
  defaultTreatment: 'Our AI',
  defaultPlacebo: 'Plain cheap model',

  // Sealed
  sealedTitle: 'Sealed',
  sealedSuccess: (name: string) => `Downloaded ${name}. Send that file to the people who will vote.`,
  sealedSummary: 'Trial file',
  kvFingerprint: 'Fingerprint',
  kvFile: 'File name',
  kvQuestions: 'Questions',
  kvReveal: 'Reveal',
  revealImmediateShort: 'Right after voting',
  revealCreatorShort: 'With your reveal code',
  downloadAgain: 'Download again',
  newDraft: 'Start over',
  sealedRevealCode: 'Reveal code',
  sealedRevealCodeDesc: 'Enter this in “Count votes” to open the results.',
  sealedRevealWarnHeader: 'Save this code now',
  sealedRevealWarn: 'It is not stored anywhere, not even in the file. Without it nobody can see the results.',
  sealedNoVoteHeader: 'Don’t vote on this one yourself',
  sealedNoVote:
    'You have seen the answers. Send the file to colleagues who know the work, then paste the ballots they send back into “Count votes” in the file.',
};
