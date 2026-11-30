import type { Candle, Timeframe } from './types';

const HOUR = 3_600_000;
const QUARTER = HOUR / 4;
const DAY = 24 * HOUR;

/** UTC start of the bucket containing `t`. Weeks start Monday, months on the 1st. */
export function bucketStart(t: number, tf: Timeframe): number {
  if (tf === '15m') return Math.floor(t / QUARTER) * QUARTER;
  if (tf === '1h') return Math.floor(t / HOUR) * HOUR;
  if (tf === '4h') return Math.floor(t / (4 * HOUR)) * 4 * HOUR;
  const day = Math.floor(t / DAY) * DAY;
  if (tf === '1d') return day;
  const d = new Date(day);
  if (tf === '1w') return day - ((d.getUTCDay() + 6) % 7) * DAY;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

export function closeTime(openTime: number, tf: Timeframe): number {
  if (tf === '15m') return openTime + QUARTER;
  if (tf === '1h') return openTime + HOUR;
  if (tf === '4h') return openTime + 4 * HOUR;
  if (tf === '1d') return openTime + DAY;
  if (tf === '1w') return openTime + 7 * DAY;
  const d = new Date(openTime);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}

/** Sort by time and keep the last copy of each timestamp. */
export function dedupe(candles: Candle[]): Candle[] {
  const byTime = new Map<number, Candle>();
  for (const c of candles) byTime.set(c.t, c);
  return [...byTime.values()].sort((a, b) => a.t - b.t);
}

/** Combine smaller candles into larger ones. Input must be from one venue and sorted. */
export function aggregate(candles: Candle[], tf: Timeframe): Candle[] {
  const out: Candle[] = [];
  for (const c of candles) {
    const t = bucketStart(c.t, tf);
    const last = out[out.length - 1];
    if (last && last.t === t) {
      last.h = Math.max(last.h, c.h);
      last.l = Math.min(last.l, c.l);
      last.c = c.c;
      last.v += c.v;
    } else {
      out.push({ ...c, t });
    }
  }
  // A first bucket that starts mid-way would be a partial candle posing as a full one.
  if (candles.length && out.length && bucketStart(candles[0].t, tf) !== candles[0].t) out.shift();
  return out;
}

/** Split off the still-forming candle: signals only ever use closed ones. */
export function splitClosed(candles: Candle[], tf: Timeframe, now: number): { closed: Candle[]; live: Candle | null } {
  const last = candles[candles.length - 1];
  if (last && closeTime(last.t, tf) > now) return { closed: candles.slice(0, -1), live: last };
  return { closed: candles, live: null };
}
