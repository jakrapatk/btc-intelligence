import { describe, expect, it } from 'vitest';
import { fearGreedReading } from '../src/analytics/buildView';
import { DAY_MS, type Context } from '../src/analytics/context';

const NOW = Date.UTC(2026, 0, 31);
const history = Array.from({ length: 31 }, (_, i) => ({ t: NOW - (30 - i) * DAY_MS, v: i }));
const feed: Context['fearGreed'] = { data: { value: 30, label: 'Fear', history }, asOf: NOW, retrievedAt: NOW, maxAgeMs: 2 * DAY_MS, source: '', unit: '' };

describe('fear and greed reading', () => {
  it('compares with earlier days', () => {
    expect(fearGreedReading(feed, NOW)!.past.map((p) => p.value)).toEqual([29, 23, 0]);
  });
  it('hides stale readings', () => {
    expect(fearGreedReading(feed, NOW + 3 * DAY_MS)).toBeNull();
  });
});
