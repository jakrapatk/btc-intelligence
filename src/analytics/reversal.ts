import type { Analyses } from './analyse';
import { lastValue } from './indicators';
import { findPivots, zigzag } from './structure';
import type { Candle } from './types';
import type { Series } from './types';

export interface Check {
  label: string;
  met: boolean;
}
export interface Stage {
  title: string;
  met: boolean;
  checks: Check[];
}
export interface Reversal {
  stages: Stage[];
  /** Number of consecutive stages met, 0-5. */
  stage: number;
  invalidation: number | null;
  conflicts: string[];
  breakLevel: number | null;
}

/** Latest close above a then-known swing high that still holds, plus whether it was retested. */
export function structuralBreak(c: Candle[], atr: Series, lookback = 60) {
  const pivots = findPivots(c, 3);
  let found: { level: number; index: number } | null = null;
  for (let i = Math.max(1, c.length - lookback); i < c.length; i++) {
    const swings = zigzag(pivots, atr, i - 1, 1);
    const high = [...swings].reverse().find((p) => p.type === 'H');
    if (high && c[i - 1].c <= high.price && c[i].c > high.price) found = { level: high.price, index: i };
  }
  if (!found || c[c.length - 1].c < found.level) return null;
  let retested = false;
  for (let i = found.index + 1; i < c.length; i++) {
    if (c[i].l <= found.level + 0.5 * (atr[i] ?? 0) && c[i].c >= found.level) retested = true;
  }
  return { level: found.level, retested };
}

export function monitorReversal(a: Analyses): Reversal | null {
  const d = a['1d'];
  const w = a['1w'];
  const h4 = a['4h'];
  if (!d || d.candles.length < 60) return null;
  const c = d.candles;
  const n = c.length - 1;
  const close = c[n].c;
  const e20 = lastValue(d.ind.ema20);
  const e50 = lastValue(d.ind.ema50);
  const s200 = lastValue(d.ind.sma200);

  const low20 = Math.min(...c.slice(-25, -5).map((x) => x.l));
  const downVol = (from: number, to: number) => {
    const list = c.slice(from, to).filter((x) => x.c < x.o);
    return list.length ? list.reduce((s, x) => s + x.v, 0) / list.length : 0;
  };
  const selling: Check[] = [
    { label: 'No fresh 20-day low in the last 5 days', met: Math.min(...c.slice(-5).map((x) => x.l)) > low20 },
    { label: 'Daily MACD histogram recovering or positive', met: d.macd.histogramRecovery || (lastValue(d.ind.macd.hist) ?? -1) > 0 },
    { label: 'Recent daily bullish divergence', met: d.recentDivergences.some((x) => x.bias === 'bullish') },
    { label: 'Down-day volume lighter than the prior 10 days', met: downVol(-10, c.length) < downVol(-20, -10) },
  ];

  const h4e50 = h4 ? lastValue(h4.ind.ema50) : null;
  const early: Check[] = [
    {
      label: 'Higher low on 4H or daily',
      met:
        [h4, d].some((x) => {
          const low = x && [...x.structure.swings].reverse().find((p) => p.type === 'L');
          return low?.label === 'HL';
        }),
    },
    { label: '4H close above its EMA50', met: !!(h4 && h4e50 && h4.candles[h4.candles.length - 1].c > h4e50) },
  ];

  const brk = structuralBreak(c, d.ind.atr);
  const structural: Check[] = [
    { label: brk ? `Daily close broke swing high ${Math.round(brk.level).toLocaleString('en-US')}` : 'Daily close above a prior swing high', met: !!brk },
    { label: 'Broken level retested and held', met: !!brk?.retested },
  ];

  const we20 = w ? lastValue(w.ind.ema20) : null;
  const confirm: Check[] = [
    { label: 'Daily close above EMA50', met: !!(e50 && close > e50) },
    { label: 'Daily EMA20 above EMA50', met: !!(e20 && e50 && e20 > e50) },
    { label: 'Weekly close above weekly EMA20', met: !!(w && we20 && w.candles[w.candles.length - 1].c > we20) },
  ];

  const sustained: Check[] = [
    { label: 'Price above daily SMA200', met: !!(s200 && close > s200) },
    { label: 'Last 15 daily closes held above EMA50', met: c.slice(-15).every((x, i) => x.c > (d.ind.ema50[n - 14 + i] ?? Infinity)) },
    { label: 'Weekly structure not making lower highs and lows', met: !!w && (w.structure.trend === 'uptrend' || w.structure.trend === 'range') },
  ];

  const stages: Stage[] = [
    { title: 'Selling pressure weakens', checks: selling, met: selling.filter((x) => x.met).length >= 2 },
    { title: 'Early recovery / higher low', checks: early, met: early.every((x) => x.met) },
    { title: 'Structural break and retest', checks: structural, met: structural.every((x) => x.met) },
    { title: 'Daily and weekly confirmation', checks: confirm, met: confirm.every((x) => x.met) },
    { title: 'Sustained recovery', checks: sustained, met: sustained.every((x) => x.met) },
  ];
  let stage = 0;
  while (stage < stages.length && stages[stage].met) stage++;

  const conflicts: string[] = [];
  if (h4 && h4.trend !== 'n/a' && h4.trend !== d.trend) conflicts.push(`4H trend is ${h4.trend} but daily is ${d.trend}`);
  if (w && w.trend !== 'n/a' && w.trend !== d.trend) conflicts.push(`Daily trend is ${d.trend} but weekly is ${w.trend} (weekly dominates long-term)`);

  return {
    stages,
    stage,
    invalidation: d.structure.lastLow?.price ?? null,
    conflicts,
    breakLevel: brk?.level ?? d.structure.lastHigh?.price ?? null,
  };
}
