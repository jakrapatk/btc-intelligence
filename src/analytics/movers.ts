import { changeOver, DAY_MS, diffOver, type Point } from './context';

export type Window = 7 | 30;
export type Effect = 'headwind' | 'tailwind' | 'little change' | 'background' | 'no recent data';

export interface Mover {
  label: string;
  /** Signed change, already formatted, or 'n/a'. */
  change: string;
  effect: Effect;
  /** Date of the newest observation used. */
  asOf: number | null;
}

export interface Movers {
  headline: string;
  reading: string[];
  rows: Mover[];
}

export interface MoverInput {
  btc: Point[];
  eth: Point[] | null;
  macro: Record<string, Point[]> | null;
  stablecoins: Point[] | null;
}

/** Government series are published days late; beyond this they say nothing about "now". */
const MAX_AGE = 10 * DAY_MS;
const signed = (v: number, digits: number) => `${v > 0 ? '+' : ''}${v.toFixed(digits)}`;

interface Factor {
  label: string;
  points: Point[] | undefined | null;
  /** 'points' = difference in percentage points; 'percent' = relative change. */
  kind: 'points' | 'percent';
  /** Smallest change worth mentioning, per window. */
  min: Record<Window, number>;
  /** What a rise usually means for bitcoin; null = shown as background only. */
  rise: 'headwind' | 'tailwind' | null;
}

function measure(f: Factor, days: Window, now: number): Mover {
  const points = f.points ?? [];
  const asOf = points.at(-1)?.t ?? null;
  const raw = f.kind === 'points' ? diffOver(points, days) : changeOver(points, days);
  if (raw === null || asOf === null || now - asOf > MAX_AGE) return { label: f.label, change: 'n/a', effect: 'no recent data', asOf };
  const change = f.kind === 'points' ? `${signed(raw, 2)} pts` : `${signed(raw * 100, 1)}%`;
  let effect: Effect;
  if (Math.abs(raw) < f.min[days]) effect = 'little change';
  else if (!f.rise) effect = 'background';
  else effect = raw > 0 === (f.rise === 'tailwind') ? 'tailwind' : 'headwind';
  return { label: f.label, change, effect, asOf };
}

/**
 * Set bitcoin's move beside the few factors we can lawfully read, using fixed rules of thumb.
 * It reports what is consistent with the move, never what caused it.
 */
export function marketMovers(input: MoverInput, days: Window, now: number): Movers {
  const small = { 7: 0.02, 30: 0.05 }[days];
  const rows = [
    { label: 'US 10-year yield', points: input.macro?.DGS10, kind: 'points', min: { 7: 0.1, 30: 0.2 }, rise: 'headwind' },
    { label: 'US 10-year real yield', points: input.macro?.DFII10, kind: 'points', min: { 7: 0.1, 30: 0.2 }, rise: 'headwind' },
    { label: 'US dollar (broad index)', points: input.macro?.DTWEXBGS, kind: 'percent', min: { 7: 0.005, 30: 0.01 }, rise: 'headwind' },
    { label: 'Stablecoin supply', points: input.stablecoins, kind: 'percent', min: { 7: 0.005, 30: 0.01 }, rise: 'tailwind' },
    { label: 'Brent oil', points: input.macro?.DCOILBRENTEU, kind: 'percent', min: { 7: 0.03, 30: 0.06 }, rise: null },
  ].map((f) => measure(f as Factor, days, now));

  const btc = changeOver(input.btc, days);
  const eth = changeOver(input.eth ?? [], days);
  rows.unshift({
    label: 'Ether',
    change: eth === null ? 'n/a' : `${signed(eth * 100, 1)}%`,
    effect: eth === null ? 'no recent data' : 'background',
    asOf: input.eth?.at(-1)?.t ?? null,
  });

  if (btc === null) return { headline: 'Not enough bitcoin history.', reading: [], rows };
  const direction = btc <= -small ? 'fell' : btc >= small ? 'rose' : 'flat';
  const headline =
    direction === 'flat'
      ? `Bitcoin barely moved over ${days} days (${signed(btc * 100, 1)}%).`
      : `Bitcoin ${direction} ${Math.abs(btc * 100).toFixed(1)}% over ${days} days.`;

  const reading: string[] = [];
  const named = (effect: Effect) => rows.filter((r) => r.effect === effect).map((r) => `${r.label} ${r.change}`);
  if (direction !== 'flat') {
    const [fits, against] = direction === 'fell' ? (['headwind', 'tailwind'] as const) : (['tailwind', 'headwind'] as const);
    reading.push(
      named(fits).length
        ? `Consistent with the move: ${named(fits).join(', ')}.`
        : 'Nothing tracked here fits the move. News, ETF flows or positioning, which this card cannot see, may matter more.',
    );
    if (named(against).length) reading.push(`Pointing the other way: ${named(against).join(', ')}.`);
  }
  if (eth !== null) {
    const gap = eth - btc;
    reading.push(
      Math.abs(gap) < small
        ? 'Ether moved much like bitcoin, which suggests something affecting crypto broadly.'
        : `Ether did ${gap > 0 ? 'better' : 'worse'} than bitcoin by ${Math.abs(gap * 100).toFixed(1)} points, so the two are not moving as one.`,
    );
  }
  return { headline, reading, rows };
}
