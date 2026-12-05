// Strings for the Count votes (tally) screen. Accessed as t.tally.*.
import type { BlindingStatus, ConfidenceInterval, TellCode, Verdict, WarningCode } from '../../core';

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
  /** Share of decisive votes one side needs for a verdict now, e.g. "71%"; null when none would do. */
  threshold: string | null;
  /** The real AI's share of decisive votes, e.g. "62%"; null when there are none. */
  share: string | null;
  /** The "similar" margin in points, e.g. 10. */
  margin: number;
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
  unreadable: (n: number) =>
    `${n} line${n === 1 ? '' : 's'} look${n === 1 ? 's' : ''} like a ballot but could not be read. Ask ${n === 1 ? 'that voter' : 'those voters'} to copy the code again.`,
  duplicates: (n: number) => `${n} duplicate(s) ignored`,

  info: 'Info',

  // Verdict
  verdictTitle: 'Verdict',
  verdictHead: {
    treatment: (T: string) => `${T} beats the sugar pill`,
    placebo: (_T: string) => 'The sugar pill wins',
    similar: (_T: string) => 'About the same',
    'cant-tell': (_T: string) => 'Can’t tell yet',
    'not-enough': (_T: string) => 'Not enough votes yet',
  } satisfies Record<Verdict, (T: string) => string>,
  verdictSub: {
    treatment: (a: VerdictArgs) => `Voters preferred ${a.T} over ${a.P} by more than chance would explain.`,
    placebo: (a: VerdictArgs) => `Voters preferred the cheap plain model (${a.P}) by more than chance would explain.`,
    similar: (a: VerdictArgs) =>
      `${a.T} and ${a.P} got about the same share of the decisive votes: any preference is smaller than ${a.margin} points either way.`,
    'cant-tell': (a: VerdictArgs) =>
      (a.threshold
        ? `With ${a.have} decisive votes, one side needs at least ${a.threshold} of them for a verdict${a.share ? `; ${a.T} got ${a.share}` : ''}. `
        : '') +
      'This is not evidence that the two are equal: more ballots or more questions can settle it.',
    'not-enough': (a: VerdictArgs) => `A verdict needs at least ${a.need} decisive votes; there are ${a.have}.`,
  } satisfies Record<Verdict, (a: VerdictArgs) => string>,
  effect: 'Effect',
  effectHelp: 'Share of decisive votes that went to the real AI, minus 50%. 0 means no preference.',
  range: '95% range',
  rangeValue: (lo: string, hi: string) => `${lo} to ${hi}`,
  method: {
    anytime: 'anytime-valid: stays correct however often you count',
    exact: 'exact: valid when counted once',
    'two-way-bootstrap': 'resampling questions and voters',
  } satisfies Record<ConfidenceInterval['method'], string>,
  pValue: 'p-value',
  pValueHelp: 'Anytime-valid: you can count as often as you like without inflating it.',
  shareOfDecisive: (T: string, share: string, lo: string, hi: string) =>
    `${T} got ${share} of the decisive votes (95% range ${lo} to ${hi})`,
  chartNoDiff: '50%: no difference',
  decisiveLine: (decisive: number, total: number, share: string) =>
    `${decisive} of ${total} votes picked a side (${share}). The rest said both are fine or neither is usable, and do not count toward the verdict.`,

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
  predicted: (p: number, n: number, a: number) => `Creator predicted ${p} of ${n} wins, actual ${a}`,
  predictedEarly: (p: number, n: number, need: number) =>
    `Creator predicted ${p} of ${n} wins. The actual count shows once there are ${need} decisive votes.`,
  tooEarly: (need: number) => `Too early: shown once there are ${need} decisive votes.`,
  tooEarlyShort: 'Too early',

  // Blinding
  blindingTitle: 'Blinding check',
  blindingHelp:
    'After voting, each voter guessed which answer came from the real AI on a few questions. If they can tell, their picks may reflect expectations rather than quality.',
  blindingStatus: {
    broken: 'Blinding broken',
    held: 'Blinding held',
    unclear: 'Blinding unclear',
    'too-few': 'Too few guesses to check the blind',
  } satisfies Record<BlindingStatus, string>,
  blindingMeaning: {
    broken: (T: string) =>
      `Voters guessed which answer came from ${T} more often than chance. Treat the verdict with caution.`,
    held: (_T: string) => 'Voters could not reliably tell which answer was which.',
    unclear: (_T: string) =>
      'There is no clear sign that voters could tell the answers apart, but not enough guesses yet to show that the blind held. More ballots will settle it.',
    'too-few': (_T: string) => 'Not enough guesses to judge whether voters could tell the answers apart.',
  } satisfies Record<BlindingStatus, (T: string) => string>,
  guessedRight: 'Guessed right',
  guessedRightValue: (c: number, n: number, p: string) => `${c} of ${n} (${p})`,
  blindingIndex: 'Blinding index',
  blindingIndexHelp: '0 = voters could not tell, 1 = they always knew, below 0 = they guessed the opposite.',
  guesses: 'Guesses',
  guessesValue: (named: number, unsure: number, need: number) =>
    `${named} named, ${unsure} unsure (judged from ${need})`,
  noGuesses: 'No guesses yet. Ballots from older envelopes (SP1.) carry no guesses.',
  followsPick: 'Guess matched own pick',
  followsPickHelp:
    'How often a voter named the answer they had picked as the real AI. A high share means guesses may follow quality rather than style.',
  followsPickValue: (matched: number, of: number, p: string) => `${matched} of ${of} (${p})`,
  byQuality: (T: string, matched: number, of: number) =>
    `Correct guesses may come from voters assuming the better answer was ${T}, not from recognizing its style: on ${matched} of ${of} guesses, voters named the answer they had picked.`,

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
    exact: 'exact, counted once',
    'two-way-bootstrap': 'resampling questions and voters',
  } satisfies Record<ConfidenceInterval['method'], string>,
  shareDecisive: (decisive: number, total: number) => `${decisive} of ${total} votes picked a side`,
  shareCostEarly: '1 usable answer: too early to say',
  shareUsable: (t: string, p: string) => `Usable answers: 💊 ${t} · 🍬 ${p}`,
  shareCostPerUsable: (t: string, p: string) => `1 usable answer: 💊 ${t} · 🍬 ${p}`,
  shareBlinding: (status: string, detail: string) => `🙈 ${status}${detail ? ` (${detail})` : ''}`,
  shareGuessed: (p: string) => `voters guessed right ${p}`,
  shareItems: 'Per question',
  shareItemsLegend: '(▫️ = too close)',
  sharePred: (p: number, n: number, a: number) => `Predicted ${p}/${n} wins · actual ${a}`,
  sharePredEarly: (p: number, n: number) => `Predicted ${p}/${n} wins · actual: too early`,
  shareFooter: 'Run your own blind trial: sugarpill',
  copyShare: 'Copy summary',
};
