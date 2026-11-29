import { describe, expect, it } from 'vitest';
import type { Analyses } from '../src/analytics/analyse';
import { divergenceLine, divergenceSummary } from '../src/analytics/divergenceSummary';

const d = (indicator: string, bias: string, kind: string, detectedAt: number) => ({ indicator, bias, kind, detectedAt });
const frame = (recentDivergences: object[]) => ({ candles: new Array(100).fill({}), recentDivergences });

describe('divergence summary', () => {
  const a = {
    '1h': frame([d('RSI', 'bearish', 'hidden', 97)]),
    '4h': frame([d('MACD', 'bullish', 'regular', 90), d('RSI', 'bullish', 'regular', 95)]),
  } as unknown as Analyses;

  it('lists longer timeframes first and merges indicators', () => {
    expect(divergenceSummary(a)).toEqual([
      { tf: '4h', bias: 'bullish', kind: 'regular', indicators: ['MACD', 'RSI'], age: 4 },
      { tf: '1h', bias: 'bearish', kind: 'hidden', indicators: ['RSI'], age: 2 },
    ]);
  });

  it('writes one phone line, or nothing', () => {
    expect(divergenceLine(divergenceSummary(a))).toBe('Divergence: 4H bullish (MACD+RSI) · 1H hidden bearish (RSI)');
    expect(divergenceLine([])).toBe('');
  });
});
