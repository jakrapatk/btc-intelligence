// Synthetic fixtures, used by tests only. Nothing here is ever shown in the app.
import type { Candle } from '../src/analytics/types';

const DAY = 86_400_000;
export const T0 = Date.UTC(2024, 0, 1);

/** Candles whose closes pass linearly through [barIndex, price] waypoints. */
export function path(points: [number, number][], opts: { wick?: number; volume?: (i: number) => number } = {}): Candle[] {
  const { wick = 0.5, volume = () => 100 } = opts;
  const closes: number[] = [];
  for (let k = 1; k < points.length; k++) {
    const [i0, p0] = points[k - 1];
    const [i1, p1] = points[k];
    for (let i = i0; i < i1; i++) closes.push(p0 + ((p1 - p0) * (i - i0)) / (i1 - i0));
  }
  closes.push(points[points.length - 1][1]);
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    return { t: T0 + i * DAY, o, c, h: Math.max(o, c) + wick, l: Math.min(o, c) - wick, v: volume(i) };
  });
}
