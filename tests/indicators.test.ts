import { describe, expect, it } from 'vitest';
import { adx, atr, bollinger, ema, macd, obv, relativeVolume, rsi, sessionVwap, sma } from '../src/analytics/indicators';
import { path, T0 } from './helpers';

describe('indicators against known values', () => {
  it('SMA and EMA', () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
    // Seed = mean(1,2,3) = 2, alpha 0.5
    expect(ema([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it('shows insufficient history as null', () => {
    expect(sma([1, 2, 3], 200).every((v) => v === null)).toBe(true);
  });

  it('Wilder RSI matches the classic worked example', () => {
    const closes = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.0];
    const r = rsi(closes, 14);
    expect(r[13]).toBeNull();
    expect(r[14]).toBeCloseTo(70.46, 1);
    expect(r[15]).toBeCloseTo(66.25, 1);
  });

  it('MACD is zero on a flat series and positive in a rise', () => {
    expect(macd(new Array(60).fill(10)).hist[59]).toBeCloseTo(0);
    expect(macd(Array.from({ length: 60 }, (_, i) => i)).line[59]!).toBeGreaterThan(0);
  });

  it('ATR of constant-range bars equals the range', () => {
    const c = Array.from({ length: 30 }, (_, i) => ({ t: T0 + i, o: 10, h: 11, l: 9, c: 10, v: 1 }));
    expect(atr(c)[29]).toBeCloseTo(2);
    expect(adx(c).adx[29]).toBeCloseTo(0);
  });

  it('Bollinger, OBV, relative volume', () => {
    const b = bollinger([2, 4, 4, 4, 5, 5, 7, 9], 8, 2);
    expect(b.mid[7]).toBe(5);
    expect(b.upper[7]).toBe(9);
    const c = path([[0, 10], [2, 12], [3, 11]], { volume: (i) => (i === 3 ? 300 : 100) });
    expect(obv(c)).toEqual([0, 100, 200, -100]);
    expect(relativeVolume(c, 3)[3]).toBe(3);
  });

  it('session VWAP resets each UTC day', () => {
    const bar = (t: number, price: number) => ({ t, o: price, h: price, l: price, c: price, v: 1 });
    expect(sessionVwap([bar(T0, 10), bar(T0 + 3_600_000, 20), bar(T0 + 86_400_000, 50)])).toEqual([10, 15, 50]);
  });
});
