import { findDivergences, macdEvents, type Divergence } from './divergence';
import { computeIndicators, lastValue, type Indicators } from './indicators';
import { candlestickSignals, detectPatterns, DEFAULT_PATTERN_CONFIG, type CandleSignal, type Pattern, type PatternConfig } from './patterns';
import { analyseStructure, findPivots, zigzag, type Structure } from './structure';
import type { Candle, Timeframe } from './types';

export interface Analysis {
  tf: Timeframe;
  /** Closed candles only. */
  candles: Candle[];
  ind: Indicators;
  structure: Structure;
  divergences: Divergence[];
  /** Divergences recent enough to still matter. */
  recentDivergences: Divergence[];
  macd: ReturnType<typeof macdEvents>;
  patterns: Pattern[];
  candleSignals: CandleSignal[];
  trend: 'up' | 'down' | 'mixed' | 'n/a';
  volatility: 'low' | 'normal' | 'high' | 'n/a';
}

export function analyse(candles: Candle[], tf: Timeframe, cfg: PatternConfig = DEFAULT_PATTERN_CONFIG): Analysis {
  const ind = computeIndicators(candles, tf === '15m' || tf === '1h' || tf === '4h');
  const last = candles.length - 1;
  const pivots = findPivots(candles, cfg.pivotK);
  const swings = zigzag(pivots, ind.atr, last, 1);
  const structure = analyseStructure(candles, swings);
  const divergences = [
    ...findDivergences(swings, ind.rsi, 'RSI'),
    ...findDivergences(swings, ind.macd.line, 'MACD'),
  ].sort((a, b) => a.to.i - b.to.i);

  const close = candles[last]?.c;
  const e20 = lastValue(ind.ema20);
  const e50 = lastValue(ind.ema50);
  let trend: Analysis['trend'] = 'n/a';
  if (close && e20 && e50) {
    trend = close > e50 && e20 > e50 ? 'up' : close < e50 && e20 < e50 ? 'down' : 'mixed';
  }

  const pct = ind.atr.map((a, i) => (a === null ? null : a / candles[i].c)).filter((x): x is number => x !== null).slice(-250);
  let volatility: Analysis['volatility'] = 'n/a';
  if (pct.length >= 60) {
    const now = pct[pct.length - 1];
    const rank = pct.filter((x) => x <= now).length / pct.length;
    volatility = rank > 0.75 ? 'high' : rank < 0.25 ? 'low' : 'normal';
  }

  return {
    tf,
    candles,
    ind,
    structure,
    divergences,
    recentDivergences: divergences.filter((d) => last - d.detectedAt <= 15),
    macd: macdEvents(ind.macd.line, ind.macd.signal, ind.macd.hist),
    patterns: detectPatterns(candles, tf, cfg),
    candleSignals: candlestickSignals(candles),
    trend,
    volatility,
  };
}
export type Analyses = Partial<Record<Timeframe, Analysis>>;
