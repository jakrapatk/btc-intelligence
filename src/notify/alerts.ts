import type { Candle } from '../analytics/types';

/** "Sensitive" level. Change these numbers to alert more or less often. */
export const RULES = [
  { id: '1h', minutes: 60, drop: 0.02, cooldownHours: 3 },
  { id: '24h', minutes: 24 * 60, drop: 0.04, cooldownHours: 11 },
] as const;
/** Alert again inside the cooldown only if the fall deepens by this much more. */
export const DEEPER = 0.02;

export interface Fall {
  id: string;
  /** Negative fraction, e.g. -0.025. */
  change: number;
  cooldownHours: number;
}

/** Compare the latest price with the price `minutes` earlier, using 5-minute candles. */
export function detectFalls(c: Candle[], now: number): Fall[] {
  const last = c[c.length - 1];
  if (!last || now - last.t > 20 * 60_000) throw new Error('price data is stale');
  return RULES.flatMap((rule) => {
    const target = now - rule.minutes * 60_000;
    // The close of the candle that ended at or just before the target time.
    const then = [...c].reverse().find((x) => x.t + 5 * 60_000 <= target);
    if (!then || target - then.t > 20 * 60_000) return [];
    const change = last.c / then.c - 1;
    return change <= -rule.drop ? [{ id: rule.id, change, cooldownHours: rule.cooldownHours }] : [];
  });
}

export interface Sent {
  /** Seconds since 1970, as ntfy reports it. */
  time: number;
  tags?: string[];
}

/** Each alert carries tags "fall-<rule>" and "d<basis points>", which serve as its memory. */
export const tagsFor = (f: Fall) => [`fall-${f.id}`, `d${Math.round(-f.change * 10_000)}`];

export function shouldSend(fall: Fall, history: Sent[], now: number): boolean {
  const since = now / 1000 - fall.cooldownHours * 3600;
  const worst = history
    .filter((m) => m.time >= since && m.tags?.includes(`fall-${fall.id}`))
    .map((m) => Number(m.tags!.find((t) => /^d\d+$/.test(t))?.slice(1) ?? 0) / 10_000);
  return !worst.length || -fall.change >= Math.max(...worst) + DEEPER;
}
