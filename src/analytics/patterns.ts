import { atr as atrOf, relativeVolume } from './indicators';
import { findPivots, zigzag, type Pivot } from './structure';
import type { Bias, Candle, Series, Timeframe } from './types';

export interface PatternConfig {
  /** Bars either side of a pivot; also the confirmation delay. */
  pivotK: number;
  /** Boundary touch / violation tolerance, in ATRs. */
  tolAtr: number;
  /** Close must clear a boundary by this many ATRs to count as a breakout. */
  breakoutAtr: number;
  minRelVol: number;
  lookbacks: number[];
}

export const DEFAULT_PATTERN_CONFIG: PatternConfig = {
  pivotK: 3,
  tolAtr: 0.4,
  breakoutAtr: 0.25,
  minRelVol: 1.2,
  lookbacks: [50, 90, 160],
};

export type PatternStatus =
  | 'forming'
  | 'attempted'
  | 'confirmed'
  | 'retest'
  | 'failed'
  | 'invalidated'
  | 'target hit'
  | 'expired';

/** A straight line in bar-index space. */
export interface Line {
  slope: number;
  intercept: number;
}
export const at = (l: Line, i: number) => l.slope * i + l.intercept;

export interface Pattern {
  id: string;
  tf: Timeframe;
  name: string;
  bias: Bias;
  upper: Line;
  lower: Line;
  startIndex: number;
  startTime: number;
  /** Last pivot used by the geometry. */
  endTime: number;
  /** Open time of the bar whose close first made this pattern knowable. */
  detectedTime: number;
  detectedIndex: number;
  /** Bars between the last pivot and its confirmation. */
  confirmDelay: number;
  pivots: Pivot[];
  height: number;
  /** 0-100 geometric tidiness. Not a probability. */
  quality: number;
  qualityNotes: string[];
  status: PatternStatus;
  statusIndex: number;
  direction: 'up' | 'down' | null;
  breakoutIndex: number | null;
  /** Boundary prices at the latest closed bar (or at the breakout once it happened). */
  upLevel: number;
  downLevel: number;
  /** Conditional measured-move ranges, not predictions. */
  targetUp: [number, number] | null;
  targetDown: [number, number] | null;
  invalidation: string;
  breakoutRelVol: number | null;
}

interface Candidate {
  name: string;
  bias: Bias;
  upper: Line;
  lower: Line;
  start: number;
  end: number;
  pivots: Pivot[];
  height: number;
  quality: number;
  qualityNotes: string[];
  /** Which breakout directions complete the pattern. */
  directions: ('up' | 'down')[];
  /** Bars after detection before an unbroken formation is dropped. */
  maxLife: number;
}

function lineThrough(a: Pivot, b: Pivot): Line {
  const slope = (b.price - a.price) / (b.i - a.i);
  return { slope, intercept: a.price - slope * a.i };
}

/** Among lines through pivot pairs, pick the one most touched and least violated. */
function fitBoundary(c: Candle[], pivots: Pivot[], side: 'H' | 'L', tol: number, end: number) {
  let best: { line: Line; touches: Pivot[]; first: number; score: number } | null = null;
  for (let a = 0; a < pivots.length - 1; a++) {
    for (let b = a + 1; b < pivots.length; b++) {
      if (pivots[b].i - pivots[a].i < 5) continue;
      const line = lineThrough(pivots[a], pivots[b]);
      const first = pivots[a].i;
      const touches = pivots.filter((p) => p.i >= first && Math.abs(p.price - at(line, p.i)) <= tol);
      let violations = 0;
      for (let i = first; i <= end; i++) {
        const over = side === 'H' ? c[i].c - at(line, i) : at(line, i) - c[i].c;
        if (over > tol) violations++;
      }
      if (violations > Math.max(1, (end - first) * 0.05)) continue;
      const span = touches[touches.length - 1].i - first;
      const score = touches.length * 10 + span * 0.1 - violations * 5;
      if (!best || score > best.score) best = { line, touches, first, score };
    }
  }
  return best;
}

