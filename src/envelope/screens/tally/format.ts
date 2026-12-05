import { MIN_DECISIVE_VOTES, SIMILAR_MARGIN, formatMoney, formatMoneyRange } from '../../../core';
import type { ItemResult, Tell, Trial, TrialResult } from '../../../core';
import type { Dict } from '../../i18n';
import { fmtMultiple, pct, signedPts } from '../../util';
import type { VerdictArgs } from '../../i18n/tally';

/** Money with at least 2 significant digits so tiny per-answer prices stay readable ($0.0011). */
export function money(value: number, currency: string): string {
  return formatMoney(value, currency);
}

/** A money range with the same digits on both ends ("$0.13–$0.20", never "$0.13–$0.2"). */
export function moneyRange(t: Dict, low: number, high: number | null, currency: string): string {
  const r = formatMoneyRange(low, high, currency);
  if (r.high === null) return t.tally.orMore(r.low);
  return r.high === undefined ? r.low : `${r.low}–${r.high}`;
}

/** Before MIN_DECISIVE_VOTES decisive votes, numbers that compare the arms are not shown yet. */
export function isEarly(r: TrialResult): boolean {
  return r.decisive < MIN_DECISIVE_VOTES;
}

export function pctRange(low: number, high: number): string {
  const a = pct(low);
  const b = pct(high);
  return a === b ? a : `${a}–${b}`;
}

/** A win-rate range expressed like the effect: points above or below 50%, e.g. "+20 to +46 pts". */
export function ptsRange(t: Dict, low: number, high: number): string {
  const a = signedPts((low - 0.5) * 100, '');
  const b = signedPts((high - 0.5) * 100, '');
  return (a === b ? a : t.tally.rangeValue(a, b)) + t.common.ptsUnit;
}

export function formatP(p: number): string {
  return p < 0.001 ? '<0.001' : p.toFixed(3);
}

export function verdictArgs(trial: Trial, r: TrialResult): VerdictArgs {
  return {
    T: trial.treatment.label,
    P: trial.placebo.label,
    have: r.decisive,
    need: MIN_DECISIVE_VOTES,
    threshold: r.threshold === null ? null : pct(r.threshold),
    share: r.winRate === null ? null : pct(r.winRate),
    margin: Math.round(SIMILAR_MARGIN * 100),
  };
}

export function verdictText(t: Dict, trial: Trial, r: TrialResult): { head: string; sub: string } {
  return {
    head: t.tally.verdictHead[r.verdict](trial.treatment.label),
    sub: t.tally.verdictSub[r.verdict](verdictArgs(trial, r)),
  };
}

/** One plain-language line per style tell. */
export function tellLine(t: Dict, trial: Trial, tell: Tell): string {
  const T = trial.treatment.label;
  const P = trial.placebo.label;
  if (tell.code === 'length') {
    const longer = tell.treatment >= tell.placebo;
    const big = Math.max(tell.treatment, tell.placebo);
    const small = Math.min(tell.treatment, tell.placebo);
    const ratio = small > 0 ? fmtMultiple(big / small) : '∞';
    return t.tally.tellLength(T, ratio, longer, Math.round(tell.treatment), Math.round(tell.placebo));
  }
  return t.tally.tellShares(t.tally.tellName[tell.code], pct(tell.treatment), T, pct(tell.placebo), P);
}

/** Winner emoji for the share line: only clear winners get a pill. */
export function itemEmoji(item: ItemResult): string {
  if (!item.clear) return '▫️';
  return item.winner === 'treatment' ? '💊' : item.winner === 'placebo' ? '🍬' : '▫️';
}

export function effectText(t: Dict, r: TrialResult): string | null {
  return r.effectPts === null ? null : signedPts(r.effectPts, t.common.ptsUnit);
}

export function buildShareText(t: Dict, trial: Trial, r: TrialResult): string {
  const v = verdictText(t, trial, r);
  const lines = [t.tally.shareHeading(trial.title), `${t.tally.shareVerdict}: ${v.head}`];
  lines.push(
    `💊 ${trial.treatment.label} ${r.votes.treatment} · 🍬 ${trial.placebo.label} ${r.votes.placebo} · ⬜ ${r.votes.tie} · ⬛ ${r.votes.neither} (${t.tally.shareBallots(r.ballots)})`,
  );
  if (r.votes.total > 0) lines.push(t.tally.shareDecisive(r.decisive, r.votes.total));
  const eff = effectText(t, r);
  if (eff && r.ci) {
    lines.push(t.tally.shareEffect(eff, ptsRange(t, r.ci.low, r.ci.high), t.tally.shareMethod[r.ci.method]));
  }
  if (r.usable) {
    lines.push(
      t.tally.shareUsable(
        pctRange(r.usable.treatment.low, r.usable.treatment.high),
        pctRange(r.usable.placebo.low, r.usable.placebo.high),
      ),
    );
  }
  const early = isEarly(r);
  if (r.costPerUsable) {
    const c = r.costPerUsable;
    lines.push(
      early
        ? t.tally.shareCostEarly
        : t.tally.shareCostPerUsable(
            moneyRange(t, c.treatment.low, c.treatment.high, trial.currency),
            moneyRange(t, c.placebo.low, c.placebo.high, trial.currency),
          ),
    );
  }
  const b = r.blinding;
  lines.push(
    t.tally.shareBlinding(
      t.tally.blindingStatus[b.status],
      b.accuracy !== null ? t.tally.shareGuessed(pct(b.accuracy)) : '',
    ),
  );
  lines.push(`${t.tally.shareItems}: ${r.items.map(itemEmoji).join('')} ${t.tally.shareItemsLegend}`);
  if (r.costMultiple !== null) lines.push(t.tally.costMultiple(fmtMultiple(r.costMultiple)));
  if (r.prediction) {
    lines.push(
      early
        ? t.tally.sharePredEarly(r.prediction.predicted, r.prediction.of)
        : t.tally.sharePred(r.prediction.predicted, r.prediction.of, r.prediction.actual),
    );
  }
  lines.push(`#${trial.fingerprint.slice(0, 8)} · ${t.tally.shareFooter}`);
  return lines.join('\n');
}
