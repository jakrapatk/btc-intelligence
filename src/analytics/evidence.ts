import type { Analyses } from './analyse';
import { changeOver, diffOver, isFresh, type Context } from './context';
import type { cycleStats } from './cycle';
import { lastValue } from './indicators';
import { liquidityProxy } from './macro';

export type Category = 'technical' | 'onchain' | 'macro' | 'derivatives' | 'institutional' | 'sentiment' | 'cycle';
export type Weights = Record<Category, number>;

/** Unvalidated starting points. Editable in Settings. */
export const DEFAULT_WEIGHTS: Weights = {
  technical: 25,
  onchain: 20,
  macro: 20,
  derivatives: 15,
  institutional: 10,
  sentiment: 5,
  cycle: 5,
};

export const CATEGORY_LABEL: Record<Category, string> = {
  technical: 'Technical',
  onchain: 'On-chain',
  macro: 'Macro / liquidity',
  derivatives: 'Derivatives',
  institutional: 'Institutional',
  sentiment: 'Sentiment',
  cycle: 'Historical cycle',
};

export interface Signal {
  category: Category;
  /** Correlated signals share a group and are averaged first, to limit double counting. */
  group: string;
  label: string;
  /** -1 bearish … +1 bullish. */
  value: number;
  detail: string;
  source: string;
}

const pct = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
const side = (v: number, band: number) => (v > band ? 1 : v < -band ? -1 : 0);

