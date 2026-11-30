import type { Analyses } from '../analytics/analyse';
import type { AnalystTake } from '../analytics/analystTake';
import type { buildView } from '../analytics/buildView';
import { closeTime } from '../analytics/candles';
import { usd } from '../analytics/decision';
import { divergenceLine, divergenceSummary } from '../analytics/divergenceSummary';
import { rankPatterns, TIER_LABEL, type Ranked } from '../analytics/priority';
import { shortTake } from '../analytics/shortTake';
import { TF_LABEL } from '../analytics/types';
import type { Drawing } from '../viz/patternSvg';

export const MAX_DRAWINGS = 6;

/** Pictures in priority order, most urgent on top. */
export const activeDrawings = (a: Analyses, price: number): Drawing[] =>
  rankPatterns(a, price)
    .slice(0, MAX_DRAWINGS)
    .map((r) => ({ candles: a[r.pattern.tf]!.candles, pattern: r.pattern, badge: `#${r.rank} ${TIER_LABEL[r.tier]}` }));

export const bangkok = (t: number) => `${new Date(t + 7 * 3_600_000).toISOString().slice(11, 16)} Bangkok`;
const pct = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

/** $60,209 -> $60.2k, to keep phone lines short. */
const k = (v: number) => `$${(v / 1000).toFixed(1)}k`;
export const MAX_PATTERN_LINES = 3;

/** "#1 4H Triangle: break above $60.3k (0.2%)" */
function watchLine(r: Ranked): string {
  const p = r.pattern;
  const verb = p.breakoutIndex !== null ? `broke ${p.direction}, fails ${r.side}` : `needs close ${r.side}`;
  return `${r.rank}. ${TF_LABEL[p.tf]} ${p.name}: ${verb} ${k(r.level)} (${(r.distance * 100).toFixed(1)}% ${r.beyond ? 'past' : 'away'})`;
}

/** The 15M/1H reading, stamped with its data time because it ages fast. Empty without 15M data. */
function shortLines(a: Analyses, price: number): string[] {
  const last = a['15m']?.candles.at(-1)?.t;
  if (last === undefined) return [];
  const take = shortTake(a, price);
  return ['———', `SHORT TERM 15M/1H (as of ${bangkok(closeTime(last, '15m'))})`, take.verdict, ...take.levels];
}

/** The notification: a title with the headline, then a few short lines. Details live in the app. */
export function formatReport(
  v: ReturnType<typeof buildView>,
  a: Analyses,
  price: number,
  change24h: number | null,
  take: AnalystTake,
  aiWording: string | null = null,
) {
  const s = v.zones.supports[0];
  const r = v.zones.resistances[0];
  const ranked = rankPatterns(a, price);
  const more = ranked.length - MAX_PATTERN_LINES;
  const message = [
    // The rule reading is always shown; AI wording is an extra, never a replacement.
    'ANALYST TAKE (rules)',
    take.verdict,
    ...take.context.slice(0, -1),
    ...take.levels,
    ...(aiWording ? ['', 'IN PLAIN WORDS (AI)', aiWording] : []),
    take.nextCheck ? `Next 4H close: ${bangkok(take.nextCheck)}` : '',
    ...shortLines(a, price),
    '———',
    `Trend ${a['1d']?.trend ?? 'n/a'} · Recovery ${v.rev?.stage ?? 'n/a'}/5`,
    v.fearGreed ? `Fear & Greed ${v.fearGreed.value} (${v.fearGreed.label})` : 'Fear & Greed n/a',
    divergenceLine(divergenceSummary(a)),
    `Support ${s ? k(s.low) : 'n/a'} · Resistance ${r ? k(r.high) : 'n/a'}`,
    ...ranked.slice(0, MAX_PATTERN_LINES).flatMap((r, i) => [
      ...(i === 0 || ranked[i - 1].tier !== r.tier ? [`${TIER_LABEL[r.tier].toUpperCase()}:`] : []),
      watchLine(r),
    ]),
    more > 0 ? `+${more} more, tap to see` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const change = change24h === null ? '' : ` (${pct(change24h)})`;
  return { title: `BTC ${usd(price)}${change} · ${v.stance.name}`, message };
}
