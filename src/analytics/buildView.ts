import type { Analyses } from './analyse';
import { isFresh, type Context } from './context';
import { cycleStats } from './cycle';
import { briefing, lenses, scenarios, snapshot, stance, whatChanged, type Snapshot } from './decision';
import { collectSignals, composite, type Weights } from './evidence';
import { findZones } from './levels';
import { monitorReversal } from './reversal';
import type { Candle, Timeframe } from './types';

const GAPS = ['SOPR, NUPL, liquidation heatmaps, ETF flows, options skew and global M2: no permitted free source, so not shown.'];

export interface FearGreedReading {
  value: number;
  label: string;
  asOf: number;
  past: { label: string; value: number | null }[];
}

/** Null when missing or stale, so an old mood reading is never shown as today's. */
export function fearGreedReading(feed: Context['fearGreed'], now: number): FearGreedReading | null {
  if (!isFresh(feed, now)) return null;
  const { value, label, history } = feed.data!;
  const ago = (days: number) => history[history.length - 1 - days]?.v ?? null;
  return {
    value,
    label,
    asOf: feed.asOf!,
    past: [
      { label: 'Yesterday', value: ago(1) },
      { label: '7 days ago', value: ago(7) },
      { label: '30 days ago', value: ago(30) },
    ],
  };
}

/** Everything the screens and the phone reports show, so they cannot disagree. */
export function buildView(input: {
  analyses: Analyses;
  monthly: Candle[];
  context: Context;
  price: number;
  now: number;
  weights: Weights;
  minCoverage: number;
  previous: Snapshot | null;
}) {
  const { analyses, context, price, now } = input;
  const closedOnly = (tf: Timeframe) => analyses[tf]?.candles ?? [];
  const cycle = cycleStats(input.monthly, closedOnly('1w'), price);
  const rev = monitorReversal(analyses);
  const zones = findZones(analyses, price);
  const signals = collectSignals(analyses, context, cycle, now);
  const comp = composite(signals, input.weights, input.minCoverage);
  const mvrv = isFresh(context.mvrv, now) ? context.mvrv.data![context.mvrv.data!.length - 1].v : null;
  const ls = lenses(analyses, rev, cycle, mvrv);
  const st = stance(analyses, rev, ls);
  const gaps = [
    ...Object.entries(context)
      .filter(([, s]) => !isFresh(s, now))
      .map(([key, s]) => `${s.source} (${key}): ${s.data ? 'stale, excluded' : 'unavailable'}`),
    ...GAPS,
  ];
  const snap = snapshot(analyses, rev, st, price, now);
  const brief = briefing({ a: analyses, rev, st, zones, signals, comp, changes: whatChanged(input.previous, snap), gaps });
  return { fearGreed: fearGreedReading(context.fearGreed, now), cycle, rev, zones, signals, comp, lenses: ls, stance: st, brief, snap, scenarios: scenarios(rev, zones, price) };
}
