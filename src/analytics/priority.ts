import type { Analyses } from './analyse';
import { closeTime } from './candles';
import { lastValue } from './indicators';
import { isActive, type Pattern } from './patterns';
import type { Timeframe } from './types';

/** Within a tier, the timeframes that matter most for a spot investor come first. */
const TF_ORDER: Timeframe[] = ['1d', '4h', '1w', '1h', '1M'];
export const TIER_LABEL = ['Watch now', 'Watch next', 'Background'] as const;

export interface Ranked {
  rank: number;
  tier: 0 | 1 | 2;
  pattern: Pattern;
  /** The price that would change the pattern's state, and which side of it matters. */
  level: number;
  side: 'above' | 'below';
  /** Fraction of price between now and the level. */
  distance: number;
  /** Same gap measured in typical candle ranges (ATR) of that timeframe. */
  distanceAtr: number;
  /** Live price is already past the level but no candle has closed there. */
  beyond: boolean;
  /** When the current candle closes: the next time the status can change. */
  nextClose: number;
  /** Finished breakouts on this timeframe in the loaded history. Counts, not odds. */
  record: { reached: number; failed: number };
  why: string;
}

/**
 * Order patterns by how urgently they deserve a look. This ranks closeness and freshness;
 * it says nothing about how likely a pattern is to succeed.
 */
export function rankPatterns(a: Analyses, price: number, order: Timeframe[] = TF_ORDER): Ranked[] {
  const list: Omit<Ranked, 'rank'>[] = [];
  for (const tf of order) {
    const x = a[tf];
    if (!x?.candles.length) continue;
    const last = x.candles.length - 1;
    const atr = lastValue(x.ind.atr) || price * 0.02;
    const record = {
      reached: x.patterns.filter((p) => p.status === 'target hit').length,
      failed: x.patterns.filter((p) => p.status === 'failed').length,
    };
    const nextClose = closeTime(closeTime(x.candles[last].t, tf), tf);
    for (const pattern of x.patterns.filter(isActive)) {
      const broken = pattern.breakoutIndex !== null;
      let level: number;
      let side: 'above' | 'below';
      if (broken) {
        // After a breakout the thing to watch is whether the broken edge holds.
        level = pattern.direction === 'up' ? pattern.upLevel : pattern.downLevel;
        side = pattern.direction === 'up' ? 'below' : 'above';
      } else {
        const options = [
          ...(pattern.targetUp ? [{ level: pattern.upLevel, side: 'above' as const }] : []),
          ...(pattern.targetDown ? [{ level: pattern.downLevel, side: 'below' as const }] : []),
        ];
        if (!options.length) continue;
        ({ level, side } = options.sort((p, q) => Math.abs(p.level - price) - Math.abs(q.level - price))[0]);
      }
      const beyond = side === 'above' ? price > level : price < level;
      const distance = Math.abs(level - price) / price;
      const distanceAtr = Math.abs(level - price) / atr;
      const age = broken ? last - pattern.breakoutIndex! : 0;

      let tier: Ranked['tier'];
      let why: string;
      if (broken) {
        tier = pattern.status === 'retest' || age <= 3 ? 0 : age <= 12 ? 1 : 2;
        why = pattern.status === 'retest' ? 'Retesting the broken level' : age === 0 ? 'Just broke out' : `Broke out ${age} candle${age === 1 ? '' : 's'} ago`;
      } else if (pattern.status === 'attempted') {
        tier = 0;
        why = 'Already trying to break';
      } else {
        tier = beyond || distanceAtr <= 1 ? 0 : distanceAtr <= 3 ? 1 : 2;
        why = beyond
          ? 'Price is past the trigger, waiting for a candle close'
          : distanceAtr <= 1
            ? 'Trigger is within one normal candle'
            : distanceAtr <= 3
              ? 'Trigger is a few candles of movement away'
              : 'Trigger is far away';
      }
      list.push({ tier, pattern, level, side, distance, distanceAtr, beyond, nextClose, record, why });
    }
  }
  return list
    .sort((p, q) => p.tier - q.tier || order.indexOf(p.pattern.tf) - order.indexOf(q.pattern.tf) || p.distanceAtr - q.distanceAtr)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}
