import { DEFAULT_WEIGHTS, type Weights } from '../analytics/evidence';
import { DEFAULT_PATTERN_CONFIG, type PatternConfig } from '../analytics/patterns';
import { DEFAULT_PORTFOLIO, type PortfolioInput } from '../analytics/portfolio';

export interface Settings {
  weights: Weights;
  minCoverage: number;
  pattern: PatternConfig;
  fee: number;
  slippage: number;
  bangkok: boolean;
  fxOverride: number;
}

export const DEFAULT_SETTINGS: Settings = {
  weights: DEFAULT_WEIGHTS,
  minCoverage: 0.6,
  pattern: DEFAULT_PATTERN_CONFIG,
  fee: 0.001,
  slippage: 0.0005,
  bangkok: true,
  fxOverride: 0,
};

const finite = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);

/** Accept only known keys with sane numbers, so a bad import cannot break the app. */
function merge<T extends object>(base: T, input: unknown): T {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(base).map(([k, v]) => {
      const x = src[k];
      if (typeof v === 'number') return [k, finite(x, v)];
      if (Array.isArray(v)) return [k, v];
      if (v && typeof v === 'object') return [k, merge(v, x)];
      return [k, typeof x === typeof v ? x : v];
    }),
  ) as T;
}

export function sanitizeSettings(input: unknown): Settings {
  const s = merge(DEFAULT_SETTINGS, input);
  s.pattern.pivotK = Math.min(10, Math.max(2, Math.round(s.pattern.pivotK)));
  return s;
}

export function sanitizePortfolio(input: unknown): PortfolioInput {
  const p = merge(DEFAULT_PORTFOLIO, input);
  if (p.currency !== 'USD') p.currency = 'THB';
  p.tranches = Math.min(50, Math.max(1, Math.round(p.tranches)));
  return p;
}