function trendlineCandidate(
  c: Candle[],
  atr: Series,
  swings: Pivot[],
  t: number,
  lookback: number,
  cfg: PatternConfig,
): Candidate | null {
  const unit = atr[t];
  if (!unit) return null;
  const tol = cfg.tolAtr * unit;
  const win = swings.filter((p) => p.i >= t - lookback);
  const highs = win.filter((p) => p.type === 'H');
  const lows = win.filter((p) => p.type === 'L');
  if (highs.length < 2 || lows.length < 2) return null;
  const up = fitBoundary(c, highs, 'H', tol, t);
  const lo = fitBoundary(c, lows, 'L', tol, t);
  if (!up || !lo || up.touches.length + lo.touches.length < 4) return null;

  const start = Math.max(up.first, lo.first);
  const lastTouch = Math.max(up.touches[up.touches.length - 1].i, lo.touches[lo.touches.length - 1].i);
  const duration = t - start;
  if (duration < 12 || lastTouch - start < 8) return null;

  const w0 = at(up.line, start) - at(lo.line, start);
  const w1 = at(up.line, t) - at(lo.line, t);
  if (w0 <= unit || w1 <= unit * 0.5) return null;

  let inside = 0;
  for (let i = start; i <= t; i++) {
    if (c[i].c <= at(up.line, i) + tol && c[i].c >= at(lo.line, i) - tol) inside++;
  }
  const containment = inside / (duration + 1);
  if (containment < 0.9) return null;

  // Total drift over the formation, in ATRs, decides flat vs sloped.
  const driftU = (up.line.slope * duration) / unit;
  const driftL = (lo.line.slope * duration) / unit;
  const dir = (d: number) => (Math.abs(d) < 1 ? 0 : Math.sign(d));
  const u = dir(driftU);
  const l = dir(driftL);
  const ratio = w1 / w0;
  const converging = ratio < 0.72;
  const parallel = ratio >= 0.72 && ratio <= 1.28;

  let name: string;
  let bias: Bias = 'neutral';
  if (converging) {
    if (u === 0 && l === 1) [name, bias] = ['Ascending triangle', 'bullish'];
    else if (u === -1 && l === 0) [name, bias] = ['Descending triangle', 'bearish'];
    else if (u === -1 && l === 1) name = 'Symmetrical triangle';
    else if (u === 1 && l === 1) [name, bias] = ['Rising wedge', 'bearish'];
    else if (u === -1 && l === -1) [name, bias] = ['Falling wedge', 'bullish'];
    else return null;
  } else if (parallel) {
    if (u === 0 && l === 0) name = 'Rectangle';
    else if (u === 1 && l === 1) name = 'Ascending channel';
    else if (u === -1 && l === -1) name = 'Descending channel';
    else return null;
  } else return null;

  // A sharp move into a short, compact pattern turns it into a flag or pennant.
  const poleFrom = Math.max(0, start - 15);
  const before = c.slice(poleFrom, start + 1);
  if (duration <= 30 && before.length > 3) {
    const rise = c[start].h - Math.min(...before.map((x) => x.l));
    const fall = Math.max(...before.map((x) => x.h)) - c[start].l;
    const poleDir = rise >= fall ? 'up' : 'down';
    const pole = Math.max(rise, fall);
    if (pole >= 5 * unit && w0 <= pole * 0.6) {
      const counter = poleDir === 'up' ? u <= 0 && l <= 0 : u >= 0 && l >= 0;
      if (parallel && counter) {
        name = poleDir === 'up' ? 'Bull flag' : 'Bear flag';
        bias = poleDir === 'up' ? 'bullish' : 'bearish';
      } else if (name === 'Symmetrical triangle') {
        name = poleDir === 'up' ? 'Bull pennant' : 'Bear pennant';
        bias = poleDir === 'up' ? 'bullish' : 'bearish';
      }
    }
  }

  const touches = up.touches.length + lo.touches.length;
  const quality = Math.round(
    Math.min(40, (touches - 3) * 13) + ((containment - 0.9) / 0.1) * 30 + Math.min(30, duration / 3),
  );
  const apex = converging ? (lo.line.intercept - up.line.intercept) / (up.line.slope - lo.line.slope) : Infinity;
  return {
    name,
    bias,
    upper: up.line,
    lower: lo.line,
    start,
    end: lastTouch,
    pivots: [...up.touches, ...lo.touches].filter((p) => p.i >= start).sort((a, b) => a.i - b.i),
    height: w0,
    quality: Math.max(0, Math.min(100, quality)),
    qualityNotes: [`${touches} boundary touches`, `${Math.round(containment * 100)}% of closes contained`, `${duration} bars`],
    directions: ['up', 'down'],
    maxLife: Math.min(Math.round(duration), Number.isFinite(apex) ? Math.max(1, Math.floor(apex - t)) : Infinity),
  };
}

