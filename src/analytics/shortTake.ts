import type { Analyses } from './analyse';
import type { AnalystTake } from './analystTake';
import { closeTime } from './candles';
import { usd } from './decision';
import { divergenceSummary } from './divergenceSummary';
import { SHORT_TERM, TF_LABEL, type Timeframe } from './types';

/** The nearest confirmed swing level on the given side of price. */
function nearest(a: Analyses, tf: Timeframe, price: number, side: 'above' | 'below'): number | null {
  const prices = (a[tf]?.structure.swings ?? [])
    .slice(-12)
    .filter((s) => (side === 'above' ? s.type === 'H' && s.price > price : s.type === 'L' && s.price < price))
    .map((s) => s.price);
  if (!prices.length) return null;
  return side === 'above' ? Math.min(...prices) : Math.max(...prices);
}

/**
 * The short-term reading (next few hours): 1H sets the direction, 15M only times it,
 * and 4H says whether the move goes with or against the bigger current.
 */
export function shortTake(a: Analyses, price: number): AnalystTake {
  const h1 = a['1h']?.trend;
  const m15 = a['15m']?.trend;
  const h4 = a['4h']?.trend;

  let verdict: string;
  if (!h1 || !m15 || h1 === 'n/a' || m15 === 'n/a') verdict = 'Not enough data for a short-term reading.';
  else if (h1 === 'up' && m15 === 'up') verdict = 'Short-term momentum is up: 1H and 15M agree.';
  else if (h1 === 'down' && m15 === 'down') verdict = 'Short-term momentum is down: 1H and 15M agree.';
  else if (h1 === 'up' && m15 === 'down') verdict = 'Pullback inside a 1H uptrend.';
  else if (h1 === 'down' && m15 === 'up') verdict = 'Bounce inside a 1H downtrend, not a turn yet.';
  else verdict = 'No clear short-term direction.';

  const context: string[] = [];
  if (h4 === 'up' || h4 === 'down') {
    const against = (h4 === 'up' && h1 === 'down') || (h4 === 'down' && h1 === 'up');
    context.push(`4H trend is ${h4}${against ? ': the 1H move goes against it, so trust it less' : ''}.`);
  } else context.push('4H trend is mixed: expect false starts.');
  const rows = divergenceSummary(a, ['1h', '15m']);
  if (rows.some((r) => r.bias === 'bullish') && rows.some((r) => r.bias === 'bearish')) {
    context.push('Divergences point both ways: wait for a candle to close past a level.');
  } else if (rows.length) {
    context.push(`${[...new Set(rows.map((r) => TF_LABEL[r.tf]))].join(' and ')} divergence leans ${rows[0].bias}: an early hint only.`);
  }

  const levels: string[] = [];
  for (const side of ['above', 'below'] as const) {
    const found = SHORT_TERM.flatMap((tf) => {
      const level = nearest(a, tf, price, side);
      return level === null ? [] : [{ tf, level }];
    })
      // Nearest first, so "then" always means a further step.
      .sort((p, q) => (side === 'above' ? p.level - q.level : q.level - p.level))
      .map((x) => `${TF_LABEL[x.tf]} closes ${side} ${usd(x.level)}`);
    if (found.length) levels.push(`${side === 'above' ? 'Stronger' : 'Weaker'} if: ${found.join(', then ')}`);
  }

  const last = a['15m']?.candles.at(-1)?.t;
  // The candle after the last closed one is still forming.
  return { verdict, context, levels, nextCheck: last === undefined ? null : closeTime(closeTime(last, '15m'), '15m') };
}
