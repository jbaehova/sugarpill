import type { Tell } from '../core';

/** What each feature tell means, phrased to follow "<n>% of X answers vs <m>% of Y answers …". */
const FEATURES: Record<string, [name: string, what: string]> = {
  formatting: ['Formatting', 'use lists, bold, headings, tables or code'],
  citations: ['Citations', 'cite sources ("[1]", "section 5.1", "according to …")'],
  links: ['Links', 'contain URLs'],
  'self-reference': ['Self-reference', 'talk about the AI itself or its documents'],
};

/** One plain line per tell, e.g. "Length: Acme answers are 3.1× longer (median 412 vs 133 chars)". */
export function describeTell(tell: Tell, treatmentLabel: string, placeboLabel: string): string {
  if (tell.code === 'length') {
    const treatmentLonger = tell.treatment >= tell.placebo;
    const [longer, a, b] = treatmentLonger
      ? [treatmentLabel, tell.treatment, tell.placebo]
      : [placeboLabel, tell.placebo, tell.treatment];
    const ratio = b > 0 ? `${(a / b).toFixed(1).replace(/\.0$/, '')}×` : 'much';
    return `Length: ${longer} answers are ${ratio} longer (median ${Math.round(a)} vs ${Math.round(b)} chars)`;
  }
  const [name, what] = FEATURES[tell.code] ?? [tell.code, 'differ'];
  return `${name}: ${pct(tell.treatment)} of ${treatmentLabel} answers vs ${pct(tell.placebo)} of ${placeboLabel} answers ${what}`;
}

/** The "Blinding risks" block printed by `seal`, or [] when the styles look alike. */
export function blindingRisksBlock(tells: Tell[], treatmentLabel: string, placeboLabel: string): string[] {
  if (tells.length === 0) return [];
  return [
    '⚠️  Blinding risks: voters may be able to tell which answer is which.',
    ...tells.map((t) => `  ${describeTell(t, treatmentLabel, placeboLabel)}`),
    '  Hint: make both sides look alike before sending: give an openai placebo the same style with --placebo-system "…", or trim the formatting from the answers.',
  ];
}

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}
