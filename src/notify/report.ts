import type { Analyses } from '../analytics/analyse';
import type { buildView } from '../analytics/buildView';
import { usd } from '../analytics/decision';
import { isActive } from '../analytics/patterns';
import { TF_LABEL, TIMEFRAMES } from '../analytics/types';

export const bangkok = (t: number) => `${new Date(t + 7 * 3_600_000).toISOString().slice(11, 16)} Bangkok`;
const pct = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

export function formatReport(v: ReturnType<typeof buildView>, a: Analyses, price: number, change24h: number | null, venue: string): string {
  const s = v.zones.supports[0];
  const r = v.zones.resistances[0];
  const patterns = TIMEFRAMES.flatMap((tf) => (a[tf]?.patterns ?? []).filter(isActive).slice(0, 1).map((p) => `${TF_LABEL[tf]} ${p.name} (${p.status})`));
  return [
    `Price ${usd(price)}${change24h === null ? '' : ` (${pct(change24h)} in 24h)`}`,
    `Stance: ${v.stance.name}. ${v.stance.action}`,
    `Daily trend: ${a['1d']?.trend ?? 'n/a'} · Reversal stage: ${v.rev?.stage ?? 'n/a'}/5`,
    `Evidence: ${v.comp.score ?? 'not enough data'} (coverage ${Math.round(v.comp.coverage * 100)}%)`,
    s ? `Support: ${usd(s.low)}–${usd(s.high)}` : 'Support: none found',
    r ? `Resistance: ${usd(r.low)}–${usd(r.high)}` : 'Resistance: none found',
    v.rev?.invalidation ? `Thesis invalid below ${usd(v.rev.invalidation)} (daily close)` : '',
    `Patterns: ${patterns.join('; ') || 'none active'}`,
    `Source: ${venue}. Default settings. Not financial advice.`,
  ]
    .filter(Boolean)
    .join('\n');
}
