/**
 * Number formatting shared by the CLI report and the envelope, so both show the same digits.
 */

/**
 * Fraction digits that give the smallest positive value at least 2 significant digits,
 * at least 2 and at most 8. Use one result for every value shown together (a range, a
 * comparison), so "$0.13–$0.20" never turns into "$0.13–$0.2".
 */
export function moneyDigits(values: number[]): number {
  const positive = values.filter((v) => Number.isFinite(v) && v > 0);
  if (positive.length === 0) return 2;
  const smallest = Math.min(...positive);
  if (smallest >= 0.1) return 2;
  return Math.min(8, Math.max(2, Math.ceil(-Math.log10(smallest)) + 1));
}

/**
 * Money in `currency`. With `digits`, exactly that many fraction digits (use it for values shown
 * together). Without, up to moneyDigits([value]) digits with trailing zeros dropped down to 2
 * ("$0.0008", "$0.12"). ISO codes use the narrow symbol; anything else falls back to "0.13 ABC".
 */
export function formatMoney(value: number, currency: string, digits?: number): string {
  const max = digits ?? moneyDigits([value]);
  const min = digits ?? 2;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: min,
      maximumFractionDigits: max,
    }).format(value);
  } catch {
    let text = value.toFixed(max);
    if (digits === undefined) text = text.replace(/(\.\d\d\d*?)0+$/, '$1');
    return `${text} ${currency}`;
  }
}

/**
 * A money range with the same digits on both ends. `high` is null when there is no upper
 * bound. Returns the two formatted ends; equal ends collapse to one (`high` = undefined).
 */
export function formatMoneyRange(
  low: number,
  high: number | null,
  currency: string,
): { low: string; high: string | null | undefined } {
  // One end only: a single number, so trailing zeros go as in formatMoney.
  if (high === null || !Number.isFinite(high)) return { low: formatMoney(low, currency), high: null };
  const digits = moneyDigits([low, high]);
  const a = formatMoney(low, currency, digits);
  const b = formatMoney(high, currency, digits);
  return a === b ? { low: a, high: undefined } : { low: a, high: b };
}
