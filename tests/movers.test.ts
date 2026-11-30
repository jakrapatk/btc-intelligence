import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../src/analytics/context';
import { marketMovers } from '../src/analytics/movers';

const NOW = Date.UTC(2026, 10, 30);
/** Daily points for 40 days, flat at `from` until the last day, which is `to`. */
const step = (from: number, to: number, lagDays = 1) =>
  Array.from({ length: 40 }, (_, i) => ({ t: NOW - (39 - i + lagDays) * DAY_MS, v: i === 39 ? to : from }));

describe('what is moving', () => {
  it('separates what fits a fall from what points the other way', () => {
    const m = marketMovers(
      { btc: step(100, 90), eth: step(100, 90.5), macro: { DGS10: step(4.5, 4.8), DTWEXBGS: step(100, 98) }, stablecoins: step(100, 100) },
      7,
      NOW,
    );
    expect(m.headline).toBe('Bitcoin fell 10.0% over 7 days.');
    expect(m.reading).toEqual([
      'Consistent with the move: US 10-year yield +0.30 pts.',
      'Pointing the other way: US dollar (broad index) -2.0%.',
      'Ether moved much like bitcoin, which suggests something affecting crypto broadly.',
    ]);
    expect(m.rows.find((r) => r.label === 'Stablecoin supply')!.effect).toBe('little change');
  });

  it('admits when nothing tracked explains the move', () => {
    const m = marketMovers({ btc: step(100, 110), eth: null, macro: null, stablecoins: null }, 7, NOW);
    expect(m.reading[0]).toMatch(/^Nothing tracked here fits/);
  });

  it('ignores stale series instead of treating them as current', () => {
    const m = marketMovers({ btc: step(100, 90), eth: null, macro: { DGS10: step(4.5, 4.8, 20) }, stablecoins: null }, 7, NOW);
    expect(m.rows.find((r) => r.label === 'US 10-year yield')!.effect).toBe('no recent data');
  });

  it('shows oil as background, never as a cause', () => {
    const m = marketMovers({ btc: step(100, 90), eth: null, macro: { DCOILBRENTEU: step(100, 80) }, stablecoins: null }, 30, NOW);
    expect(m.rows.find((r) => r.label === 'Brent oil')!.effect).toBe('background');
  });
});
