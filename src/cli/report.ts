import { MIN_DECISIVE_VOTES } from '../core';
import type { Trial, TrialResult, WarningCode } from '../core';

export interface ParseNotes {
  rejected: { raw: string; reason: string }[];
  duplicates: number;
}

/** Human-readable tally report for the terminal. */
export function formatReport(trial: Trial, r: TrialResult, notes: ParseNotes): string {
  const T = trial.treatment.label;
  const P = trial.placebo.label;
  const pill = /^sugar ?pill$/i.test(P.trim()) ? 'the sugar pill' : `the sugar pill (${P})`;
  const lines: string[] = [];

  lines.push(`💊🍬 sugarpill · ${trial.title} · ${trial.fingerprint.slice(0, 8)}`);
  lines.push('');
  const [headline, sub] = verdictText(r, T, pill);
  lines.push(headline);
  lines.push(`   ${sub}`);
  lines.push('');

  const rows: [string, string][] = [];
  if (r.winRate !== null && r.effectPts !== null) {
    const sign = r.effectPts > 0 ? '+' : r.effectPts < 0 ? '−' : '±';
    rows.push(['Effect', `${sign}${Math.abs(r.effectPts).toFixed(1)} pts   ${T} picked in ${pct(r.winRate)} of decisive votes`]);
  }
  if (r.ci) {
    const method = r.ci.method === 'cluster-bootstrap' ? 'resampling questions' : 'exact binomial';
    rows.push(['95% CI', `${pct(r.ci.low)} – ${pct(r.ci.high)}   (${method}; 50% = no difference)`]);
  }
  rows.push([
    'Votes',
    `${r.votes.total} from ${r.ballots} ballot${r.ballots === 1 ? '' : 's'} · ${r.decisive} decisive · ` +
      `${r.votes.tie} about the same · ${r.votes.neither} neither usable`,
  ]);
  if (r.pValue !== null) rows.push(['p-value', `${formatP(r.pValue)}   (sign test; treats every vote as independent)`]);
  if (r.costMultiple !== null) {
    const t = trial.treatment.costPerAnswer;
    const p = trial.placebo.costPerAnswer;
    const abs = t !== undefined && p !== undefined ? `   (${money(t, trial.currency)} vs ${money(p, trial.currency)} per answer)` : '';
    rows.push(['Cost', `${T} costs ${mult(r.costMultiple)}× ${pill}${abs}`]);
  }
  if (r.latencyMultiple !== null) {
    const m = r.latencyMultiple;
    const speed = m >= 1 ? `${mult(m)}× slower` : `${mult(1 / m)}× faster`;
    const t = trial.treatment.medianLatencyMs;
    const p = trial.placebo.medianLatencyMs;
    const abs = t !== undefined && p !== undefined ? `   (median ${secs(t)} vs ${secs(p)})` : '';
    rows.push(['Speed', `${T} is ${speed}${abs}`]);
  }
  if (r.prediction) {
    rows.push(['Prediction', `predicted ${T} wins ${r.prediction.predicted} of ${r.prediction.of} · actual ${r.prediction.actual}`]);
  }
  rows.push(['Questions', `${T} won ${r.itemsWon.treatment} · ${pill} won ${r.itemsWon.placebo} · even ${r.itemsWon.tie}`]);
  const keyWidth = Math.max(...rows.map(([k]) => k.length));
  for (const [k, v] of rows) lines.push(`  ${k.padEnd(keyWidth)}  ${v}`);

  if (r.ballots > 0) {
    lines.push('');
    lines.push(...itemTable(r, clip(T, 12), clip(P, 12)));
  }

  if (r.warnings.length > 0) {
    lines.push('');
    lines.push('  Notes');
    for (const w of r.warnings) lines.push(`  - ${warningText(w, r)}`);
  }

  const ignored = summarizeRejected(notes.rejected);
  if (ignored || notes.duplicates > 0) {
    lines.push('');
    const parts: string[] = [];
    if (ignored) parts.push(ignored);
    if (notes.duplicates > 0) parts.push(`${notes.duplicates} duplicate paste${notes.duplicates === 1 ? '' : 's'} counted once`);
    lines.push(`  ${parts.join(' · ')}`);
  }
  return `${lines.join('\n')}\n`;
}

