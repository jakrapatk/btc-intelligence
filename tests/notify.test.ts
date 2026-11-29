import { describe, expect, it } from 'vitest';
import { detectPatterns } from '../src/analytics/patterns';
import { explain, PANEL_H, patternSvg } from '../src/viz/patternSvg';
import { path } from './helpers';
import { detectFalls, shouldSend, tagsFor } from '../src/notify/alerts';

const M = 60_000;
const NOW = Date.UTC(2026, 0, 2, 12, 0);
/** 25 hours of 5-minute candles; price(minutesAgo) gives each close. */
const candles = (price: (minutesAgo: number) => number) =>
  Array.from({ length: 300 }, (_, i) => {
    const t = NOW - (299 - i) * 5 * M - 2 * M;
    const c = price((NOW - t) / M);
    return { t, o: c, h: c, l: c, c, v: 1 };
  });

describe('fall alerts', () => {
  it('stays quiet when price is steady or rising', () => {
    expect(detectFalls(candles(() => 100), NOW)).toEqual([]);
    expect(detectFalls(candles((ago) => (ago < 30 ? 110 : 100)), NOW)).toEqual([]);
  });

  it('flags a 2% hourly fall but not 1.9%', () => {
    expect(detectFalls(candles((ago) => (ago < 30 ? 97.9 : 100)), NOW).map((f) => f.id)).toEqual(['1h']);
    expect(detectFalls(candles((ago) => (ago < 30 ? 98.1 : 100)), NOW)).toEqual([]);
  });

  it('flags a slow 4% daily fall', () => {
    expect(detectFalls(candles((ago) => 100 - 4.5 * (1 - ago / 1500)), NOW).map((f) => f.id)).toEqual(['24h']);
  });

  it('refuses stale data', () => {
    expect(() => detectFalls(candles(() => 100), NOW + 60 * M)).toThrow('stale');
  });

  it('does not repeat an alert unless the fall deepens or the cooldown passes', () => {
    const fall = { id: '1h', change: -0.025, cooldownHours: 3 };
    const sent = [{ time: NOW / 1000 - 3600, tags: tagsFor(fall) }];
    expect(shouldSend(fall, [], NOW)).toBe(true);
    expect(shouldSend({ ...fall, change: -0.03 }, sent, NOW)).toBe(false);
    expect(shouldSend({ ...fall, change: -0.046 }, sent, NOW)).toBe(true);
    expect(shouldSend(fall, sent, NOW + 3 * 3_600_000)).toBe(true);
  });
});

describe('pattern pictures', () => {
  const c = path([[0, 80], [30, 130], [42, 112], [54, 130], [66, 112], [75, 100]], { volume: (i) => (i > 65 ? 300 : 100) });
  const top = detectPatterns(c, '1d').find((p) => p.name === 'Double top')!;

  it('labels the turning points and states what happened', () => {
    const svg = patternSvg([{ candles: c, pattern: top }]);
    for (const text of ['Double top', 'Top 1', 'Top 2', 'breakout']) expect(svg).toContain(text);
    expect(svg).not.toContain('NaN');
    expect(explain(top)).toContain('Broke down');
  });

  it('says which close an unfinished pattern still needs', () => {
    expect(explain({ ...top, status: 'forming' })).toMatch(/needs a close below \$/);
  });

  it('stacks several pictures into one image', () => {
    const d = { candles: c, pattern: top };
    expect(patternSvg([d, d])).toContain(`height="${PANEL_H * 2 + 8}"`);
  });
});