export function collectSignals(a: Analyses, ctx: Context, cycle: ReturnType<typeof cycleStats>, now: number): Signal[] {
  const out: Signal[] = [];
  const add = (category: Category, group: string, label: string, value: number, detail: string, source: string) =>
    out.push({ category, group, label, value, detail, source });

  const d = a['1d'];
  const w = a['1w'];
  if (d && d.candles.length) {
    const n = d.candles.length - 1;
    const close = d.candles[n].c;
    const src = 'Spot candles';
    if (d.trend !== 'n/a') add('technical', 'trend', `Daily trend ${d.trend}`, d.trend === 'up' ? 1 : d.trend === 'down' ? -1 : 0, 'Close and EMA20 vs EMA50', src);
    if (w && w.trend !== 'n/a') add('technical', 'trend', `Weekly trend ${w.trend}`, w.trend === 'up' ? 1 : w.trend === 'down' ? -1 : 0, 'Close and EMA20 vs EMA50', src);
    const s200 = lastValue(d.ind.sma200);
    if (s200) add('technical', 'trend', `Price ${close > s200 ? 'above' : 'below'} 200-day SMA`, close > s200 ? 1 : -1, pct(close / s200 - 1), src);
    const r = lastValue(d.ind.rsi);
    if (r !== null) add('technical', 'momentum', `Daily RSI ${r.toFixed(0)}`, r > 55 ? 1 : r < 45 ? -1 : 0, 'Above 55 bullish, below 45 bearish', src);
    const h = lastValue(d.ind.macd.hist);
    if (h !== null) add('technical', 'momentum', `Daily MACD ${h > 0 ? 'above' : 'below'} signal`, h > 0 ? 0.5 : -0.5, 'Histogram sign', src);
    if (d.structure.trend !== 'unknown') {
      add('technical', 'structure', `Daily structure: ${d.structure.trend}`, d.structure.trend === 'uptrend' ? 1 : d.structure.trend === 'downtrend' ? -1 : 0, 'Swing highs and lows', src);
    }
    if (n >= 20) {
      const total = d.candles.slice(-20).reduce((s, x) => s + x.v, 0);
      const flow = total ? (d.ind.obv[n] - d.ind.obv[n - 20]) / total : 0;
      add('technical', 'volume', `20-day volume flow ${flow > 0 ? 'positive' : 'negative'}`, side(flow, 0.08), `OBV change ${pct(flow)} of volume`, src);
    }
  }

  if (isFresh(ctx.mvrv, now)) {
    const v = ctx.mvrv.data![ctx.mvrv.data!.length - 1].v;
    add('onchain', 'valuation', `MVRV ${v.toFixed(2)}`, v < 1 ? 1 : v < 1.5 ? 0.5 : v > 3 ? -1 : 0, 'Below 1: market value under aggregate cost basis', ctx.mvrv.source);
  }
  for (const [s, label] of [
    [ctx.activeAddresses, 'Active addresses'],
    [ctx.hashrate, 'Hash rate'],
  ] as const) {
    if (!isFresh(s, now)) continue;
    const ch = changeOver(s.data!, 90);
    if (ch !== null) add('onchain', 'network', `${label} 90-day change`, side(ch, 0.05) * 0.5, pct(ch), s.source);
  }

  if (isFresh(ctx.macro, now)) {
    const series = ctx.macro.data!;
    const src = ctx.macro.source;
    const liq = changeOver(liquidityProxy(series), 91);
    if (liq !== null) add('macro', 'liquidity', 'US liquidity proxy, 13 weeks', side(liq, 0.01), pct(liq), src);
    const ry = series.DFII10 ? diffOver(series.DFII10, 91) : null;
    if (ry !== null) add('macro', 'rates', '10-year real yield, 13 weeks', -side(ry, 0.15), `${ry >= 0 ? '+' : ''}${ry.toFixed(2)} pts`, src);
    const usd = series.DTWEXBGS ? changeOver(series.DTWEXBGS, 91) : null;
    if (usd !== null) add('macro', 'dollar', 'Broad dollar index, 13 weeks', -side(usd, 0.015), pct(usd), src);
  }
  if (isFresh(ctx.stablecoins, now)) {
    const ch = changeOver(ctx.stablecoins.data!, 30);
    if (ch !== null) add('macro', 'liquidity', 'Stablecoin supply, 30 days', side(ch, 0.01), pct(ch), ctx.stablecoins.source);
  }

  if (isFresh(ctx.funding, now)) {
    const recent = ctx.funding.data!.slice(-21);
    const avg = recent.reduce((s, p) => s + p.v, 0) / recent.length;
    add('derivatives', 'funding', 'Funding, 7-day average', avg > 0.0003 ? -1 : avg < 0 ? 0.5 : 0, `${(avg * 100).toFixed(4)}% per 8h`, ctx.funding.source);
  }
  if (isFresh(ctx.openInterest, now) && d) {
    const oi = changeOver(ctx.openInterest.data!, 7);
    const n = d.candles.length - 1;
    if (oi !== null && n >= 7) {
      const px = d.candles[n].c / d.candles[n - 7].c - 1;
      const leveraged = oi > 0.05 && px > 0.02;
      const flush = oi < -0.05 && px < 0;
      add(
        'derivatives',
        'positioning',
        leveraged ? 'Rally with rising open interest (leverage-led hypothesis)' : flush ? 'Falling price and open interest (deleveraging hypothesis)' : 'Open interest 7-day change',
        leveraged ? -0.5 : flush ? 0.25 : 0,
        `OI ${pct(oi)}, price ${pct(px)}`,
        ctx.openInterest.source,
      );
    }
  }

  if (isFresh(ctx.fearGreed, now)) {
    const v = ctx.fearGreed.data!.value;
    add('sentiment', 'sentiment', `Fear & Greed ${v} (${ctx.fearGreed.data!.label})`, v <= 25 ? 0.5 : v >= 75 ? -0.5 : 0, 'Read contrarian at extremes', ctx.fearGreed.source);
  }

  if (cycle.vsWma200 !== null) {
    add('cycle', 'valuation', `Price ${cycle.vsWma200 >= 0 ? 'above' : 'below'} 200-week SMA`, cycle.vsWma200 < 0.2 ? 0.5 : cycle.vsWma200 > 1.5 ? -0.5 : 0, pct(cycle.vsWma200), 'Weekly candles');
  }
  if (cycle.drawdown !== null) {
    add('cycle', 'drawdown', 'Drawdown from record high', cycle.drawdown < -0.5 ? 0.5 : cycle.drawdown > -0.1 ? -0.5 : 0, pct(cycle.drawdown), 'Monthly candles');
  }
  return out;
}

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

export function categoryScore(signals: Signal[], category: Category): number | null {
  const mine = signals.filter((s) => s.category === category);
  if (!mine.length) return null;
  const groups = [...new Set(mine.map((s) => s.group))];
  return mean(groups.map((g) => mean(mine.filter((s) => s.group === g).map((s) => s.value))));
}

export function composite(signals: Signal[], weights: Weights, minCoverage: number) {
  const categories = (Object.keys(weights) as Category[]).map((c) => ({
    category: c,
    weight: weights[c],
    score: categoryScore(signals, c),
    count: signals.filter((s) => s.category === c).length,
  }));
  const total = categories.reduce((s, c) => s + c.weight, 0);
  const seen = categories.filter((c) => c.score !== null && c.weight > 0);
  const used = seen.reduce((s, c) => s + c.weight, 0);
  const coverage = total ? used / total : 0;
  const raw = used ? seen.reduce((s, c) => s + c.score! * c.weight, 0) / used : null;
  const technical = categories.find((c) => c.category === 'technical')!.score;
  return {
    categories,
    coverage,
    /** -100 … +100, suppressed below minimum coverage. A weighting of evidence, not a probability. */
    score: raw !== null && coverage >= minCoverage ? Math.round(raw * 100) : null,
    technicalScore: technical === null ? null : Math.round(technical * 100),
  };
}
export type Composite = ReturnType<typeof composite>;
