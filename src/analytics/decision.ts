import type { Analyses } from './analyse';
import type { cycleStats } from './cycle';
import type { Composite, Signal } from './evidence';
import { lastValue } from './indicators';
import type { findZones } from './levels';
import { isActive } from './patterns';
import type { Reversal } from './reversal';
import { TF_LABEL, TIMEFRAMES } from './types';

export const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export interface Lens {
  label: string;
  value: string;
  tone: 'good' | 'bad' | 'neutral';
}

export type StanceName = 'Wait' | 'Seek confirmation' | 'Accumulate gradually' | 'Consider reducing exposure' | 'Insufficient data';
export interface Stance {
  name: StanceName;
  reasons: string[];
  action: string;
}

type Cycle = ReturnType<typeof cycleStats>;
type Zones = ReturnType<typeof findZones>;

export function lenses(a: Analyses, rev: Reversal | null, cycle: Cycle, mvrv: number | null): Lens[] {
  const h4 = a['4h'];
  const h1 = a['1h'];
  const d = a['1d'];
  const mom = [h1, h4]
    .map((x) => (x ? (lastValue(x.ind.macd.hist) ?? 0) > 0 : null))
    .filter((x): x is boolean => x !== null);
  const momentum = !mom.length ? 'n/a' : mom.every(Boolean) ? 'Positive' : mom.some(Boolean) ? 'Mixed' : 'Negative';

  let points = 0;
  let inputs = 0;
  if (cycle.vsWma200 !== null) {
    inputs++;
    if (cycle.vsWma200 < 0.2) points++;
    if (cycle.vsWma200 > 1.5) points--;
  }
  if (cycle.drawdown !== null) {
    inputs++;
    if (cycle.drawdown < -0.4) points++;
    if (cycle.drawdown > -0.1) points--;
  }
  if (mvrv !== null) {
    inputs++;
    if (mvrv < 1.5) points++;
    if (mvrv > 3) points--;
  }
  const attract = !inputs ? 'n/a' : points >= 2 ? 'Higher than usual' : points < 0 ? 'Stretched' : 'Moderate';

  const risk =
    !d || d.volatility === 'n/a'
      ? 'n/a'
      : d.volatility === 'high' || (d.trend === 'down' && d.structure.bos?.direction === 'down')
        ? 'High'
        : d.trend === 'up' && d.volatility === 'low'
          ? 'Lower (never low for BTC)'
          : 'Elevated';

  return [
    { label: 'Short-term momentum (1H/4H)', value: momentum, tone: momentum === 'Positive' ? 'good' : momentum === 'Negative' ? 'bad' : 'neutral' },
    { label: 'Medium-term trend (1D)', value: d?.trend ?? 'n/a', tone: d?.trend === 'up' ? 'good' : d?.trend === 'down' ? 'bad' : 'neutral' },
    { label: 'Long-term attractiveness', value: attract, tone: attract === 'Higher than usual' ? 'good' : attract === 'Stretched' ? 'bad' : 'neutral' },
    { label: 'Reversal confidence', value: rev ? `Stage ${rev.stage} of 5` : 'n/a', tone: rev && rev.stage >= 4 ? 'good' : rev && rev.stage <= 1 ? 'bad' : 'neutral' },
    { label: 'Risk', value: risk, tone: risk === 'High' ? 'bad' : 'neutral' },
  ];
}

export function stance(a: Analyses, rev: Reversal | null, ls: Lens[]): Stance {
  const d = a['1d'];
  const w = a['1w'];
  if (!d || !rev) return { name: 'Insufficient data', reasons: ['Not enough daily history loaded'], action: 'Do nothing based on this app until data loads.' };
  const attractive = ls[2].value === 'Higher than usual';
  const momentumUp = ls[0].value === 'Positive';
  const reasons = [
    `Daily trend ${d.trend}, structure ${d.structure.trend}`,
    `Weekly trend ${w?.trend ?? 'n/a'}`,
    `Reversal stage ${rev.stage} of 5`,
    `Long-term attractiveness: ${ls[2].value.toLowerCase()}`,
  ];
  if (momentumUp && d.trend === 'down' && rev.stage < 3) reasons.push('Short-term bounce inside a daily downtrend: treat as an unconfirmed relief rally');

  if (d.trend === 'down' && d.structure.bos?.direction === 'down' && w?.trend === 'down' && !attractive) {
    return { name: 'Consider reducing exposure', reasons, action: 'If your holding exceeds your own risk limit, review trimming it. Avoid adding into a fresh breakdown.' };
  }
  if (rev.stage >= 4) {
    return { name: 'Accumulate gradually', reasons, action: 'Trend evidence is supportive. Add in tranches, and stop if the invalidation level breaks.' };
  }
  if (attractive && rev.stage >= 2) {
    return { name: 'Accumulate gradually', reasons, action: 'Valuation context is favourable but trend is unconfirmed: keep tranches small and keep cash back.' };
  }
  if (rev.stage >= 2 || momentumUp) {
    return { name: 'Seek confirmation', reasons, action: 'Wait for a daily close above the break level and a successful retest before adding size.' };
  }
  return {
    name: 'Wait',
    reasons,
    action: attractive
      ? 'No early recovery yet. Long-term valuation looks better than usual, so if you buy at all, keep it very small and keep cash back.'
      : 'No early recovery yet. Preserve cash and watch the next triggers.',
  };
}

