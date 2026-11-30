import type { Sent } from './alerts';

/** Report times, in Bangkok hours (UTC+7, no daylight saving). */
export const SLOTS = [8, 12, 15, 18, 20];
/** A report may go this early, to absorb GitHub's delays. */
export const LEAD_MINUTES = 10;
/** Later than this, a missed report is dropped: the next one is close or the news is old. */
export const MAX_LATE_HOURS = 3;

const HOUR = 3_600_000;
const BANGKOK = 7 * HOUR;

/** The tag of the report that should have gone out by `now`, or null if none is due. */
export function dueSlot(now: number): string | null {
  const local = now + BANGKOK;
  const today = Math.floor(local / (24 * HOUR)) * 24 * HOUR;
  for (const hour of [...SLOTS].reverse()) {
    const at = today + hour * HOUR;
    if (local >= at - LEAD_MINUTES * 60_000 && local - at <= MAX_LATE_HOURS * HOUR) {
      return `report-${new Date(at).toISOString().slice(0, 10)}-${String(hour).padStart(2, '0')}`;
    }
  }
  return null;
}

/** A sent report carries its slot tag, which is the memory that stops a second copy. */
export const alreadySent = (slot: string, history: Sent[]) => history.some((m) => m.tags?.includes(slot));
