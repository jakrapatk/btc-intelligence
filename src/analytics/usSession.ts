/** US stock market clock. Exchange holidays and early closes are not known here. */
export type UsPhase = 'pre-market' | 'open' | 'after hours' | 'closed';

const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function newYork(t: number) {
  const parts = Object.fromEntries(NY.formatToParts(t).map((p) => [p.type, p.value]));
  return { weekend: parts.weekday === 'Sat' || parts.weekday === 'Sun', minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const OPEN = 9 * 60 + 30;
const CLOSE = 16 * 60;

export function usPhase(now: number): UsPhase {
  const { weekend, minutes } = newYork(now);
  if (weekend || minutes < 4 * 60 || minutes >= 20 * 60) return 'closed';
  if (minutes < OPEN) return 'pre-market';
  return minutes < CLOSE ? 'open' : 'after hours';
}

/** The next regular opening bell. 09:30 New York is 13:30 or 14:30 UTC, depending on daylight saving. */
export function nextUsOpen(now: number): number {
  const day = Math.floor(now / 86_400_000) * 86_400_000;
  for (let d = 0; d < 8; d++) {
    for (const hour of [13.5, 14.5]) {
      const t = day + d * 86_400_000 + hour * 3_600_000;
      const ny = newYork(t);
      if (t > now && !ny.weekend && ny.minutes === OPEN) return t;
    }
  }
  throw new Error('no opening found');
}