export interface Scenario {
  name: string;
  trigger: string;
  watch: string;
  invalidation: string;
  action: string;
}

export function scenarios(rev: Reversal | null, zones: Zones, price: number): Scenario[] {
  const s = zones.supports[0];
  const r = zones.resistances[0];
  const sup = s ? usd(s.low) : 'the nearest support';
  const res = r ? usd(r.high) : 'the nearest resistance';
  const inv = rev?.invalidation && rev.invalidation < price ? usd(rev.invalidation) : sup;
  return [
    { name: 'Bullish breakout', trigger: `Daily close above ${res} with above-average volume`, watch: 'Retest of the broken zone holds', invalidation: `Daily close back below ${res}`, action: 'Add a planned tranche after the retest, not on the spike.' },
    { name: 'Sideways range', trigger: `Closes stay between ${sup} and ${res}`, watch: 'Volume and volatility contracting', invalidation: 'A daily close outside the range', action: 'Keep any scheduled DCA small; avoid chasing moves inside the range.' },
    { name: 'Relief rally', trigger: 'Bounce on 1H/4H while daily trend stays down', watch: 'Weak volume, rising open interest, rejection at resistance', invalidation: `Daily close above ${res} followed by a higher low`, action: 'Do not treat as a reversal until stages 3-4 are met.' },
    { name: 'Bearish breakdown', trigger: `Daily close below ${inv}`, watch: 'Expanding volume, failed retest from below', invalidation: `Quick reclaim and close back above ${inv}`, action: 'Pause buys; check exposure against your drawdown limit.' },
  ];
}

export interface Snapshot {
  at: number;
  price: number;
  stage: number | null;
  stance: string;
  trend: string;
  patterns: Record<string, string>;
}

export function snapshot(a: Analyses, rev: Reversal | null, st: Stance, price: number, now: number): Snapshot {
  const patterns: Record<string, string> = {};
  for (const tf of TIMEFRAMES) for (const p of a[tf]?.patterns ?? []) patterns[p.id] = p.status;
  return { at: now, price, stage: rev?.stage ?? null, stance: st.name, trend: a['1d']?.trend ?? 'n/a', patterns };
}

export function whatChanged(prev: Snapshot | null, next: Snapshot): string[] {
  if (!prev) return ['First visit on this device: nothing to compare yet.'];
  const out = [`Price ${((next.price / prev.price - 1) * 100).toFixed(1)}% since ${new Date(prev.at).toISOString().slice(0, 16).replace('T', ' ')} UTC`];
  if (prev.stance !== next.stance) out.push(`Stance changed: ${prev.stance} → ${next.stance}`);
  if (prev.stage !== next.stage) out.push(`Reversal stage ${prev.stage ?? 'n/a'} → ${next.stage ?? 'n/a'}`);
  if (prev.trend !== next.trend) out.push(`Daily trend ${prev.trend} → ${next.trend}`);
  for (const [id, status] of Object.entries(next.patterns)) {
    const [tf, name] = id.split(':');
    const before = prev.patterns[id];
    if (!before) out.push(`New ${tf} pattern: ${name} (${status})`);
    else if (before !== status) out.push(`${tf} ${name}: ${before} → ${status}`);
  }
  return out.slice(0, 10);
}

export interface Briefing {
  title: string;
  items: string[];
}

export function briefing(input: {
  a: Analyses;
  rev: Reversal | null;
  st: Stance;
  zones: Zones;
  signals: Signal[];
  comp: Composite;
  changes: string[];
  gaps: string[];
}): Briefing[] {
  const { a, rev, st, zones, signals, comp, changes, gaps } = input;
  const d = a['1d'];
  const line = (s: Signal) => `${s.label} (${s.detail})`;
  return [
    { title: 'What changed', items: changes },
    {
      title: 'Current regime',
      items: [d ? `Daily trend ${d.trend}; swing structure ${d.structure.trend}; volatility ${d.volatility}.` : 'Daily data unavailable.'],
    },
    { title: 'Bullish evidence', items: signals.filter((s) => s.value > 0).map(line) },
    { title: 'Bearish evidence', items: signals.filter((s) => s.value < 0).map(line) },
    {
      title: 'Patterns by timeframe',
      items: TIMEFRAMES.map((tf) => {
        const live = a[tf]?.patterns.filter(isActive) ?? [];
        return `${TF_LABEL[tf]}: ${live.length ? live.map((p) => `${p.name} (${p.status})`).join(', ') : a[tf] ? 'no active pattern' : 'no data'}`;
      }),
    },
    {
      title: 'Key zones',
      items: [
        ...zones.resistances.map((z) => `Resistance ${usd(z.low)}–${usd(z.high)}`),
        ...zones.supports.map((z) => `Support ${usd(z.low)}–${usd(z.high)}`),
      ],
    },
    {
      title: 'Next triggers and invalidation',
      items: [
        rev?.breakLevel ? `Watch daily closes around ${usd(rev.breakLevel)} (structure level).` : 'No structure level available.',
        rev?.invalidation ? `Recovery thesis is invalidated by a daily close below ${usd(rev.invalidation)}.` : 'No invalidation level available.',
        ...(rev?.conflicts ?? []),
      ],
    },
    { title: 'Data gaps', items: [`Evidence coverage ${Math.round(comp.coverage * 100)}% of weight.`, ...gaps] },
    { title: 'Conditional action', items: [`${st.name}: ${st.action}`] },
  ];
}
