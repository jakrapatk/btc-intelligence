import { describe, expect, it } from 'vitest';
import { findDivergences } from '../src/analytics/divergence';
import { detectPatterns } from '../src/analytics/patterns';
import { findPivots } from '../src/analytics/structure';
import { path } from './helpers';

/** Alternating swings between two boundary functions, after a lead-in. */
function swings(upper: (i: number) => number, lower: (i: number) => number, lead: [number, number][], tail: [number, number][] = []) {
  const start = lead[lead.length - 1][0];
  const pts: [number, number][] = [...lead];
  for (let k = 1; k <= 7; k++) {
    const i = start + k * 8;
    pts.push([i, k % 2 ? upper(i) : lower(i)]);
  }
  return path([...pts, ...tail]);
}

const names = (c: ReturnType<typeof path>) => detectPatterns(c, '1d').map((p) => p.name);

describe('pivot confirmation', () => {
  it('is delayed by k bars and unchanged by later data', () => {
    const c = path([[0, 100], [10, 120], [20, 100], [30, 130]]);
    const early = findPivots(c.slice(0, 14), 3);
    expect(early).toHaveLength(1);
    expect(early[0]).toMatchObject({ i: 10, type: 'H', confirmedAt: 13 });
    expect(findPivots(c.slice(0, 13), 3)).toHaveLength(0);
    expect(findPivots(c, 3)[0]).toEqual(early[0]);
  });
});

describe('pattern geometry', () => {
  const lead: [number, number][] = [[0, 90], [10, 100]];

  it('finds an ascending triangle', () => {
    expect(names(swings(() => 120, (i) => 96 + (i - 10) * 0.28, lead))).toContain('Ascending triangle');
  });

  it('finds a falling wedge', () => {
    expect(names(swings((i) => 150 - (i - 10) * 0.7, (i) => 110 - (i - 10) * 0.25, [[0, 170], [10, 118]]))).toContain('Falling wedge');
  });

  it('finds a rectangle and an ascending channel', () => {
    expect(names(swings(() => 120, () => 100, lead))).toContain('Rectangle');
    expect(names(swings((i) => 118 + (i - 10) * 0.4, (i) => 100 + (i - 10) * 0.4, lead))).toContain('Ascending channel');
  });

  it('finds a double top and confirms it only on a volume breakdown close', () => {
    const c = path([[0, 80], [30, 130], [42, 112], [54, 130], [66, 112], [70, 104], [75, 100]], { volume: (i) => (i > 65 ? 300 : 100) });
    const top = detectPatterns(c, '1d').find((p) => p.name === 'Double top')!;
    expect(top).toBeDefined();
    expect(top.direction).toBe('down');
    expect(['confirmed', 'retest', 'target hit']).toContain(top.status);
    expect(top.breakoutIndex!).toBeGreaterThan(top.detectedIndex);
    expect(top.confirmDelay).toBeGreaterThanOrEqual(3);
  });

  it('keeps a low-volume break as attempted', () => {
    const c = path([[0, 80], [30, 130], [42, 112], [54, 130], [66, 112], [68, 108]], { volume: (i) => (i > 62 ? 40 : 100) });
    expect(detectPatterns(c, '1d').find((p) => p.name === 'Double top')?.status).toBe('attempted');
  });

  it('finds a double bottom', () => {
    expect(names(path([[0, 150], [30, 100], [42, 118], [54, 100], [64, 114]]))).toContain('Double bottom');
  });

  it('does not force a pattern onto a straight trend', () => {
    expect(names(path([[0, 100], [150, 400]]))).toEqual([]);
  });

  it('never repaints: later candles do not change an earlier detection', () => {
    const full = path([[0, 80], [30, 130], [42, 112], [54, 130], [66, 112], [75, 100], [90, 125]], { volume: (i) => (i > 65 ? 300 : 100) });
    const before = detectPatterns(full.slice(0, 66), '1d').find((p) => p.name === 'Double top')!;
    const after = detectPatterns(full, '1d').find((p) => p.name === 'Double top')!;
    expect(after.id).toBe(before.id);
    expect(after.detectedTime).toBe(before.detectedTime);
  });
});

describe('divergence', () => {
  const pivot = (i: number, price: number, type: 'H' | 'L') => ({ i, t: i, price, type, confirmedAt: i + 3 });
  const values = (a: number, b: number) => Array.from({ length: 30 }, (_, i) => (i === 5 ? a : i === 20 ? b : 50));

  it.each([
    ['L', 100, 90, 30, 40, 'regular', 'bullish'],
    ['L', 90, 100, 40, 30, 'hidden', 'bullish'],
    ['H', 100, 110, 70, 60, 'regular', 'bearish'],
    ['H', 110, 100, 60, 70, 'hidden', 'bearish'],
  ] as const)('%s %d→%d with indicator %d→%d is %s %s', (type, p1, p2, v1, v2, kind, bias) => {
    const [d] = findDivergences([pivot(5, p1, type), pivot(20, p2, type)], values(v1, v2), 'RSI');
    expect(d).toMatchObject({ kind, bias });
  });

  it('reports nothing when price and indicator agree', () => {
    expect(findDivergences([pivot(5, 100, 'L'), pivot(20, 90, 'L')], values(40, 30), 'RSI')).toEqual([]);
  });
});
