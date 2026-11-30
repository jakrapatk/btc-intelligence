import { lastValue } from './indicators';
import type { Analysis } from './analyse';
import type { Candle, Timeframe } from './types';

export interface Zone {
  low: number;
  high: number;
  mid: number;
  score: number;
  touches: number;
  sources: string[];
}

interface Point {
  price: number;
  weight: number;
  source: string;
  touch: boolean;
}

const TF_WEIGHT: Record<Timeframe, number> = { '15m': 0.2, '1h': 0.3, '4h': 0.6, '1d': 1, '1w': 1.6, '1M': 2 };

/** Heaviest price buckets by traded volume (a coarse volume profile). */
export function volumeNodes(c: Candle[], bins = 40, top = 3): number[] {
  if (!c.length) return [];
  const lo = Math.min(...c.map((x) => x.l));
  const hi = Math.max(...c.map((x) => x.h));
  if (hi === lo) return [];
  const size = (hi - lo) / bins;
  const vol = new Array<number>(bins).fill(0);
  for (const x of c) vol[Math.min(bins - 1, Math.floor(((x.h + x.l + x.c) / 3 - lo) / size))] += x.v;
  return vol
    .map((v, i) => ({ v, price: lo + (i + 0.5) * size }))
    .sort((a, b) => b.v - a.v)
    .slice(0, top)
    .map((x) => x.price);
}

export function findZones(analyses: Partial<Record<Timeframe, Analysis>>, price: number) {
  const daily = analyses['1d'];
  const unit = (daily && lastValue(daily.ind.atr)) || price * 0.03;
  const points: Point[] = [];

  for (const tf of ['4h', '1d', '1w', '1M'] as Timeframe[]) {
    const a = analyses[tf];
    if (!a) continue;
    const n = a.candles.length;
    for (const p of a.structure.swings.slice(-24)) {
      const recency = 1 / (1 + (n - p.i) / 150);
      points.push({ price: p.price, weight: TF_WEIGHT[tf] * (0.5 + recency), source: `${tf} swing`, touch: true });
    }
  }
  const ma = (tf: Timeframe, label: string, v: number | null | undefined, w: number) => {
    if (v) points.push({ price: v, weight: w, source: `${tf} ${label}`, touch: false });
  };
  if (daily) {
    ma('1d', 'SMA50', lastValue(daily.ind.sma50), 0.8);
    ma('1d', 'SMA200', lastValue(daily.ind.sma200), 1.4);
    for (const node of volumeNodes(daily.candles.slice(-365))) {
      points.push({ price: node, weight: 1, source: 'volume node (1y)', touch: false });
    }
    // Fibonacci retracements of the one-year range.
    const year = daily.candles.slice(-365);
    const hi = Math.max(...year.map((x) => x.h));
    const lo = Math.min(...year.map((x) => x.l));
    for (const f of [0.236, 0.382, 0.5, 0.618, 0.786]) {
      points.push({ price: hi - (hi - lo) * f, weight: 0.5, source: `Fib ${f} (1y range)`, touch: false });
    }
  }
  const weekly = analyses['1w'];
  if (weekly) ma('1w', 'SMA200', lastValue(weekly.ind.sma200), 2);

  points.sort((a, b) => a.price - b.price);
  const zones: Zone[] = [];
  let group: Point[] = [];
  const flush = () => {
    if (!group.length) return;
    const weight = group.reduce((s, p) => s + p.weight, 0);
    const mid = group.reduce((s, p) => s + p.price * p.weight, 0) / weight;
    const sources = [...new Set(group.map((p) => p.source))];
    const kinds = new Set(sources.map((s) => (s.includes('swing') ? 'swing' : s.includes('SMA') ? 'ma' : s.includes('Fib') ? 'fib' : 'volume')));
    zones.push({
      low: Math.min(group[0].price, mid - unit * 0.2),
      high: Math.max(group[group.length - 1].price, mid + unit * 0.2),
      mid,
      score: Math.round((weight + (kinds.size - 1) * 1.5) * 10) / 10,
      touches: group.filter((p) => p.touch).length,
      sources,
    });
    group = [];
  };
  for (const p of points) {
    // Cap cluster width so chains of nearby points don't merge into one huge band.
    if (group.length && p.price - group[0].price > unit) flush();
    group.push(p);
  }
  flush();

  const rank = (list: Zone[]) =>
    list
      .map((z) => ({ z, r: z.score / (1 + Math.abs(z.mid - price) / (unit * 8)) }))
      .sort((a, b) => b.r - a.r)
      .slice(0, 3)
      .map((x) => x.z)
      .sort((a, b) => Math.abs(a.mid - price) - Math.abs(b.mid - price));

  return {
    supports: rank(zones.filter((z) => z.mid < price)),
    resistances: rank(zones.filter((z) => z.mid >= price)),
  };
}