const flat = (price: number): Line => ({ slope: 0, intercept: price });

/** Double/triple tops and bottoms, head-and-shoulders: built from the latest swings. */
function reversalCandidates(c: Candle[], atr: Series, swings: Pivot[], t: number): Candidate[] {
  const unit = atr[t];
  if (!unit) return [];
  const out: Candidate[] = [];
  for (const side of ['H', 'L'] as const) {
    const top = side === 'H';
    const sign = top ? 1 : -1;
    const lastIdx = swings.map((p) => p.type).lastIndexOf(side);
    if (lastIdx < 2) continue;
    const take = (count: number) => (lastIdx - (count * 2 - 2) >= 0 ? swings.slice(lastIdx - (count * 2 - 2), lastIdx + 1) : null);
    const priorMoveOk = (first: Pivot, depth: number) => {
      const before = c.slice(Math.max(0, first.i - 40), first.i);
      if (!before.length) return false;
      const extreme = top ? Math.min(...before.map((x) => x.l)) : Math.max(...before.map((x) => x.h));
      return sign * (first.price - extreme) >= depth;
    };
    const make = (
      name: string,
      seq: Pivot[],
      neck: Line,
      extreme: number,
      height: number,
      match: number,
    ): Candidate => {
      const duration = seq[seq.length - 1].i - seq[0].i;
      return {
        name,
        bias: top ? 'bearish' : 'bullish',
        upper: top ? flat(extreme) : neck,
        lower: top ? neck : flat(extreme),
        start: seq[0].i,
        end: seq[seq.length - 1].i,
        pivots: seq,
        height,
        quality: Math.round(Math.max(0, 1 - match) * 50 + Math.min(30, (height / unit) * 6) + Math.min(20, duration / 3)),
        qualityNotes: [`${(height / unit).toFixed(1)} ATR deep`, `${duration} bars`, `peak mismatch ${(match * 100).toFixed(0)}%`],
        directions: [top ? 'down' : 'up'],
        maxLife: Math.max(15, duration),
      };
    };

    // Three same-side pivots (five swings).
    const five = take(3);
    if (five) {
      const [a, n1, b, n2, d] = five;
      const prices = [a.price, b.price, d.price];
      const spread = Math.max(...prices) - Math.min(...prices);
      const neckPrice = top ? Math.min(n1.price, n2.price) : Math.max(n1.price, n2.price);
      const shouldersLevel = Math.abs(a.price - d.price) <= 1.5 * unit;
      const headStands = sign * (b.price - a.price) >= unit && sign * (b.price - d.price) >= unit;
      if (shouldersLevel && headStands && d.i - a.i >= 15) {
        const neck = lineThrough(n1, n2);
        const height = sign * (b.price - at(neck, b.i));
        if (height >= 2 * unit && priorMoveOk(a, height * 0.5)) {
          out.push(
            make(top ? 'Head and shoulders' : 'Inverse head and shoulders', five, neck, b.price, height, Math.abs(a.price - d.price) / (1.5 * unit)),
          );
        }
      } else if (spread <= 1.0 * unit && d.i - a.i >= 20) {
        const extreme = top ? Math.max(...prices) : Math.min(...prices);
        const height = sign * (extreme - neckPrice);
        if (height >= 2 * unit && priorMoveOk(a, height)) {
          out.push(make(top ? 'Triple top' : 'Triple bottom', five, flat(neckPrice), extreme, height, spread / unit));
        }
      }
    }
    // Two same-side pivots (three swings).
    const three = take(2);
    if (three) {
      const [a, n, b] = three;
      const diff = Math.abs(a.price - b.price);
      const extreme = top ? Math.max(a.price, b.price) : Math.min(a.price, b.price);
      const height = sign * (extreme - n.price);
      if (diff <= 0.8 * unit && b.i - a.i >= 10 && height >= 2 * unit && priorMoveOk(a, height)) {
        out.push(make(top ? 'Double top' : 'Double bottom', three, flat(n.price), extreme, height, diff / (0.8 * unit)));
      }
    }
  }
  return out;
}

