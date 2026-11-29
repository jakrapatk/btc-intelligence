import { describe, expect, it } from 'vitest';
import { aggregate, bucketStart, closeTime, dedupe, splitClosed } from '../src/analytics/candles';
import { parseBinance, parseCoinbase, upsert } from '../src/data/candles';

const H = 3_600_000;
const bar = (t: number, o: number, h: number, l: number, c: number, v = 1) => ({ t, o, h, l, c, v });

describe('candles and timestamps', () => {
  it('aligns buckets in UTC', () => {
    const t = Date.UTC(2026, 10, 29, 13, 37); // a Sunday
    expect(bucketStart(t, '4h')).toBe(Date.UTC(2026, 10, 29, 12));
    expect(bucketStart(t, '1w')).toBe(Date.UTC(2026, 10, 23)); // Monday
    expect(bucketStart(t, '1M')).toBe(Date.UTC(2026, 10, 1));
    expect(closeTime(Date.UTC(2026, 1, 1), '1M')).toBe(Date.UTC(2026, 2, 1));
  });

  it('aggregates OHLCV and drops a leading partial bucket', () => {
    const start = Date.UTC(2026, 0, 1);
    const hours = [3, 4, 5, 6, 7].map((h, i) => bar(start + h * H, 10 + i, 20 + i, 5 - i, 11 + i, 2));
    expect(aggregate(hours, '4h')).toEqual([bar(start + 4 * H, 11, 24, 1, 15, 8)]);
  });

  it('removes duplicates keeping the newest copy', () => {
    expect(dedupe([bar(2, 1, 1, 1, 1), bar(1, 1, 1, 1, 1), bar(2, 9, 9, 9, 9)]).map((c) => [c.t, c.c])).toEqual([[1, 1], [2, 9]]);
  });

  it('separates the forming candle', () => {
    const list = [bar(0, 1, 1, 1, 1), bar(H, 2, 2, 2, 2)];
    expect(splitClosed(list, '1h', H + 5).closed).toHaveLength(1);
    expect(splitClosed(list, '1h', 2 * H).live).toBeNull();
  });

  it('parses venue formats into the same shape', () => {
    expect(parseBinance([[1000, '1', '3', '0.5', '2', '10']])[0]).toEqual(bar(1000, 1, 3, 0.5, 2, 10));
    expect(parseCoinbase([[1, 0.5, 3, 1, 2, 10]])[0]).toEqual(bar(1000, 1, 3, 0.5, 2, 10));
  });

  it('upserts live candles', () => {
    const list = [bar(1, 1, 1, 1, 1)];
    expect(upsert(list, bar(1, 1, 2, 1, 2))).toHaveLength(1);
    expect(upsert(list, bar(2, 1, 2, 1, 2))).toHaveLength(2);
    expect(upsert(list, bar(0, 1, 2, 1, 2))).toBe(list);
  });
});
