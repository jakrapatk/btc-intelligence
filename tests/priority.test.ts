import { describe, expect, it } from 'vitest';
import type { Analyses } from '../src/analytics/analyse';
import { rankPatterns } from '../src/analytics/priority';

const T = Date.UTC(2026, 0, 5);
const pattern = (tf: string, over: object) => ({
  id: `${tf}${JSON.stringify(over)}`, tf, status: 'forming', breakoutIndex: null, direction: null,
  upLevel: 110, downLevel: 90, targetUp: [120, 130], targetDown: [70, 80], ...over,
});
const frame = (patterns: object[]) => ({ candles: Array.from({ length: 30 }, (_, i) => ({ t: T + i * 3_600_000 })), ind: { atr: [5] }, patterns });

describe('pattern priority', () => {
  const a = {
    '1h': frame([pattern('1h', { upLevel: 101 })]),
    '1d': frame([pattern('1d', { upLevel: 140, downLevel: 60 }), pattern('1d', { status: 'confirmed', breakoutIndex: 28, direction: 'up', upLevel: 95 }), pattern('1d', { status: 'failed' })]),
    '4h': frame([pattern('4h', { upLevel: 112, downLevel: 80 })]),
  } as unknown as Analyses;
  const ranked = rankPatterns(a, 100);

  it('orders by urgency tier, then timeframe, and drops finished patterns', () => {
    expect(ranked.map((r) => [r.rank, r.tier, r.pattern.tf])).toEqual([[1, 0, '1d'], [2, 0, '1h'], [3, 1, '4h'], [4, 2, '1d']]);
  });

  it('watches the broken level after a breakout and the nearest trigger before it', () => {
    expect(ranked[0]).toMatchObject({ level: 95, side: 'below', beyond: false });
    expect(ranked[1]).toMatchObject({ level: 101, side: 'above', distanceAtr: 0.2 });
  });

  it('only looks at directions a pattern can complete', () => {
    const only = { '4h': frame([pattern('4h', { upLevel: 101, downLevel: 80, targetUp: null })]) } as unknown as Analyses;
    expect(rankPatterns(only, 100)[0]).toMatchObject({ level: 80, side: 'below' });
  });
});
