import type { Candle, Series } from './types';

export interface Pivot {
  i: number;
  t: number;
  price: number;
  type: 'H' | 'L';
  /** First bar at whose close this pivot was knowable. Nothing may act on it earlier. */
  confirmedAt: number;
}

/** Fractal pivots: the extreme of `k` bars either side, so each is confirmed `k` bars late. */
export function findPivots(c: Candle[], k: number): Pivot[] {
  const out: Pivot[] = [];
  for (let i = k; i < c.length - k; i++) {
    let high = true;
    let low = true;
    for (let j = i - k; j <= i + k; j++) {
      if (j === i) continue;
      // Ties go to the earliest bar, so a flat top yields one pivot.
      if (c[j].h > c[i].h || (j < i && c[j].h === c[i].h)) high = false;
      if (c[j].l < c[i].l || (j < i && c[j].l === c[i].l)) low = false;
    }
    if (high) out.push({ i, t: c[i].t, price: c[i].h, type: 'H', confirmedAt: i + k });
    if (low) out.push({ i, t: c[i].t, price: c[i].l, type: 'L', confirmedAt: i + k });
  }
  return out;
}

/** Alternating high/low swings of at least `minAtr` ATRs, using only pivots known by bar `asOf`. */
export function zigzag(pivots: Pivot[], atr: Series, asOf: number, minAtr = 1): Pivot[] {
  const out: Pivot[] = [];
  for (const p of pivots) {
    if (p.confirmedAt > asOf) continue;
    const last = out[out.length - 1];
    if (!last) {
      out.push(p);
      continue;
    }
    if (p.type === last.type) {
      if (p.type === 'H' ? p.price > last.price : p.price < last.price) out[out.length - 1] = p;
      continue;
    }
    const size = Math.abs(p.price - last.price);
    if (size >= minAtr * (atr[p.i] ?? 0)) out.push(p);
  }
  return out;
}

export type SwingLabel = 'HH' | 'LH' | 'HL' | 'LL';
export interface LabelledPivot extends Pivot {
  label: SwingLabel | null;
}

export interface Structure {
  swings: LabelledPivot[];
  trend: 'uptrend' | 'downtrend' | 'range' | 'unknown';
  lastHigh: Pivot | null;
  lastLow: Pivot | null;
  /** Latest close beyond the last confirmed swing level. */
  bos: { direction: 'up' | 'down'; level: number } | null;
}

export function analyseStructure(c: Candle[], swings: Pivot[]): Structure {
  let prevH: Pivot | null = null;
  let prevL: Pivot | null = null;
  const labelled: LabelledPivot[] = swings.map((p) => {
    let label: SwingLabel | null = null;
    if (p.type === 'H') {
      if (prevH) label = p.price > prevH.price ? 'HH' : 'LH';
      prevH = p;
    } else {
      if (prevL) label = p.price > prevL.price ? 'HL' : 'LL';
      prevL = p;
    }
    return { ...p, label };
  });
  const h = [...labelled].reverse().find((p) => p.type === 'H') ?? null;
  const l = [...labelled].reverse().find((p) => p.type === 'L') ?? null;
  let trend: Structure['trend'] = 'unknown';
  if (h?.label && l?.label) {
    trend = h.label === 'HH' && l.label === 'HL' ? 'uptrend' : h.label === 'LH' && l.label === 'LL' ? 'downtrend' : 'range';
  }
  const close = c.length ? c[c.length - 1].c : 0;
  const bos =
    h && close > h.price
      ? { direction: 'up' as const, level: h.price }
      : l && close < l.price
        ? { direction: 'down' as const, level: l.price }
        : null;
  return { swings: labelled, trend, lastHigh: h, lastLow: l, bos };
}
