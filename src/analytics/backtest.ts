import { ema, macd, relativeVolume, rsi } from './indicators';
import type { Candle, Series } from './types';

export type Action = 'buy' | 'sell' | null;
export interface Strategy {
  name: string;
  signals: (c: Candle[]) => Action[];
}

const cross = (a: Series, b: Series): Action[] =>
  a.map((x, i) => {
    const y = b[i];
    const px = a[i - 1];
    const py = b[i - 1];
    if (x == null || y == null || px == null || py == null) return null;
    if (px <= py && x > y) return 'buy';
    if (px >= py && x < y) return 'sell';
    return null;
  });

export const STRATEGY_LIST: Strategy[] = [
  { name: 'EMA 20/50 crossover', signals: (c) => cross(ema(c.map((x) => x.c), 20), ema(c.map((x) => x.c), 50)) },
  {
    name: 'MACD signal crossover',
    signals: (c) => {
      const m = macd(c.map((x) => x.c));
      return cross(m.line, m.signal);
    },
  },
  {
    name: 'RSI recovery above 30, exit above 65',
    signals: (c) => {
      const r = rsi(c.map((x) => x.c));
      return r.map((v, i) => {
        const p = r[i - 1];
        if (v == null || p == null) return null;
        if (p < 30 && v >= 30) return 'buy';
        if (p < 65 && v >= 65) return 'sell';
        return null;
      });
    },
  },
  {
    name: '20-bar breakout with volume, exit on 10-bar low',
    signals: (c) => {
      const rv = relativeVolume(c);
      return c.map((x, i) => {
        if (i < 20) return null;
        if (x.c > Math.max(...c.slice(i - 20, i).map((y) => y.h)) && (rv[i] ?? 0) >= 1.2) return 'buy';
        if (x.c < Math.min(...c.slice(i - 10, i).map((y) => y.l))) return 'sell';
        return null;
      });
    },
  },
];

export interface Costs {
  fee: number;
  slippage: number;
}
export interface Trade {
  entryT: number;
  exitT: number;
  ret: number;
  bars: number;
}

export function maxDrawdown(equity: number[]): number {
  let peak = 0;
  let worst = 0;
  for (const v of equity) {
    peak = Math.max(peak, v);
    if (peak) worst = Math.min(worst, v / peak - 1);
  }
  return worst;
}

/**
 * Long/flat test. A signal seen at the close of bar i fills at the open of bar i+1,
 * so no decision ever uses information from the bar it trades on.
 */
export function run(c: Candle[], signals: Action[], costs: Costs, from = 0, to = c.length) {
  const friction = costs.fee + costs.slippage;
  let cash = 1;
  let units = 0;
  let entry: { price: number; i: number } | null = null;
  const trades: Trade[] = [];
  const equity: number[] = [];
  for (let i = from; i < to; i++) {
    const sig = i > from ? signals[i - 1] : null;
    if (sig === 'buy' && !entry) {
      const price = c[i].o * (1 + friction);
      units = cash / price;
      cash = 0;
      entry = { price, i };
    } else if (sig === 'sell' && entry) {
      const price = c[i].o * (1 - friction);
      cash = units * price;
      units = 0;
      trades.push({ entryT: c[entry.i].t, exitT: c[i].t, ret: price / entry.price - 1, bars: i - entry.i });
      entry = null;
    }
    equity.push(cash + units * c[i].c);
  }
  const wins = trades.filter((t) => t.ret > 0).length;
  return {
    trades,
    wins,
    total: equity.length ? equity[equity.length - 1] - 1 : 0,
    maxDrawdown: maxDrawdown(equity),
    /** Losing trades closed within five bars: a proxy for false signals. */
    quickFailures: trades.filter((t) => t.ret < 0 && t.bars <= 5).length,
    openPosition: !!entry,
  };
}

export function buyAndHold(c: Candle[], costs: Costs, from = 0, to = c.length) {
  if (to - from < 2) return { total: 0, maxDrawdown: 0 };
  const entry = c[from].o * (1 + costs.fee + costs.slippage);
  const equity = c.slice(from, to).map((x) => x.c / entry);
  return { total: equity[equity.length - 1] - 1, maxDrawdown: maxDrawdown(equity) };
}

/** Equal buys every `every` bars; return is on the money actually invested. */
export function dcaBenchmark(c: Candle[], costs: Costs, every: number, from = 0, to = c.length) {
  let units = 0;
  let invested = 0;
  for (let i = from; i < to; i += every) {
    units += 1 / (c[i].o * (1 + costs.fee + costs.slippage));
    invested += 1;
  }
  return { total: invested ? (units * c[to - 1].c) / invested - 1 : 0, buys: invested };
}

export function backtest(c: Candle[], strategy: Strategy, costs: Costs, dcaEvery: number) {
  const signals = strategy.signals(c);
  const split = Math.floor(c.length * 0.7);
  const window = (from: number, to: number) => ({
    from: c[from]?.t ?? 0,
    to: c[to - 1]?.t ?? 0,
    result: run(c, signals, costs, from, to),
    hold: buyAndHold(c, costs, from, to),
    dca: dcaBenchmark(c, costs, dcaEvery, from, to),
  });
  return { name: strategy.name, train: window(0, split), test: window(split, c.length) };
}
