import type { Analyses } from '../analytics/analyse';
import type { buildView } from '../analytics/buildView';
import { usd } from '../analytics/decision';
import { isActive, type Pattern } from '../analytics/patterns';
import { TF_LABEL, type Timeframe } from '../analytics/types';
import type { Drawing } from '../viz/patternSvg';

/** Most useful first: the daily and 4-hour views lead. */
const ORDER: Timeframe[] = ['1d', '4h', '1w', '1h', '1M'];
export const MAX_DRAWINGS = 6;

export const activeDrawings = (a: Analyses): Drawing[] =>
  ORDER.flatMap((tf) => (a[tf]?.patterns ?? []).filter(isActive).map((pattern) => ({ candles: a[tf]!.candles, pattern }))).slice(0, MAX_DRAWINGS);

export const bangkok = (t: number) => `${new Date(t + 7 * 3_600_000).toISOString().slice(11, 16)} Bangkok`;
const pct = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

/** $60,209 -> $60.2k, to keep phone lines short. */
const k = (v: number) => `$${(v / 1000).toFixed(1)}k`;
export const MAX_PATTERN_LINES = 3;

function shortStatus(p: Pattern): string {
  if (p.status === 'confirmed' || p.status === 'retest') return `broke ${p.direction}`;
  if (p.status === 'attempted') return 'trying to break';
  return p.status;
}

/** The notification: a title with the headline, then a few short lines. Details live in the app. */
export function formatReport(v: ReturnType<typeof buildView>, a: Analyses, price: number, change24h: number | null) {
  const s = v.zones.supports[0];
  const r = v.zones.resistances[0];
  const drawings = activeDrawings(a);
  const more = drawings.length - MAX_PATTERN_LINES;
  const message = [
    `Trend ${a['1d']?.trend ?? 'n/a'} · Recovery ${v.rev?.stage ?? 'n/a'}/5`,
    v.fearGreed ? `Fear & Greed ${v.fearGreed.value} (${v.fearGreed.label})` : 'Fear & Greed n/a',
    `Support ${s ? k(s.low) : 'n/a'} · Resistance ${r ? k(r.high) : 'n/a'}`,
    ...drawings.slice(0, MAX_PATTERN_LINES).map(({ pattern: p }) => `• ${TF_LABEL[p.tf]} ${p.name}: ${shortStatus(p)}`),
    more > 0 ? `+${more} more, tap to see` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const change = change24h === null ? '' : ` (${pct(change24h)})`;
  return { title: `BTC ${usd(price)}${change} · ${v.stance.name}`, message };
}
