import { usd } from '../analytics/decision';
import { at, type Pattern } from '../analytics/patterns';
import { TF_LABEL, type Candle } from '../analytics/types';

export const PANEL_W = 600;
export const PANEL_H = 480;

const UP = '#3fb950';
const DOWN = '#f85149';
const HOT = '#f7931a';
const TEXT = '#e6edf3';
const MUTED = '#9aa4ae';

/** Names for the pivots of shapes people recognise by their points. */
function pivotNames(name: string): string[] {
  if (name === 'Head and shoulders' || name === 'Inverse head and shoulders') return ['Left shoulder', '', 'Head', '', 'Right shoulder'];
  if (name === 'Double top') return ['Top 1', '', 'Top 2'];
  if (name === 'Double bottom') return ['Bottom 1', '', 'Bottom 2'];
  if (name === 'Triple top') return ['Top 1', '', 'Top 2', '', 'Top 3'];
  if (name === 'Triple bottom') return ['Bottom 1', '', 'Bottom 2', '', 'Bottom 3'];
  return [];
}

/** What to watch, in plain words. */
export function explain(p: Pattern): string {
  const up = usd(p.upLevel);
  const down = usd(p.downLevel);
  if (p.status === 'confirmed' || p.status === 'retest') {
    const side = p.direction === 'up' ? 'above' : 'below';
    const level = p.direction === 'up' ? up : down;
    return `Broke ${p.direction} (closed ${side} ${level})${p.status === 'retest' ? ', now retesting' : ''}`;
  }
  if (p.status === 'target hit') return `Broke ${p.direction} and reached its target range`;
  if (p.status === 'failed') return 'Breakout failed: price closed back inside';
  if (p.status === 'invalidated' || p.status === 'expired') return `No longer valid (${p.status})`;
  const unit = p.status === 'attempted' ? 'Tried to break; needs' : 'Not complete; needs';
  if (p.bias === 'bearish' && /top|shoulders/i.test(p.name)) return `${unit} a close below ${down}`;
  if (p.bias === 'bullish' && /bottom|Inverse/i.test(p.name)) return `${unit} a close above ${up}`;
  return `${unit} a close above ${up} or below ${down}`;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** The body of one pattern picture, drawn from closed candles. `c` must be what the pattern was found in. */
function panel(c: Candle[], p: Pattern, badge?: string): string {
  const last = c.length - 1;
  const formedEnd = p.pivots.length ? p.pivots[p.pivots.length - 1].i : p.startIndex;
  const from = Math.max(0, p.startIndex - Math.max(8, Math.round((formedEnd - p.startIndex) * 0.25)));
  const to = Math.min(last, Math.max(p.breakoutIndex ?? 0, formedEnd) + 60);
  const lineEnd = Math.min(to, p.breakoutIndex ?? last);
  const view = c.slice(from, to + 1);

  const left = 12;
  const right = 92;
  const top = 78;
  const bottom = 404;
  const levels = [at(p.upper, p.startIndex), at(p.upper, lineEnd), at(p.lower, p.startIndex), at(p.lower, lineEnd)];
  let lo = Math.min(...view.map((x) => x.l), ...levels);
  let hi = Math.max(...view.map((x) => x.h), ...levels);
  const pad = (hi - lo) * 0.08 || 1;
  lo -= pad;
  hi += pad;
  const step = (PANEL_W - left - right) / Math.max(view.length, 1);
  const x = (i: number) => left + (i - from + 0.5) * step;
  const y = (price: number) => bottom - ((price - lo) / (hi - lo)) * (bottom - top);
  const n = (v: number) => v.toFixed(1);

  const out: string[] = [];
  const text = (tx: number, ty: number, value: string, color = TEXT, size = 17, anchor = 'start', weight = 400) =>
    out.push(
      `<text x="${n(tx)}" y="${n(ty)}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" font-family="DejaVu Sans, Helvetica, Arial, sans-serif">${esc(value)}</text>`,
    );
  const line = (x1: number, y1: number, x2: number, y2: number, color: string, width = 2, dash = '') =>
    out.push(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`);

  out.push(`<rect width="${PANEL_W}" height="${PANEL_H}" fill="#161b22"/>`);
  text(14, 30, `${TF_LABEL[p.tf]} · ${p.name}`, p.bias === 'bullish' ? UP : p.bias === 'bearish' ? DOWN : '#79c0ff', 23, 'start', 700);
  text(14, 58, explain(p), TEXT, 17);
  if (badge) text(PANEL_W - 14, 30, badge, HOT, 17, 'end', 700);

  // Shade the area between the two boundaries over the formation.
  out.push(
    `<polygon points="${[
      [x(p.startIndex), y(at(p.upper, p.startIndex))],
      [x(lineEnd), y(at(p.upper, lineEnd))],
      [x(lineEnd), y(at(p.lower, lineEnd))],
      [x(p.startIndex), y(at(p.lower, p.startIndex))],
    ]
      .map((q) => q.map(n).join(','))
      .join(' ')}" fill="${HOT}" fill-opacity="0.08"/>`,
  );

  const body = Math.max(1, step * 0.65);
  view.forEach((k, j) => {
    const i = from + j;
    const color = k.c >= k.o ? UP : DOWN;
    line(x(i), y(k.h), x(i), y(k.l), color, 1);
    out.push(`<rect x="${n(x(i) - body / 2)}" y="${n(y(Math.max(k.o, k.c)))}" width="${n(body)}" height="${n(Math.max(1, Math.abs(y(k.o) - y(k.c))))}" fill="${color}"/>`);
  });

  for (const l of [p.upper, p.lower]) line(x(p.startIndex), y(at(l, p.startIndex)), x(lineEnd), y(at(l, lineEnd)), HOT, 2.5);

  const names = pivotNames(p.name);
  if (names.length) {
    // Join the turning points so the shape stands out from the candles.
    out.push(`<polyline points="${p.pivots.map((v) => `${n(x(v.i))},${n(y(v.price))}`).join(' ')}" fill="none" stroke="#e6edf3" stroke-width="1.8" stroke-opacity="0.85"/>`);
  }
  p.pivots.forEach((v, j) => {
    out.push(`<circle cx="${n(x(v.i))}" cy="${n(y(v.price))}" r="5" fill="${HOT}" stroke="#0d1117" stroke-width="1.5"/>`);
    const label = names[j];
    if (label) {
      const anchor = x(v.i) < 80 ? 'start' : x(v.i) > PANEL_W - right - 60 ? 'end' : 'middle';
      text(x(v.i), v.type === 'H' ? y(v.price) - 11 : y(v.price) + 22, label, TEXT, 15, anchor, 700);
    }
  });
  if (p.breakoutIndex !== null && p.breakoutIndex <= to) {
    const k = c[p.breakoutIndex];
    out.push(`<circle cx="${n(x(p.breakoutIndex))}" cy="${n(y(k.c))}" r="9" fill="none" stroke="${p.direction === 'up' ? UP : DOWN}" stroke-width="3"/>`);
    text(x(p.breakoutIndex), p.direction === 'up' ? y(k.h) - 14 : y(k.l) + 26, 'breakout', p.direction === 'up' ? UP : DOWN, 15, 'middle', 700);
  }

  // Price labels at the right-hand end of each boundary.
  const upY = y(at(p.upper, lineEnd));
  let downY = y(at(p.lower, lineEnd));
  if (downY - upY < 36) downY = upY + 36;
  const axis = PANEL_W - right + 6;
  line(x(lineEnd), y(at(p.upper, lineEnd)), axis - 4, upY, HOT, 1, '3 3');
  line(x(lineEnd), y(at(p.lower, lineEnd)), axis - 4, downY, HOT, 1, '3 3');
  text(axis, upY + 5, usd(at(p.upper, lineEnd)), HOT, 16, 'start', 700);
  text(axis, downY + 5, usd(at(p.lower, lineEnd)), HOT, 16, 'start', 700);

  // Short timeframes span hours, so they need the time of day (Bangkok) as well.
  const date = (t: number) =>
    p.tf === '15m' || p.tf === '1h'
      ? `${new Date(t + 7 * 3_600_000).toISOString().slice(5, 16).replace('T', ' ')} BKK`
      : new Date(t).toISOString().slice(0, 10);
  text(14, 430, `${date(view[0].t)}`, MUTED, 14);
  text(PANEL_W - right, 430, `${date(view[view.length - 1].t)}`, MUTED, 14, 'end');
  const range = (r: [number, number]) => `${usd(r[0])}–${usd(r[1])}`;
  const targets = [p.targetUp && `up ${range(p.targetUp)}`, p.targetDown && `down ${range(p.targetDown)}`].filter(Boolean).join(' · ');
  if (targets) text(14, 452, `If it plays out: ${targets}`, MUTED, 15);
  text(14, 472, `Status: ${p.status}. A possible outcome, not a prediction.`, MUTED, 14);
  return out.join('');
}

export interface Drawing {
  candles: Candle[];
  pattern: Pattern;
  /** Short label such as a priority rank. */
  badge?: string;
}

/** One picture, or several stacked into a single image for the phone. */
export function patternSvg(items: Drawing[]): string {
  const gap = 8;
  const height = items.length * (PANEL_H + gap) - gap;
  const body = items.map((d, i) => `<g transform="translate(0 ${i * (PANEL_H + gap)})">${panel(d.candles, d.pattern, d.badge)}</g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PANEL_W}" height="${height}" viewBox="0 0 ${PANEL_W} ${height}"><rect width="${PANEL_W}" height="${height}" fill="#0d1117"/>${body}</svg>`;
}
