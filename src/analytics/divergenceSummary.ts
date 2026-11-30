import type { Analyses } from './analyse';
import { TF_LABEL, type Timeframe } from './types';

/** Longer timeframes carry more weight, so they are listed first. */
const ORDER: Timeframe[] = ['1M', '1w', '1d', '4h', '1h'];

export interface DivergenceRow {
  tf: Timeframe;
  bias: 'bullish' | 'bearish';
  kind: 'regular' | 'hidden';
  /** One or both of RSI and MACD. */
  indicators: string[];
  /** Closed candles since the newest of them became knowable. */
  age: number;
}

/** Recent divergences on every timeframe, with RSI and MACD hits of the same type merged. */
export function divergenceSummary(a: Analyses, order: Timeframe[] = ORDER): DivergenceRow[] {
  return order.flatMap((tf) => {
    const x = a[tf];
    if (!x) return [];
    const last = x.candles.length - 1;
    const rows = new Map<string, DivergenceRow>();
    for (const d of x.recentDivergences) {
      const key = `${d.bias}-${d.kind}`;
      const row = rows.get(key) ?? { tf, bias: d.bias, kind: d.kind, indicators: [], age: Infinity };
      if (!row.indicators.includes(d.indicator)) row.indicators.push(d.indicator);
      row.age = Math.min(row.age, last - d.detectedAt);
      rows.set(key, row);
    }
    return [...rows.values()].sort((p, q) => p.age - q.age);
  });
}

/** One short line for the phone, or empty when there is nothing to report. */
export function divergenceLine(rows: DivergenceRow[]): string {
  if (!rows.length) return '';
  const items = rows.map((r) => `${TF_LABEL[r.tf]} ${r.kind === 'hidden' ? 'hidden ' : ''}${r.bias} (${r.indicators.join('+')})`);
  return `Divergence: ${items.join(' · ')}`;
}
