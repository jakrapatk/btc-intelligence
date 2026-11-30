import { describe, expect, it } from 'vitest';
import { nextUsOpen, usPhase } from '../src/analytics/usSession';

const bkk = (s: string) => Date.parse(`${s}:00+07:00`);

describe('US market clock', () => {
  it('opens at 21:30 Bangkok in the northern winter and 20:30 in summer', () => {
    expect(nextUsOpen(bkk('2026-12-01T19:00'))).toBe(bkk('2026-12-01T21:30'));
    expect(nextUsOpen(bkk('2026-07-07T19:00'))).toBe(bkk('2026-07-07T20:30'));
  });

  it('knows the phase through one session', () => {
    expect(usPhase(bkk('2026-12-01T19:00'))).toBe('pre-market');
    expect(usPhase(bkk('2026-12-01T21:30'))).toBe('open');
    expect(usPhase(bkk('2026-12-02T04:00'))).toBe('after hours');
    expect(usPhase(bkk('2026-12-02T09:00'))).toBe('closed');
  });

  it('skips the weekend', () => {
    expect(usPhase(bkk('2026-12-05T21:00'))).toBe('closed');
    expect(nextUsOpen(bkk('2026-12-05T10:00'))).toBe(bkk('2026-12-07T21:30'));
  });
});
