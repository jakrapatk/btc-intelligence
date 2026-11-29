import { sma, lastValue } from './indicators';
import type { Candle } from './types';

export function cycleStats(monthly: Candle[], weekly: Candle[], price: number) {
  const ath = monthly.length ? Math.max(...monthly.map((c) => c.h)) : null;
  const wma200 = lastValue(sma(weekly.map((c) => c.c), 200));
  return {
    ath,
    athSince: monthly[0]?.t ?? null,
    drawdown: ath ? Math.min(0, price / ath - 1) : null,
    wma200,
    vsWma200: wma200 ? price / wma200 - 1 : null,
  };
}

export const LAST_HALVING = Date.UTC(2024, 3, 20);

/** Past major drawdowns on public record, for context only. Cycles need not repeat. */
export const PAST_DRAWDOWNS = [
  { peak: 'Dec 2013', depth: -0.85, recovery: 'about 3 years to a new high' },
  { peak: 'Dec 2017', depth: -0.84, recovery: 'about 3 years to a new high' },
  { peak: 'Nov 2021', depth: -0.77, recovery: 'about 28 months to a new high' },
];