function verdictText(r: TrialResult, T: string, pill: string): [string, string] {
  switch (r.verdict) {
    case 'treatment':
      return [`💊 ${T} beats the sugar pill.`, `Voters reliably preferred ${T} over ${pill}.`];
    case 'placebo':
      return [`🍬 The sugar pill wins.`, `Voters reliably preferred ${pill} over ${T}.`];
    case 'cant-tell':
      return [`🤷 Can't tell them apart.`, `Voters did not reliably prefer ${T} over ${pill}.`];
    case 'not-enough':
    default:
      return [
        `⏳ Not enough votes yet.`,
        `${r.decisive} decisive vote${r.decisive === 1 ? '' : 's'} so far; need at least ${MIN_DECISIVE_VOTES}.`,
      ];
  }
}

function itemTable(r: TrialResult, T: string, P: string): string[] {
  const header = ['#', T, P, 'Same', 'Neither', 'Winner', 'Question'];
  const body = r.items.map((item, i) => [
    String(i + 1),
    String(item.treatment),
    String(item.placebo),
    String(item.tie),
    String(item.neither),
    item.winner === 'treatment' ? T : item.winner === 'placebo' ? P : 'even',
    clip(item.question, 56),
  ]);
  const widths = header.map((h, c) => Math.max(width(h), ...body.map((row) => width(row[c] ?? ''))));
  const numeric = new Set([0, 1, 2, 3, 4]);
  const fmt = (row: string[]) =>
    `  ${row
      .map((cell, c) => (c === row.length - 1 ? cell : numeric.has(c) ? padStart(cell, widths[c]!) : padEnd(cell, widths[c]!)))
      .join('  ')}`.trimEnd();
  return [fmt(header), ...body.map(fmt)];
}

function warningText(code: WarningCode, r: TrialResult): string {
  switch (code) {
    case 'few-votes':
      return `Fewer than ${MIN_DECISIVE_VOTES} decisive votes: collect more ballots before drawing conclusions.`;
    case 'clustered':
      return r.items.length >= 5
        ? 'Several people judged the same questions; the interval also checks this by resampling questions and keeps the wider result.'
        : 'Several people judged the same questions and there are too few questions to resample, so the interval treats every vote as independent and is optimistic.';
    case 'many-neither':
      return `${pct(r.neitherRate)} of votes said neither answer was usable.`;
    case 'few-items':
      return 'Fewer than 5 questions: this says little about the AI in general.';
    default:
      return code;
  }
}

function summarizeRejected(rejected: ParseNotes['rejected']): string {
  if (rejected.length === 0) return '';
  const counts = new Map<string, number>();
  for (const r of rejected) {
    const reason = REJECT_REASONS[r.reason] ?? r.reason;
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  const detail = [...counts].map(([reason, n]) => (n > 1 ? `${reason} ×${n}` : reason)).join(', ');
  return `Ignored ${rejected.length} code${rejected.length === 1 ? '' : 's'} (${detail})`;
}

const REJECT_REASONS: Record<string, string> = {
  checksum: 'garbled',
  'other-trial': 'from another trial',
  length: 'wrong number of answers',
};

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

function formatP(p: number): string {
  if (p < 0.001) return '< 0.001';
  return p < 0.01 ? p.toFixed(3) : p.toFixed(2);
}

function mult(x: number): string {
  if (x >= 10) return String(Math.round(x));
  return x.toFixed(1).replace(/\.0$/, '');
}

function secs(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}

function money(n: number, currency: string): string {
  const amount = Math.abs(n) >= 1 || n === 0 ? n.toFixed(2) : String(Number(n.toPrecision(3)));
  return `${currency} ${amount}`;
}

function clip(text: string, max: number): string {
  const one = text.replace(/\s+/g, ' ').trim();
  if (width(one) <= max) return one;
  let out = '';
  for (const ch of one) {
    if (width(out + ch) > max - 1) break;
    out += ch;
  }
  return `${out}…`;
}

const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]|[\u{1F300}-\u{1FAFF}]/u;

/** Approximate terminal display width (East Asian wide characters and emoji count as 2). */
function width(text: string): number {
  let w = 0;
  for (const ch of text) w += WIDE.test(ch) ? 2 : 1;
  return w;
}

function padEnd(text: string, n: number): string {
  return text + ' '.repeat(Math.max(0, n - width(text)));
}

function padStart(text: string, n: number): string {
  return ' '.repeat(Math.max(0, n - width(text))) + text;
}