/**
 * Walk the bars after detection and derive the lifecycle. Only closes move a pattern
 * to confirmed/failed; wicks and low-volume breaks are only "attempted".
 */
export function evaluate(
  c: Candle[],
  atr: Series,
  relVol: Series,
  cand: Pick<Candidate, 'upper' | 'lower' | 'height' | 'directions' | 'maxLife'>,
  detected: number,
  cfg: PatternConfig,
) {
  let status: PatternStatus = 'forming';
  let statusIndex = detected;
  let direction: 'up' | 'down' | null = null;
  let breakoutIndex: number | null = null;
  let level = 0;
  const set = (s: PatternStatus, i: number) => {
    if (status !== s) {
      status = s;
      statusIndex = i;
    }
  };
  for (let i = detected; i < c.length; i++) {
    const unit = atr[i] ?? 0;
    const buffer = cfg.breakoutAtr * unit;
    const up = at(cand.upper, i);
    const down = at(cand.lower, i);
    if (breakoutIndex === null) {
      const closedUp = c[i].c > up + buffer;
      const closedDown = c[i].c < down - buffer;
      if (closedUp || closedDown) {
        const dir = closedUp ? 'up' : 'down';
        if (!cand.directions.includes(dir)) {
          set('invalidated', i);
          break;
        }
        // The first bar of the data has no volume baseline; treat that as unfiltered.
        if ((relVol[i] ?? cfg.minRelVol) >= cfg.minRelVol) {
          direction = dir;
          breakoutIndex = i;
          level = dir === 'up' ? up : down;
          set('confirmed', i);
        } else set('attempted', i);
      } else if (
        (cand.directions.includes('up') && c[i].h > up + buffer) ||
        (cand.directions.includes('down') && c[i].l < down - buffer)
      ) {
        set('attempted', i);
      } else if ((status as PatternStatus) === 'attempted' && i - statusIndex > 3) set('forming', i);
      if (breakoutIndex === null && i - detected >= cand.maxLife) {
        set('expired', i);
        break;
      }
    }
    if (breakoutIndex !== null) {
      const sign = direction === 'up' ? 1 : -1;
      const boundary = at(direction === 'up' ? cand.upper : cand.lower, i);
      const target = level + sign * cand.height * 0.75;
      if (sign * ((direction === 'up' ? c[i].h : c[i].l) - target) >= 0) {
        set('target hit', i);
        break;
      }
      if (i === breakoutIndex) continue;
      if (sign * (c[i].c - boundary) < -buffer) {
        set('failed', i);
        break;
      }
      const touched = direction === 'up' ? c[i].l <= boundary + buffer : c[i].h >= boundary - buffer;
      if (touched) set('retest', i);
    }
  }
  return { status: status as PatternStatus, statusIndex, direction: direction as 'up' | 'down' | null, breakoutIndex, level };
}

const TERMINAL: PatternStatus[] = ['failed', 'invalidated', 'target hit', 'expired'];
export const isActive = (p: Pattern) => !TERMINAL.includes(p.status);

function overlap(a: Pattern, b: Pattern): number {
  const from = Math.max(a.startTime, b.startTime);
  const to = Math.min(a.endTime, b.endTime);
  const shorter = Math.min(a.endTime - a.startTime, b.endTime - b.startTime) || 1;
  return Math.max(0, to - from) / shorter;
}

const family = (name: string) =>
  /top|Head and shoulders$/.test(name) && !/Inverse/.test(name)
    ? 'top'
    : /bottom|Inverse/.test(name)
      ? 'bottom'
      : 'lines';

/**
 * Detect patterns walk-forward: every candidate is built only from bars up to its detection
 * bar, then judged on later bars. Results never repaint when new candles arrive.
 * `c` must contain closed candles only.
 */
