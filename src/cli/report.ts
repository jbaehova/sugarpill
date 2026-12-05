import {
  BLIND_HELD_MAX,
  MIN_DECISIVE_VOTES,
  MIN_GUESSES,
  SIMILAR_MARGIN,
  formatMoney,
  formatMoneyRange,
} from '../core';
import type { Trial, TrialResult, WarningCode } from '../core';
import { describeTell } from './tells';

export interface ParseNotes {
  rejected: { raw: string; reason: string }[];
  duplicates: number;
}

export interface ReportOptions {
  /** The ballots come from a model judge (one per run), not people: adjust the wording, skip the blinding check. */
  judge?: boolean;
}

/** Human-readable tally report for the terminal. */
export function formatReport(trial: Trial, r: TrialResult, notes: ParseNotes, opts: ReportOptions = {}): string {
  const judge = opts.judge === true;
  const T = trial.treatment.label;
  const P = trial.placebo.label;
  const pill = /^sugar ?pill$/i.test(P.trim()) ? 'the sugar pill' : `the sugar pill (${P})`;
  const lines: string[] = [];

  lines.push(`💊🍬 sugarpill · ${trial.title} · ${trial.fingerprint.slice(0, 8)}`);
  lines.push('');
  const [headline, sub] = verdictText(r, T, pill, judge ? 'The judge' : 'Voters');
  lines.push(headline);
  lines.push(`   ${sub}`);
  lines.push('');

  const rows: [string, string][] = [];
  if (r.winRate !== null && r.effectPts !== null) {
    const sign = r.effectPts > 0 ? '+' : r.effectPts < 0 ? '−' : '±';
    rows.push(['Effect', `${sign}${Math.abs(r.effectPts).toFixed(1)} pts   ${T} picked in ${pct(r.winRate)} of decisive votes`]);
  }
  if (r.ci) {
    const method =
      r.ci.method === 'two-way-bootstrap'
        ? judge
          ? 'resampling questions and runs'
          : 'resampling questions and voters'
        : r.ci.method === 'exact'
          ? 'exact, valid for one look'
          : 'anytime-valid';
    rows.push(['95% CI', `${pct(r.ci.low)} – ${pct(r.ci.high)}   (${method}; 50% = no difference)`]);
  }
  const share = r.decisiveShare !== null ? ` (${pct(r.decisiveShare)})` : '';
  rows.push([
    'Votes',
    `${r.votes.total} from ${r.ballots} ${judge ? 'run' : 'ballot'}${r.ballots === 1 ? '' : 's'} · ${r.decisive} decisive${share} · ` +
      `${r.votes.tie} both fine · ${r.votes.neither} neither usable`,
  ]);
  if (r.pValue !== null) {
    const how =
      r.mode === 'fixed'
        ? 'sign test, valid for one look'
        : `anytime-valid${r.eValue !== null ? `, e = ${formatE(r.eValue)}` : ''}`;
    rows.push(['p-value', `${formatP(r.pValue)}   (${how}; treats every vote as independent)`]);
  }
  if (r.costMultiple !== null) {
    const t = trial.treatment.costPerAnswer;
    const p = trial.placebo.costPerAnswer;
    const abs =
      t !== undefined && p !== undefined
        ? `   (${formatMoney(t, trial.currency)} vs ${formatMoney(p, trial.currency)} per answer)`
        : '';
    rows.push(['Cost', `${T} costs ${mult(r.costMultiple)}× ${pill}${abs}`]);
  }
  if (r.latencyMultiple !== null) {
    const m = r.latencyMultiple;
    const ratio = m >= 1 ? m : 1 / m;
    const speed = mult(ratio) === '1' ? 'about as fast' : m >= 1 ? `${mult(m)}× slower` : `${mult(1 / m)}× faster`;
    const t = trial.treatment.medianLatencyMs;
    const p = trial.placebo.medianLatencyMs;
    const abs = t !== undefined && p !== undefined ? `   (median ${secs(t)} vs ${secs(p)})` : '';
    rows.push(['Speed', `${T} is ${speed}${abs}`]);
  }
  if (r.prediction) {
    rows.push([
      'Prediction',
      r.verdict === 'not-enough'
        ? `predicted ${T} wins ${r.prediction.predicted} of ${r.prediction.of} · too early to compare (fewer than ${MIN_DECISIVE_VOTES} decisive votes)`
        : `predicted ${T} wins ${r.prediction.predicted} of ${r.prediction.of} · actual ${r.prediction.actual}`,
    ]);
  }
  if (r.ballots > 0) {
    const clearT = r.items.filter((i) => i.clear && i.winner === 'treatment').length;
    const clearP = r.items.filter((i) => i.clear && i.winner === 'placebo').length;
    const close = r.items.length - clearT - clearP;
    rows.push(['Questions', `${T} clearly won ${clearT} · ${pill} clearly won ${clearP} · ${close} too close to call`]);
  }
  const keyWidth = Math.max(...rows.map(([k]) => k.length));
  for (const [k, v] of rows) lines.push(`  ${k.padEnd(keyWidth)}  ${v}`);

  lines.push(...usableSection(trial, r, judge));
  if (!judge) lines.push(...blindingSection(r, T));
  if (r.tells.length > 0) {
    lines.push('');
    lines.push('  Style tells (differences that can give the answers away)');
    for (const tell of r.tells) lines.push(`    ${describeTell(tell, T, P)}`);
  }

  if (r.ballots > 0) {
    lines.push('');
    lines.push(...itemTable(r, clip(T, 12), clip(P, 12)));
  }

  if (r.warnings.length > 0) {
    lines.push('');
    lines.push('  Notes');
    for (const w of r.warnings) lines.push(`  - ${warningText(w, r, judge)}`);
  }

  const ignored = summarizeRejected(notes.rejected);
  if (ignored || notes.duplicates > 0) {
    lines.push('');
    const parts: string[] = [];
    if (ignored) parts.push(ignored);
    if (notes.duplicates > 0) parts.push(`${notes.duplicates} duplicate paste${notes.duplicates === 1 ? '' : 's'} counted once`);
    lines.push(`  ${parts.join(' · ')}`);
  }
  const unreadable = unreadableNote(notes.rejected);
  if (unreadable) lines.push(`  ${unreadable}`);
  return `${lines.join('\n')}\n`;
}

