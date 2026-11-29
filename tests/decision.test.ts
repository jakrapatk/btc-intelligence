import { describe, expect, it } from 'vitest';
import type { Analyses } from '../src/analytics/analyse';
import { stance, type Lens } from '../src/analytics/decision';
import type { Reversal } from '../src/analytics/reversal';
import { buyAndHold, maxDrawdown, run } from '../src/analytics/backtest';
import { composite, DEFAULT_WEIGHTS, type Signal } from '../src/analytics/evidence';
import { liquidityProxy } from '../src/analytics/macro';
import { DEFAULT_PORTFOLIO, ordersFor, outcome } from '../src/analytics/portfolio';
import { path } from './helpers';

const signal = (category: Signal['category'], value: number, group = 'g'): Signal => ({ category, group, value, label: 'x', detail: '', source: '' });

describe('composite score', () => {
  it('is suppressed below minimum coverage but still gives the technical-only score', () => {
    const r = composite([signal('technical', 1)], DEFAULT_WEIGHTS, 0.6);
    expect(r.score).toBeNull();
    expect(r.technicalScore).toBe(100);
    expect(r.coverage).toBeCloseTo(0.25);
  });

  it('does not treat missing categories as neutral', () => {
    const r = composite([signal('technical', 1), signal('onchain', 1), signal('macro', 1)], DEFAULT_WEIGHTS, 0.6);
    expect(r.score).toBe(100);
  });

  it('averages correlated signals within a group first', () => {
    const r = composite([signal('technical', 1, 'a'), signal('technical', 1, 'a'), signal('technical', -1, 'b')], DEFAULT_WEIGHTS, 0);
    expect(r.technicalScore).toBe(0);
  });
});

describe('portfolio arithmetic', () => {
  const p = { ...DEFAULT_PORTFOLIO, btc: 1, avgCost: 100, cash: 100, feePct: 0, tranches: 2, maxDrawdown: 0.3 };
  const lv = { price: 100, supports: [80, 60], breakout: 120, confirmation: 140 };

  it('computes weighted average entry, cash and value', () => {
    const o = outcome(p, ordersFor('Staged support buys', p, lv, 70), 70, 100);
    expect(o.bought).toBeCloseTo(50 / 80);
    expect(o.remainingCash).toBe(50);
    expect(o.averageEntry).toBeCloseTo(150 / 1.625);
    expect(o.value).toBeCloseTo(1.625 * 70 + 50);
    expect(o.change).toBeCloseTo(o.value / 200 - 1);
    expect(o.breachesLimit).toBe(false);
  });

  it('flags a breach of the drawdown limit and applies fees', () => {
    expect(outcome(p, [], 20, 100).breachesLimit).toBe(true);
    expect(outcome({ ...p, feePct: 1 }, [{ price: 100, cash: 100 }], 100, 100).bought).toBeCloseTo(0.99);
  });

  it('does not buy on breakout if the level is never reached', () => {
    expect(ordersFor('Breakout and retest', p, lv, 90)).toEqual([]);
    expect(ordersFor('Fixed DCA', p, lv, 80).map((o) => o.price)).toEqual([90, 80]);
  });
});

describe('backtest', () => {
  const c = path([[0, 100], [10, 200]]);

  it('fills on the bar after the signal', () => {
    const signals = c.map((_, i) => (i === 2 ? 'buy' : i === 5 ? 'sell' : null)) as ('buy' | 'sell' | null)[];
    const r = run(c, signals, { fee: 0, slippage: 0 });
    expect(r.trades[0].entryT).toBe(c[3].t);
    expect(r.trades[0].exitT).toBe(c[6].t);
    expect(r.total).toBeCloseTo(c[6].o / c[3].o - 1);
  });

  it('charges costs and measures drawdown', () => {
    expect(buyAndHold(c, { fee: 0.01, slippage: 0 }).total).toBeLessThan(buyAndHold(c, { fee: 0, slippage: 0 }).total);
    expect(maxDrawdown([1, 2, 1, 3])).toBe(-0.5);
  });
});

describe('liquidity proxy', () => {
  it('converts units to billions', () => {
    const t = Date.UTC(2026, 0, 7);
    const r = liquidityProxy({ WALCL: [{ t, v: 7_000_000 }], WTREGEN: [{ t, v: 800_000 }], RRPONTSYD: [{ t, v: 200 }] });
    expect(r).toEqual([{ t, v: 6000 }]);
  });
});

describe('stance', () => {
  const analyses = { '1d': { trend: 'down', structure: { trend: 'range', bos: null } }, '1w': { trend: 'down' } } as unknown as Analyses;
  const ls = [{ value: 'Mixed' }, {}, { value: 'Higher than usual' }] as unknown as Lens[];
  const rev = (stage: number) => ({ stage }) as Reversal;

  it('waits in a downtrend until there is an early recovery, even when cheap', () => {
    expect(stance(analyses, rev(1), ls).name).toBe('Wait');
    expect(stance(analyses, rev(2), ls).name).toBe('Accumulate gradually');
  });
});
