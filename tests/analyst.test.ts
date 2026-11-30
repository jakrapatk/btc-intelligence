import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Analyses } from '../src/analytics/analyse';
import { analystTake, type AnalystTake } from '../src/analytics/analystTake';
import type { buildView } from '../src/analytics/buildView';
import { acceptable, rewrite, textOf } from '../src/notify/gemini';
import { formatReport } from '../src/notify/report';

const T = Date.UTC(2026, 0, 5);
const frame = (trend: string, recentDivergences: object[] = []) => ({
  candles: Array.from({ length: 30 }, (_, i) => ({ t: T + i * 14_400_000 })),
  trend,
  recentDivergences,
  patterns: [],
  ind: { atr: [500], macd: { hist: [-1] } },
  structure: { lastHigh: { price: 61_000 }, lastLow: { price: 59_000 } },
});
const view = { rev: { stage: 1, invalidation: 57_300 }, zones: { resistances: [{ high: 62_500 }] } } as unknown as ReturnType<typeof buildView>;
const d = (bias: string) => ({ bias, kind: 'regular', indicator: 'RSI', detectedAt: 25 });

describe('analyst take', () => {
  const a = { '1d': frame('down'), '4h': frame('down', [d('bullish')]), '1h': frame('down', [d('bearish')]) } as unknown as Analyses;
  const take = analystTake(a, view, 60_000);

  it('weighs the higher timeframe and respects the daily trend', () => {
    expect(take.verdict).toBe('Bounce attempt inside a downtrend, not a confirmed reversal.');
    expect(take.context[0]).toContain('4H carries more weight, but the daily trend is down');
  });

  it('gives close-based levels and the next 4H close', () => {
    expect(take.levels).toEqual([
      'Stronger if: 4H closes above $61.0k, then daily closes above $62.5k',
      'Weaker if: 4H closes below $59.0k',
      'Recovery idea invalid below: $57.3k (daily close)',
    ]);
    expect(take.nextCheck).toBe(T + 31 * 14_400_000);
  });

  it('says so when price has already lost the invalidation level', () => {
    expect(analystTake(a, view, 57_000).levels.at(-1)).toContain('in doubt');
  });
});

describe('AI wording guard', () => {
  it('rejects wording that is not concise', () => {
    expect(acceptable('The bounce is still inside a downtrend. '.repeat(6), 'downtrend')).toBe(false);
  });

  const notes = 'Bounce attempt inside a downtrend, not a confirmed reversal. 4H bullish vs 1H bearish. Stage 1 of 5.';

  it('accepts a faithful rewrite', () => {
    expect(acceptable('Price is trying to bounce within a downtrend. A reversal is not confirmed yet.', notes)).toBe(true);
  });

  it.each([
    'Price is trying to bounce and should reach 65000 soon.',
    'This bounce is likely to continue higher from here.',
    'A good moment to buy while the downtrend pauses a little.',
    'The market has turned into a strong uptrend again now.',
    'There is a 70% reading that the bounce keeps going.',
    '',
  ])('rejects: %s', (text) => {
    expect(acceptable(text, notes)).toBe(false);
  });

  const take: AnalystTake = { verdict: 'Bounce attempt inside a downtrend.', context: [], levels: [], nextCheck: null };
  afterEach(() => vi.unstubAllGlobals());

  it('reads either response shape', () => {
    expect(textOf({ output_text: 'a' })).toBe('a');
    expect(textOf({ steps: [{ type: 'thought', content: [{ text: 'x' }] }, { type: 'model_output', content: [{ text: 'b' }] }] })).toBe('b');
  });

  it('falls back to rules on errors and sends the key only in a header', async () => {
    const calls: [string, RequestInit][] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return new Response('quota', { status: 429 });
    });
    expect(await rewrite(take, 'test-key', () => {})).toBeNull();
    expect(calls[0][0]).not.toContain('test-key');
    expect((calls[0][1].headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');
  });

  it('returns accepted wording', async () => {
    const text = 'Price is trying to bounce while the downtrend is still in place.';
    vi.stubGlobal('fetch', async () => Response.json({ status: 'completed', output_text: text }));
    expect(await rewrite(take, 'test-key', () => {})).toBe(text);
  });
});

describe('report', () => {
  it('adds a time-stamped short-term section only when there is 15M data', () => {
    const take: AnalystTake = { verdict: 'Rule verdict.', context: ['Stage.'], levels: [], nextCheck: null };
    const v = { zones: { supports: [], resistances: [] }, stance: { name: 'Wait' }, rev: null, fearGreed: null } as unknown as ReturnType<typeof buildView>;
    const short = (trend: string) => ({ trend, candles: [{ t: Date.UTC(2026, 0, 5, 1, 0) }], structure: { swings: [] }, recentDivergences: [], patterns: [], ind: { atr: [500] } });
    const a = { '15m': short('up'), '1h': short('up') } as unknown as Parameters<typeof formatReport>[1];
    const { message } = formatReport(v, a, 60_000, null, take);
    expect(message).toContain('SHORT TERM 15M/1H (as of 08:15 Bangkok)\nShort-term momentum is up: 1H and 15M agree.');
    expect(formatReport(v, {}, 60_000, null, take).message).not.toContain('SHORT TERM');
  });

  it('keeps the rule reading and adds AI wording below it', () => {
    const take: AnalystTake = { verdict: 'Rule verdict.', context: ['Conflict line.', 'Stage.'], levels: ['Level line'], nextCheck: null };
    const v = { zones: { supports: [], resistances: [] }, stance: { name: 'Wait' }, rev: null, fearGreed: null } as unknown as ReturnType<typeof buildView>;
    const { message } = formatReport(v, {}, 60_000, null, take, 'Plain words.');
    const order = ['Rule verdict.', 'Conflict line.', 'Level line', 'IN PLAIN WORDS (AI)', 'Plain words.'].map((x) => message.indexOf(x));
    expect(order.every((i, n) => i >= 0 && (n === 0 || i > order[n - 1]))).toBe(true);
    expect(formatReport(v, {}, 60_000, null, take).message).not.toContain('(AI)');
  });
});