/**
 * Lines that start like a ballot code but could not be read at all (cut by a line break, mangled
 * dashes). Their votes are missing from the count, so say so, with the first one as an example.
 */
export function unreadableNote(rejected: ParseNotes['rejected']): string {
  const bad = rejected.filter((r) => r.reason === 'unreadable');
  if (bad.length === 0) return '';
  const example = clip(bad[0]!.raw, 32);
  return (
    `⚠️  ${bad.length} ballot code${bad.length === 1 ? '' : 's'} could not be read and ${bad.length === 1 ? 'is' : 'are'} not counted ` +
    `(e.g. "${example}"). Ask ${bad.length === 1 ? 'that voter' : 'those voters'} to copy the code again, as one unbroken line.`
  );
}

function verdictText(r: TrialResult, T: string, pill: string, who: string): [string, string] {
  const fewDecisive =
    r.decisiveShare !== null && r.decisiveShare < 0.5
      ? ` Only ${pct(r.decisiveShare)} of votes picked a side; the rest said both fine or neither usable.`
      : '';
  switch (r.verdict) {
    case 'treatment':
      return [`💊 ${T} beats the sugar pill.`, `${who} reliably preferred ${T} over ${pill}.${fewDecisive}`];
    case 'placebo':
      return [`🍬 The sugar pill wins.`, `${who} reliably preferred ${pill} over ${T}.${fewDecisive}`];
    case 'similar': {
      const lo = pct(0.5 - SIMILAR_MARGIN);
      const hi = pct(0.5 + SIMILAR_MARGIN);
      return [
        `🟰 About the same.`,
        `${who} preferred neither by much: the whole 95% range of ${T}'s share is between ${lo} and ${hi}.${fewDecisive}`,
      ];
    }
    case 'cant-tell': {
      const need =
        r.threshold !== null
          ? ` With ${r.decisive} decisive votes, one side needs at least ${pct(r.threshold)} of them for a verdict` +
            (r.winRate !== null ? `; ${T} has ${pct(r.winRate)}.` : '.')
          : '';
      return [
        `🤷 Can't tell yet.`,
        `${who} did not reliably prefer either side.${need} This usually means too few votes or questions, not that the two are equal.`,
      ];
    }
    case 'not-enough':
    default:
      return [
        `⏳ Not enough votes yet.`,
        `${r.decisive} decisive vote${r.decisive === 1 ? '' : 's'} so far; need at least ${MIN_DECISIVE_VOTES}.`,
      ];
  }
}

/** Usable-answer ranges and cost per usable answer, per arm. */
function usableSection(trial: Trial, r: TrialResult, judge = false): string[] {
  if (!r.usable) return [];
  const T = trial.treatment.label;
  const P = trial.placebo.label;
  const w = Math.max(width(T), width(P));
  const out = ['', `  Usable answers (share of each system's answers ${judge ? 'the judge found usable' : 'voters could use'})`];
  out.push(`    ${padEnd(T, w)}  ${range(r.usable.treatment.low, r.usable.treatment.high)}`);
  out.push(`    ${padEnd(P, w)}  ${range(r.usable.placebo.low, r.usable.placebo.high)}`);
  if (r.costPerUsable && r.verdict === 'not-enough') {
    out.push('', `  Cost per usable answer  too early (fewer than ${MIN_DECISIVE_VOTES} decisive votes)`);
  } else if (r.costPerUsable) {
    const cost = (c: { low: number; high: number | null }) => {
      const m = formatMoneyRange(c.low, c.high, trial.currency);
      return m.high === null ? `${m.low} or more` : m.high === undefined ? m.low : `${m.low} – ${m.high}`;
    };
    out.push('', '  Cost per usable answer');
    out.push(`    ${padEnd(T, w)}  ${cost(r.costPerUsable.treatment)}`);
    out.push(`    ${padEnd(P, w)}  ${cost(r.costPerUsable.placebo)}`);
  }
  return out;
}

