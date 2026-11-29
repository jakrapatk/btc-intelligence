import type { Pivot } from './structure';
import type { Series } from './types';

export interface Divergence {
  indicator: 'RSI' | 'MACD';
  kind: 'regular' | 'hidden';
  bias: 'bullish' | 'bearish';
  from: { i: number; t: number; price: number; value: number };
  to: { i: number; t: number; price: number; value: number };
  /** Bar at which the second pivot became knowable. */
  detectedAt: number;
}

/** Compare consecutive same-type price pivots with the indicator value on the same bars. */
export function findDivergences(
  pivots: Pivot[],
  values: Series,
  indicator: 'RSI' | 'MACD',
  opts: { minBars?: number; maxBars?: number; minDelta?: number } = {},
): Divergence[] {
  const { minBars = 5, maxBars = 60, minDelta = indicator === 'RSI' ? 2 : 0 } = opts;
  const out: Divergence[] = [];
  for (const type of ['H', 'L'] as const) {
    const list = pivots.filter((p) => p.type === type);
    for (let n = 1; n < list.length; n++) {
      const a = list[n - 1];
      const b = list[n];
      const gap = b.i - a.i;
      const va = values[a.i];
      const vb = values[b.i];
      if (gap < minBars || gap > maxBars || va === null || vb === null) continue;
      if (va === undefined || vb === undefined || Math.abs(vb - va) <= minDelta) continue;
      const priceUp = b.price > a.price;
      const indUp = vb > va;
      if (priceUp === indUp || a.price === b.price) continue;
      const bias = type === 'L' ? 'bullish' : 'bearish';
      // Lows: price lower + indicator higher = regular. Highs: price higher + indicator lower = regular.
      const kind = (type === 'L' ? !priceUp : priceUp) ? 'regular' : 'hidden';
      out.push({
        indicator,
        kind,
        bias,
        from: { i: a.i, t: a.t, price: a.price, value: va },
        to: { i: b.i, t: b.t, price: b.price, value: vb },
        detectedAt: b.confirmedAt,
      });
    }
  }
  return out.sort((x, y) => x.to.i - y.to.i);
}

/** Separate the three different meanings of "MACD is turning". */
export function macdEvents(line: Series, signal: Series, hist: Series) {
  const n = hist.length - 1;
  const h0 = hist[n];
  const h1 = hist[n - 1];
  const h2 = hist[n - 2];
  const histogramRecovery = h0 != null && h1 != null && h2 != null && h0 < 0 && h0 > h1 && h1 > h2;
  const histogramFading = h0 != null && h1 != null && h2 != null && h0 > 0 && h0 < h1 && h1 < h2;
  const crossed = (a: Series, b: (i: number) => number | null, lookback = 3) => {
    for (let i = n; i > n - lookback && i > 0; i--) {
      const x = a[i];
      const y = b(i);
      const px = a[i - 1];
      const py = b(i - 1);
      if (x == null || y == null || px == null || py == null) continue;
      if (px <= py && x > y) return 'up' as const;
      if (px >= py && x < y) return 'down' as const;
    }
    return null;
  };
  return {
    histogramRecovery,
    histogramFading,
    signalCross: crossed(line, (i) => signal[i]),
    zeroCross: crossed(line, () => 0),
  };
}
