// Strings for the Count votes (tally) screen. Accessed as t.tally.*.
import type { TellCode, Verdict, WarningCode } from '../../core';

/** Arguments for verdict sub-lines. */
export interface VerdictArgs {
  /** Treatment (real AI) label. */
  T: string;
  /** Placebo (sugar pill) label. */
  P: string;
  /** Decisive votes so far. */
  have: number;
  /** Decisive votes needed for a verdict. */
  need: number;
}

export const en = {
  // Input
  title: 'Count votes',
  help: 'Paste everything people sent back. Whole chat logs are fine: only ballot codes are read.',
  ballotsLabel: 'Ballots',
  ballotsHint: 'Each ballot is a line starting with SP1. or SP2. Duplicates and other trials are skipped.',
  placeholder: 'Paste ballots or a whole chat here…\nSP2.3f9a2c.k7xq.abtnab.a-u---.x4',
  revealCode: 'Reveal code',
  revealCodeHelp: 'This trial is sealed. Enter the code the creator saved when sealing it.',
  count: 'Count',
  wrongCode: 'That reveal code does not open this trial.',
  needCode: 'Enter the reveal code you got when you sealed this trial.',
  noBallots: 'No ballot codes for this trial were found in the text.',
  rejected: (n: number) => `${n} code(s) rejected`,
  duplicates: (n: number) => `${n} duplicate(s) ignored`,

  info: 'Info',

  // Verdict
  verdictTitle: 'Verdict',
  verdictHead: {
    treatment: (T: string) => `${T} beats the sugar pill`,
    placebo: (_T: string) => 'The sugar pill wins',
    'cant-tell': (_T: string) => 'Can’t tell them apart',
    'not-enough': (_T: string) => 'Not enough votes yet',
  } satisfies Record<Verdict, (T: string) => string>,
  verdictSub: {
    treatment: (a: VerdictArgs) => `Voters preferred ${a.T} over ${a.P} by more than chance would explain.`,
    placebo: (a: VerdictArgs) => `Voters preferred the cheap plain model (${a.P}) by more than chance would explain.`,
    'cant-tell': (_a: VerdictArgs) => 'The difference is within what chance alone could produce.',
    'not-enough': (a: VerdictArgs) => `A verdict needs at least ${a.need} decisive votes; there are ${a.have}.`,
  } satisfies Record<Verdict, (a: VerdictArgs) => string>,
  effect: 'Effect',
  effectHelp: 'Share of decisive votes that went to the real AI, minus 50%. 0 means no preference.',
  range: '95% range',
  rangeValue: (lo: string, hi: string) => `${lo} to ${hi}`,
  method: {
    anytime: 'anytime-valid: stays correct however often you count',
    'two-way-bootstrap': 'resampling questions and voters',
  } satisfies Record<'anytime' | 'two-way-bootstrap', string>,
  pValue: 'p-value',
  pValueHelp: 'Anytime-valid: you can count as often as you like without inflating it.',
  chartLabel: 'Real AI share of decisive votes, with its 95% range',
  chartCategory: 'Decisive votes',
  chartNoDiff: '50% = no difference',
  chartLow: '95% range, low end',
  chartHigh: '95% range, high end',

  // Vote counts
  votesTitle: 'Votes',
  ballots: 'Ballots',
  decisive: 'Decisive votes',
  bothFine: 'Both fine',
  neither: 'Neither usable',

  // Usable answers and cost
  usableTitle: 'Usable answers',
  usableHelp:
    'Picking an answer counts it as usable, "both fine" counts both and "neither usable" counts neither. The answer that lost a pick may or may not be usable, so each share is a range.',
  costPerUsableTitle: 'Cost per usable answer',
  costPerUsableHeadline: (T: string, tCost: string, P: string, pCost: string) =>
    `1 usable answer costs ${tCost} with ${T} vs ${pCost} with ${P}`,
  orMore: (x: string) => `${x} or more`,
  usableShare: (range: string) => `${range} of answers usable`,
  costMultiple: (x: string) => `${x}× the price per answer of the sugar pill`,
  latencyMultiple: (x: string) => `${x}× the response time of the sugar pill`,
  priceLabel: 'Price per answer',
  latencyLabel: 'Response time',
  predictionLabel: 'Prediction',
  predicted: (p: number, n: number, a: number) => `Creator predicted ${p} of ${n} wins · actual ${a}`,

  // Blinding
  blindingTitle: 'Blinding check',
  blindingHelp:
    'After voting, each voter guessed which answer came from the real AI on a few questions. If they can tell, their picks may reflect expectations rather than quality.',
  blindingStatus: {
    broken: 'Blinding broken',
    held: 'Blinding held',
    'too-few': 'Blinding unclear: too few guesses',
  } satisfies Record<'broken' | 'held' | 'too-few', string>,
  blindingMeaning: {
    broken: (T: string) =>
      `Voters guessed which answer came from ${T} more often than chance. Treat the verdict with caution.`,
    held: (_T: string) => 'Voters could not reliably tell which answer was which.',
    'too-few': (_T: string) => 'Not enough guesses to judge whether voters could tell the answers apart.',
  } satisfies Record<'broken' | 'held' | 'too-few', (T: string) => string>,
  guessedRight: 'Guessed right',
  guessedRightValue: (c: number, n: number, p: string) => `${c} of ${n} (${p})`,
  blindingIndex: 'Blinding index',
  blindingIndexHelp: '0 = voters could not tell, 1 = they always knew, below 0 = they guessed the opposite.',
  guesses: 'Guesses',
  guessesValue: (named: number, unsure: number, need: number) =>
    `${named} named · ${unsure} unsure (judged from ${need})`,
  noGuesses: 'No guesses yet. Ballots from older envelopes (SP1.) carry no guesses.',

  // Style tells
  tellsTitle: 'Style differences can give the answers away',
  tellsNone: 'No obvious style differences between the two systems’ answers.',
  tellsHint: 'Voters may recognize the real AI by its style. Consider asking the sugar pill to answer in the same format.',
  tellLength: (T: string, ratio: string, longer: boolean, tLen: number, pLen: number) =>
    `Length: ${T} answers are ${ratio}× ${longer ? 'longer' : 'shorter'} (median ${tLen} vs ${pLen} characters)`,
  tellName: {
    length: 'Length',
    formatting: 'Formatting (lists, bold, headings, tables)',
    citations: 'Source references ("[1]", "section 5.1")',
    links: 'Links',
    'self-reference': 'Talks about itself or its documents',
  } satisfies Record<TellCode, string>,
  tellShares: (name: string, tShare: string, T: string, pShare: string, P: string) =>
    `${name}: ${tShare} of ${T} answers vs ${pShare} of ${P}`,

  // Warnings
  warningsTitle: 'Notes',
  warnings: {
    unblinded:
      'Voters could often tell which answer came from which system, so their picks may reflect expectations rather than quality.',
    'style-tells': 'The two systems answer in noticeably different styles, which can give them away.',
    'few-votes': 'Few decisive votes: a few more ballots can change the result a lot.',
    clustered:
      'Several people judged the same questions. The range also resamples questions and voters and keeps the wider result.',
    'many-neither': 'Many votes said neither answer was usable.',
    'few-items': 'Fewer than 5 questions: this says little about the system in general.',
  } satisfies Record<WarningCode, string>,

  // Per question
  itemsTitle: 'Question by question',
  colQuestion: 'Question',
  colWinner: 'Winner',
  tooClose: 'Too close',
  leans: (who: string) => `leans ${who}`,
  noVotes: 'No votes',

  // Share
  shareTitle: 'Share',
  shareHelp: 'A plain-text summary you can paste into chat or email.',
  shareHeading: (title: string) => `🍬 sugarpill result: "${title}"`,
  shareVerdict: 'Verdict',
  shareBallots: (n: number) => `${n} ballots`,
  shareEffect: (eff: string, range: string, method: string) => `Effect: ${eff} (95% range ${range}, ${method})`,
  shareMethod: {
    anytime: 'anytime-valid',
    'two-way-bootstrap': 'resampling questions and voters',
  } satisfies Record<'anytime' | 'two-way-bootstrap', string>,
  shareUsable: (t: string, p: string) => `Usable answers: 💊 ${t} · 🍬 ${p}`,
  shareCostPerUsable: (t: string, p: string) => `1 usable answer: 💊 ${t} · 🍬 ${p}`,
  shareBlinding: (status: string, detail: string) => `🙈 ${status}${detail ? ` (${detail})` : ''}`,
  shareGuessed: (p: string) => `voters guessed right ${p}`,
  shareItems: 'Per question',
  shareItemsLegend: '(▫️ = too close)',
  sharePred: (p: number, n: number, a: number) => `Predicted ${p}/${n} wins · actual ${a}`,
  shareFooter: 'Run your own blind trial: sugarpill',
  copyShare: 'Copy summary',
};