/** Whether voters could tell which answer was which. */
function blindingSection(r: TrialResult, T: string): string[] {
  if (r.ballots === 0) return [];
  const b = r.blinding;
  const total = b.named + b.unsure;
  const out = [''];
  if (total === 0) {
    out.push('  Blinding  ⏳ not checked');
    out.push('    No guesses were collected (ballots from older envelopes do not include them).');
    return out;
  }
  const head =
    b.status === 'broken'
      ? '⚠️  broken'
      : b.status === 'held'
        ? '✅ held'
        : b.status === 'unclear'
          ? '❔ unclear'
          : '⏳ too few guesses';
  out.push(`  Blinding  ${head}`);
  const parts: string[] = [];
  if (b.named > 0 && b.accuracy !== null) {
    const ci = b.accuracyCi ? `, 95% range ${range(b.accuracyCi.low, b.accuracyCi.high)}` : '';
    parts.push(`guessed which answer was ${T}'s right ${b.correct} of ${b.named} times (${pct(b.accuracy)}${ci})`);
  }
  if (b.unsure > 0) parts.push(`${b.unsure} unsure`);
  if (b.index !== null) parts.push(`blinding index ${signed(b.index)}`);
  out.push(`    Voters ${parts.join(' · ')}`);
  const max = pct(BLIND_HELD_MAX);
  out.push(
    `    ${
      b.status === 'broken'
        ? 'Voters could tell which answer was which, so their picks may reflect what they expect from the AI rather than the answers.'
        : b.status === 'held'
          ? b.named === 0
            ? "Every guess was \"can't tell\": the blind held."
            : `Voters could tell which answer was which at best a little (the 95% range stays below ${max}): the blind held.`
          : b.status === 'unclear'
            ? `Not shown either way: voters were not clearly able to tell, but the 95% range reaches ${max} or more, so they may have been. More ballots will settle it.`
            : `Only ${total} guess${total === 1 ? '' : 'es'} so far; at least ${MIN_GUESSES} are needed to judge the blind.`
    }`,
  );
  if (b.followsPick) {
    const { matched, of } = b.followsPick;
    out.push(`    When voters named an answer they had picked or passed over, they named the one they picked ${matched} of ${of} times (${pct(matched / of)}).`);
  }
  if (b.byQuality) {
    out.push(`    So voters may simply have guessed that the better answer came from ${T}, rather than recognizing its style.`);
  }
  return out;
}

function itemTable(r: TrialResult, T: string, P: string): string[] {
  const header = ['#', T, P, 'Both fine', 'Neither', 'Winner', 'Question'];
  const body = r.items.map((item, i) => [
    String(i + 1),
    String(item.treatment),
    String(item.placebo),
    String(item.tie),
    String(item.neither),
    item.treatment + item.placebo === 0
      ? '—'
      : item.clear && item.winner !== 'tie'
        ? item.winner === 'treatment'
          ? T
          : P
        : 'too close',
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

function warningText(code: WarningCode, r: TrialResult, judge = false): string {
  switch (code) {
    case 'few-votes':
      return judge
        ? `Fewer than ${MIN_DECISIVE_VOTES} decisive picks: use more questions (or --runs) before drawing conclusions.`
        : `Fewer than ${MIN_DECISIVE_VOTES} decisive votes: collect more ballots before drawing conclusions.`;
    case 'clustered':
      if (judge && r.items.length >= 5) return 'Several judge runs read the same questions; the interval also resamples questions and runs and keeps the wider result.';
      return r.items.length >= 5
        ? 'Several people judged the same questions; the interval also resamples questions and voters and keeps the wider result.'
        : 'Several people judged the same questions and there are too few questions to resample, so the interval treats every vote as independent and is optimistic.';
    case 'unblinded':
      return 'Voters could tell which answer came from which system. Read the verdict with care: it may measure expectations, not the answers.';
    case 'style-tells':
      return "The two systems' answers differ in style (see Style tells), which can give them away to voters.";
    case 'many-neither':
      return `${pct(r.neitherRate)} of votes said neither answer was usable.`;
    case 'few-items':
      return 'Fewer than 5 questions: this says little about the AI in general.';
    default:
      return code;
  }
}

export function summarizeRejected(rejected: ParseNotes['rejected']): string {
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
  unreadable: 'unreadable',
  checksum: 'garbled',
  'other-trial': 'from another trial',
  length: 'wrong number of answers',
};

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

function formatE(e: number): string {
  if (e >= 1000) return e.toExponential(1).replace('e+', 'e');
  return e >= 10 ? String(Math.round(e)) : e.toFixed(1);
}

function range(low: number, high: number): string {
  return Math.round(low * 100) === Math.round(high * 100) ? pct(low) : `${pct(low)} – ${pct(high)}`;
}

function signed(x: number): string {
  return `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x).toFixed(2)}`;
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
