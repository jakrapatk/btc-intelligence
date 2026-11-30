import { describe, expect, it } from 'vitest';
import { alreadySent, dueSlot } from '../src/notify/schedule';

/** A Bangkok wall-clock time on 30 November 2026. */
const at = (time: string) => Date.parse(`2026-11-30T${time}:00+07:00`);

describe('report catch-up', () => {
  it('is due from ten minutes early until three hours late', () => {
    expect(dueSlot(at('07:49'))).toBeNull();
    expect(dueSlot(at('07:50'))).toBe('report-2026-11-30-08');
    expect(dueSlot(at('08:46'))).toBe('report-2026-11-30-08');
    expect(dueSlot(at('11:00'))).toBe('report-2026-11-30-08');
    expect(dueSlot(at('11:01'))).toBeNull();
  });

  it('picks only the latest slot when two overlap', () => {
    expect(dueSlot(at('17:49'))).toBe('report-2026-11-30-15');
    expect(dueSlot(at('17:55'))).toBe('report-2026-11-30-18');
    expect(dueSlot(at('23:00'))).toBe('report-2026-11-30-20');
    expect(dueSlot(at('23:30'))).toBeNull();
  });

  it('sends each slot once', () => {
    const history = [{ time: 0, tags: ['bar_chart', 'report-2026-11-30-08'] }];
    expect(alreadySent('report-2026-11-30-08', history)).toBe(true);
    expect(alreadySent('report-2026-11-30-12', history)).toBe(false);
    expect(alreadySent('report-2026-11-30-08', [{ time: 0 }])).toBe(false);
  });
});