export function detectPatterns(c: Candle[], tf: Timeframe, cfg: PatternConfig = DEFAULT_PATTERN_CONFIG, history = 60): Pattern[] {
  if (c.length < 40) return [];
  const atr = atrOf(c);
  const relVol = relativeVolume(c);
  const pivots = findPivots(c, cfg.pivotK);
  const detectionBars = [...new Set(pivots.map((p) => p.confirmedAt))].sort((a, b) => a - b).slice(-history);
  const found: Pattern[] = [];
  const last = c.length - 1;

  for (const t of detectionBars) {
    const swings = zigzag(pivots, atr, t, 1);
    const candidates = [
      ...cfg.lookbacks.map((lb) => trendlineCandidate(c, atr, swings, t, lb, cfg)),
      ...reversalCandidates(c, atr, swings, t),
    ];
    for (const cand of candidates) {
      if (!cand) continue;
      const res = evaluate(c, atr, relVol, cand, t, cfg);
      // Geometry that was already broken on its detection bar was never actionable.
      if (res.statusIndex === t && res.status !== 'forming' && res.status !== 'attempted') continue;
      const ref = res.breakoutIndex ?? last;
      const upLevel = at(cand.upper, ref);
      const downLevel = at(cand.lower, ref);
      const range = (from: number, sign: number): [number, number] => {
        const a = from + sign * cand.height * 0.75;
        const b = from + sign * cand.height;
        return [Math.max(0, Math.min(a, b)), Math.max(0, Math.max(a, b))];
      };
      const canUp = cand.directions.includes('up') && res.direction !== 'down';
      const canDown = cand.directions.includes('down') && res.direction !== 'up';
      const pattern: Pattern = {
        id: `${tf}:${cand.name}:${c[cand.start].t}:${c[t].t}`,
        tf,
        name: cand.name,
        bias: cand.bias,
        upper: cand.upper,
        lower: cand.lower,
        startIndex: cand.start,
        startTime: c[cand.start].t,
        endTime: c[cand.end].t,
        detectedTime: c[t].t,
        detectedIndex: t,
        confirmDelay: t - cand.end,
        pivots: cand.pivots,
        height: cand.height,
        quality: cand.quality,
        qualityNotes: cand.qualityNotes,
        status: res.status,
        statusIndex: res.statusIndex,
        direction: res.direction,
        breakoutIndex: res.breakoutIndex,
        upLevel,
        downLevel,
        targetUp: canUp ? range(res.direction === 'up' ? res.level : upLevel, 1) : null,
        targetDown: canDown ? range(res.direction === 'down' ? res.level : downLevel, -1) : null,
        invalidation:
          cand.directions.length === 2
            ? res.direction === 'up'
              ? 'A close back below the broken upper boundary'
              : res.direction === 'down'
                ? 'A close back above the broken lower boundary'
                : 'A close beyond one boundary voids the opposite scenario'
            : cand.directions[0] === 'down'
              ? `A close above ${Math.round(upLevel).toLocaleString('en-US')}`
              : `A close below ${Math.round(downLevel).toLocaleString('en-US')}`,
        breakoutRelVol: res.breakoutIndex === null ? null : relVol[res.breakoutIndex],
      };
      // Keep the earliest detection of any formation so later bars cannot rewrite it.
      if (found.some((f) => family(f.name) === family(pattern.name) && overlap(f, pattern) > 0.5)) continue;
      found.push(pattern);
    }
  }
  return found.sort((a, b) => b.detectedIndex - a.detectedIndex);
}

export interface CandleSignal {
  name: string;
  bias: Bias;
  t: number;
}

/** Simple one/two-bar formations on the latest closed candles. */
export function candlestickSignals(c: Candle[], lookback = 3): CandleSignal[] {
  const out: CandleSignal[] = [];
  for (let i = Math.max(1, c.length - lookback); i < c.length; i++) {
    const x = c[i];
    const p = c[i - 1];
    const body = Math.abs(x.c - x.o);
    const range = x.h - x.l;
    if (!range) continue;
    const upper = x.h - Math.max(x.o, x.c);
    const lower = Math.min(x.o, x.c) - x.l;
    if (x.c > x.o && p.c < p.o && x.c >= p.o && x.o <= p.c) out.push({ name: 'Bullish engulfing', bias: 'bullish', t: x.t });
    else if (x.c < x.o && p.c > p.o && x.c <= p.o && x.o >= p.c) out.push({ name: 'Bearish engulfing', bias: 'bearish', t: x.t });
    else if (body / range < 0.1) out.push({ name: 'Doji', bias: 'neutral', t: x.t });
    else if (lower > 2 * body && upper < body) out.push({ name: 'Hammer-shaped candle', bias: 'bullish', t: x.t });
    else if (upper > 2 * body && lower < body) out.push({ name: 'Shooting-star-shaped candle', bias: 'bearish', t: x.t });
  }
  return out;
}
