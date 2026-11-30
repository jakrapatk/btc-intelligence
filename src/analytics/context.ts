/** Optional market context. Every item is nullable: missing is never treated as neutral. */
export interface Point {
  t: number;
  v: number;
}

export interface Sourced<T> {
  data: T | null;
  source: string;
  unit: string;
  /** Timestamp of the newest observation. */
  asOf: number | null;
  retrievedAt: number | null;
  /** Observation older than this is excluded from scoring. */
  maxAgeMs: number;
  error?: string;
}

export interface Context {
  fearGreed: Sourced<{ value: number; label: string; history: Point[] }>;
  funding: Sourced<Point[]>;
  openInterest: Sourced<Point[]>;
  basis: Sourced<{ mark: number; index: number }>;
  mvrv: Sourced<Point[]>;
  activeAddresses: Sourced<Point[]>;
  hashrate: Sourced<Point[]>;
  stablecoins: Sourced<Point[]>;
  dominance: Sourced<{ btcDominance: number; totalMarketCapUsd: number }>;
  macro: Sourced<Record<string, Point[]>>;
  usdSpot: Sourced<number>;
  usdThb: Sourced<number>;
  /** Ether daily closes, for comparison only; never scored. */
  ethDaily: Sourced<Point[]>;
}

export const DAY_MS = 86_400_000;

export const isFresh = (s: Sourced<unknown>, now: number) =>
  s.data !== null && s.asOf !== null && now - s.asOf <= s.maxAgeMs;

/** Fractional change between the latest value and the value `days` earlier. */
export function changeOver(points: Point[], days: number): number | null {
  if (points.length < 2) return null;
  const last = points[points.length - 1];
  const cutoff = last.t - days * DAY_MS;
  for (let i = points.length - 2; i >= 0; i--) {
    if (points[i].t <= cutoff) return points[i].v ? last.v / points[i].v - 1 : null;
  }
  return null;
}

export function diffOver(points: Point[], days: number): number | null {
  if (points.length < 2) return null;
  const last = points[points.length - 1];
  const cutoff = last.t - days * DAY_MS;
  for (let i = points.length - 2; i >= 0; i--) if (points[i].t <= cutoff) return last.v - points[i].v;
  return null;
}
