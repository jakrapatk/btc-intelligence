import type { Candle, Series } from './types';

const empty = (n: number): Series => new Array<number | null>(n).fill(null);

export function sma(values: Series, period: number): Series {
  const out = empty(values.length);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null) {
      sum = 0;
      count = 0;
      continue;
    }
    sum += v;
    count++;
    if (count > period) {
      sum -= values[i - period] as number;
      count--;
    }
    if (count === period) out[i] = sum / period;
  }
  return out;
}

/** Smoothed average seeded with an SMA of the first `period` values. */
function smooth(values: Series, period: number, alpha: number): Series {
  const out = empty(values.length);
  const start = values.findIndex((v) => v !== null);
  if (start < 0 || start + period > values.length) return out;
  let prev = 0;
  for (let i = start; i < start + period; i++) prev += values[i] as number;
  prev /= period;
  out[start + period - 1] = prev;
  for (let i = start + period; i < values.length; i++) {
    prev += alpha * ((values[i] as number) - prev);
    out[i] = prev;
  }
  return out;
}

export const ema = (values: Series, period: number): Series => smooth(values, period, 2 / (period + 1));
/** Wilder smoothing, used by RSI, ATR and ADX. */
export const rma = (values: Series, period: number): Series => smooth(values, period, 1 / period);

export function rsi(closes: number[], period = 14): Series {
  const gains: Series = closes.map((c, i) => (i ? Math.max(c - closes[i - 1], 0) : null));
  const losses: Series = closes.map((c, i) => (i ? Math.max(closes[i - 1] - c, 0) : null));
  const g = rma(gains, period);
  const l = rma(losses, period);
  return closes.map((_, i) => {
    const up = g[i];
    const down = l[i];
    if (up === null || down === null) return null;
    if (down === 0) return up === 0 ? 50 : 100;
    return 100 - 100 / (1 + up / down);
  });
}

export function macd(closes: number[], fast = 12, slow = 26, signal = 9) {
  const f = ema(closes, fast);
  const s = ema(closes, slow);
  const line: Series = closes.map((_, i) => (f[i] === null || s[i] === null ? null : f[i]! - s[i]!));
  const sig = ema(line, signal);
  const hist: Series = line.map((v, i) => (v === null || sig[i] === null ? null : v - sig[i]!));
  return { line, signal: sig, hist };
}

export function trueRange(c: Candle[]): Series {
  return c.map((x, i) =>
    i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - c[i - 1].c), Math.abs(x.l - c[i - 1].c)),
  );
}

export const atr = (c: Candle[], period = 14): Series => rma(trueRange(c), period);

export function adx(c: Candle[], period = 14) {
  const plusDM: Series = [null];
  const minusDM: Series = [null];
  const tr = trueRange(c);
  tr[0] = null;
  for (let i = 1; i < c.length; i++) {
    const up = c[i].h - c[i - 1].h;
    const down = c[i - 1].l - c[i].l;
    plusDM.push(up > down && up > 0 ? up : 0);
    minusDM.push(down > up && down > 0 ? down : 0);
  }
  const atrS = rma(tr, period);
  const p = rma(plusDM, period);
  const m = rma(minusDM, period);
  const plusDI: Series = c.map((_, i) => (atrS[i] && p[i] !== null ? (100 * p[i]!) / atrS[i]! : null));
  const minusDI: Series = c.map((_, i) => (atrS[i] && m[i] !== null ? (100 * m[i]!) / atrS[i]! : null));
  const dx: Series = c.map((_, i) => {
    const a = plusDI[i];
    const b = minusDI[i];
    if (a === null || b === null) return null;
    return a + b === 0 ? 0 : (100 * Math.abs(a - b)) / (a + b);
  });
  return { adx: rma(dx, period), plusDI, minusDI };
}

export function bollinger(closes: number[], period = 20, mult = 2) {
  const mid = sma(closes, period);
  const upper = empty(closes.length);
  const lower = empty(closes.length);
  for (let i = period - 1; i < closes.length; i++) {
    const m = mid[i]!;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) sq += (closes[j] - m) ** 2;
    const sd = Math.sqrt(sq / period);
    upper[i] = m + mult * sd;
    lower[i] = m - mult * sd;
  }
  return { mid, upper, lower };
}

export function obv(c: Candle[]): number[] {
  let total = 0;
  return c.map((x, i) => {
    if (i) total += x.c > c[i - 1].c ? x.v : x.c < c[i - 1].c ? -x.v : 0;
    return total;
  });
}

/** Volume divided by the average of the previous `period` bars (current bar excluded). */
export function relativeVolume(c: Candle[], period = 20): Series {
  const avg = sma(c.map((x) => x.v), period);
  return c.map((x, i) => (i > 0 && avg[i - 1] ? x.v / avg[i - 1]! : null));
}

/** VWAP reset each UTC day. Only meaningful on intraday candles. */
export function sessionVwap(c: Candle[]): Series {
  let day = -1;
  let pv = 0;
  let vol = 0;
  return c.map((x) => {
    const d = Math.floor(x.t / 86_400_000);
    if (d !== day) {
      day = d;
      pv = 0;
      vol = 0;
    }
    pv += ((x.h + x.l + x.c) / 3) * x.v;
    vol += x.v;
    return vol ? pv / vol : null;
  });
}

export function stochRsi(closes: number[], period = 14, k = 3, d = 3) {
  const r = rsi(closes, period);
  const raw: Series = r.map((v, i) => {
    if (v === null || i < period - 1) return null;
    const w = r.slice(i - period + 1, i + 1);
    if (w.some((x) => x === null)) return null;
    const lo = Math.min(...(w as number[]));
    const hi = Math.max(...(w as number[]));
    return hi === lo ? 50 : (100 * (v - lo)) / (hi - lo);
  });
  const kLine = sma(raw, k);
  return { k: kLine, d: sma(kLine, d) };
}

export function computeIndicators(c: Candle[], intraday: boolean) {
  const closes = c.map((x) => x.c);
  return {
    rsi: rsi(closes),
    macd: macd(closes),
    sma20: sma(closes, 20),
    sma50: sma(closes, 50),
    sma100: sma(closes, 100),
    sma200: sma(closes, 200),
    ema20: ema(closes, 20),
    ema50: ema(closes, 50),
    ema100: ema(closes, 100),
    ema200: ema(closes, 200),
    atr: atr(c),
    adx: adx(c),
    bb: bollinger(closes),
    obv: obv(c),
    relVol: relativeVolume(c),
    vwap: intraday ? sessionVwap(c) : null,
    stoch: stochRsi(closes),
  };
}
export type Indicators = ReturnType<typeof computeIndicators>;

export const lastValue = (s: Series): number | null => (s.length ? s[s.length - 1] : null);
