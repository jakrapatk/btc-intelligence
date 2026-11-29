import type { Analyses } from '../analytics/analyse';
import type { buildView } from '../analytics/buildView';
import { usd } from '../analytics/decision';
import { isActive } from '../analytics/patterns';
import { TF_LABEL, type Timeframe } from '../analytics/types';
import { explain, type Drawing } from '../viz/patternSvg';

/** Most useful first: the daily and 4-hour views lead. */
const ORDER: Timeframe[] = ['1d', '4h', '1w', '1h', '1M'];
export const MAX_DRAWINGS = 6;

export const activeDrawings = (a: Analyses): Drawing[] =>
  ORDER.flatMap((tf) => (a[tf]?.patterns ?? []).filter(isActive).map((pattern) => ({ candles: a[tf]!.candles, pattern }))).slice(0, MAX_DRAWINGS);

export const bangkok = (t: number) => `${new Date(t + 7 * 3_600_000).toISOString().slice(11, 16)} Bangkok`;
const pct = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

export function formatReport(v: ReturnType<typeof buildView>, a: Analyses, price: number, change24h: number | null, venue: string): string {
  const s = v.zones.supports[0];
  const r = v.zones.resistances[0];
  const patterns = activeDrawings(a).map(({ pattern: p }) => `• ${TF_LABEL[p.tf]} ${p.name}: ${explain(p)}`);
  return [
    `Price ${usd(price)}${change24h === null ? '' : ` (${pct(change24h)} in 24h)`}`,
    `Stance: ${v.stance.name}. ${v.stance.action}`,
    `Daily trend: ${a['1d']?.trend ?? 'n/a'} · Reversal stage: ${v.rev?.stage ?? 'n/a'}/5`,
    `Evidence: ${v.comp.score ?? 'not enough data'} (coverage ${Math.round(v.comp.coverage * 100)}%)`,
    v.fearGreed ? `Fear & Greed: ${v.fearGreed.value}/100 (${v.fearGreed.label})` : 'Fear & Greed: unavailable',
    s ? `Support: ${usd(s.low)}–${usd(s.high)}` : 'Support: none found',
    r ? `Resistance: ${usd(r.low)}–${usd(r.high)}` : 'Resistance: none found',
    v.rev?.invalidation ? `Thesis invalid below ${usd(v.rev.invalidation)} (daily close)` : '',
    patterns.length ? `Patterns (tap to see them drawn):\n${patterns.join('\n')}` : 'Patterns: none active',
    `Source: ${venue}. Default settings. Not financial advice.`,
  ]
    .filter(Boolean)
    .join('\n');
}
