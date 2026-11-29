import type { Analyses } from './analyse';
import type { buildView } from './buildView';
import { divergenceSummary, type DivergenceRow } from './divergenceSummary';
import { rankPatterns } from './priority';
import { TF_LABEL } from './types';

export interface AnalystTake {
  verdict: string;
  /** How the timeframes agree or disagree, and which carries more weight. */
  context: string[];
  /** Price conditions. Always written by these rules, never by AI. */
  levels: string[];
  nextCheck: number | null;
}

const k = (v: number) => `$${(v / 1000).toFixed(1)}k`;
const list = (rows: DivergenceRow[]) => rows.map((r) => `${TF_LABEL[r.tf]} ${r.kind === 'hidden' ? 'hidden ' : ''}${r.bias}`).join(', ');

/**
 * An analyst-style reading from fixed rules: the daily trend sets the context, lower
 * timeframes only time it, and nothing counts until a candle closes past a level.
 */
export function analystTake(a: Analyses, v: ReturnType<typeof buildView>, price: number): AnalystTake {
  const daily = a['1d'];
  const rows = divergenceSummary(a);
  const near = rows.filter((r) => r.tf === '1h' || r.tf === '4h' || r.tf === '1d');
  const far = rows.filter((r) => r.tf === '1w' || r.tf === '1M');
  const bulls = near.filter((r) => r.bias === 'bullish');
  const bears = near.filter((r) => r.bias === 'bearish');
  const stage = v.rev?.stage ?? 0;
  const h4 = a['4h'];
  const momentumUp = (h4?.ind.macd.hist.at(-1) ?? 0) > 0;
  const bounce = bulls.length > 0 || momentumUp;

  let verdict: string;
  if (!daily || !v.rev) verdict = 'Not enough data for a reading.';
  else if (stage >= 4) verdict = 'Recovery is confirmed on daily and weekly evidence.';
  else if (daily.trend === 'down') {
    verdict = bounce ? 'Bounce attempt inside a downtrend, not a confirmed reversal.' : 'The downtrend is still in charge.';
  } else if (daily.trend === 'up') {
    verdict = bears.length ? 'Uptrend with early signs of a pullback, not a confirmed top.' : 'The uptrend is intact.';
  } else verdict = 'No clear direction on the daily chart.';

  const context: string[] = [];
  if (bulls.length && bears.length) {
    // Rows are ordered longest timeframe first.
    const lead = near[0];
    context.push(`Conflict: ${list(bulls)} vs ${list(bears)}. ${TF_LABEL[lead.tf]} carries more weight, but the daily trend is ${daily?.trend ?? 'unknown'}.`);
  } else if (near.length) {
    context.push(`Short-term divergences lean one way: ${list(near)}. An early hint only.`);
  }
  if (far.length) context.push(`Bigger picture: ${list(far)} divergence.`);
  context.push(`Recovery stage ${stage} of 5.`);

  // Prefer the edges of the most urgent unfinished 4H pattern, else the last 4H swings.
  const watched = rankPatterns(a, price).find((r) => r.pattern.tf === '4h' && r.pattern.breakoutIndex === null)?.pattern;
  const up = watched?.targetUp ? watched.upLevel : (h4?.structure.lastHigh?.price ?? null);
  let down = watched?.targetDown ? watched.downLevel : (h4?.structure.lastLow?.price ?? null);
  if (up !== null && down !== null && down >= up) down = null;
  const resistance = v.zones.resistances[0]?.high ?? null;

  const levels: string[] = [];
  const stronger = [up !== null && `4H closes above ${k(up)}`, resistance !== null && (up === null || resistance > up) && `daily closes above ${k(resistance)}`].filter(Boolean);
  if (stronger.length) levels.push(`Stronger if: ${stronger.join(', then ')}`);
  if (down !== null) levels.push(`Weaker if: 4H closes below ${k(down)}`);
  const invalid = v.rev?.invalidation ?? null;
  if (invalid !== null) {
    levels.push(price > invalid ? `Recovery idea invalid below: ${k(invalid)} (daily close)` : `Price is below ${k(invalid)}: the recovery idea is in doubt until reclaimed`);
  }

  const last = h4?.candles.at(-1)?.t;
  // The candle after the last closed one is forming; it closes two periods after that open.
  return { verdict, context, levels, nextCheck: last === undefined ? null : last + 8 * 3_600_000 };
}
