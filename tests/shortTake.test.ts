import { describe, expect, it } from 'vitest';
import type { Analyses } from '../src/analytics/analyse';
import { closeTime } from '../src/analytics/candles';
import { shortTake } from '../src/analytics/shortTake';

const T = Date.UTC(2026, 10, 30, 8, 0);
const frame = (trend: string, swings: { type: 'H' | 'L'; price: number }[] = []) => ({
  trend,
  candles: [{ t: T }],
  structure: { swings },
  recentDivergences: [],
});

describe('short-term reading', () => {
  it('lets 1H lead and 15M only time it', () => {
    const a = { '15m': frame('up'), '1h': frame('down'), '4h': frame('up') } as unknown as Analyses;
    const take = shortTake(a, 100);
    expect(take.verdict).toBe('Bounce inside a 1H downtrend, not a turn yet.');
    expect(take.context[0]).toContain('goes against it');
  });

  it('names the nearest level on each side as a condition', () => {
    const a = {
      '15m': frame('up', [{ type: 'H', price: 104 }, { type: 'H', price: 102 }, { type: 'L', price: 98 }, { type: 'L', price: 101 }]),
      '1h': frame('up', [{ type: 'H', price: 110 }]),
    } as unknown as Analyses;
    expect(shortTake(a, 100).levels).toEqual(['Stronger if: 15M closes above $102, then 1H closes above $110', 'Weaker if: 15M closes below $98']);
  });

  it('lists the nearer level first whichever timeframe it is from', () => {
    const a = { '15m': frame('up', [{ type: 'H', price: 110 }]), '1h': frame('up', [{ type: 'H', price: 103 }]) } as unknown as Analyses;
    expect(shortTake(a, 100).levels).toEqual(['Stronger if: 1H closes above $103, then 15M closes above $110']);
  });

  it('points to the close of the forming 15-minute candle', () => {
    const a = { '15m': frame('up'), '1h': frame('up') } as unknown as Analyses;
    expect(shortTake(a, 100).nextCheck).toBe(T + 30 * 60_000);
    expect(closeTime(T, '15m')).toBe(T + 15 * 60_000);
  });

  it('says so when data is missing', () => {
    expect(shortTake({}, 100).verdict).toBe('Not enough data for a short-term reading.');
  });
});
