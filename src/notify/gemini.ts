import type { AnalystTake } from '../analytics/analystTake';

/** Free-tier model listed as stable in Google's docs. */
export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const prompt = (take: AnalystTake) =>
  [
    'Sum up the market notes below for a beginner in ONE plain-English sentence of at most 20 words.',
    'The rules already list the details above your sentence, so give only the bottom line.',
    'Keep the same conclusion. Use only facts in the notes. Do not add numbers, prices, predictions, probabilities or advice. No headings or markdown.',
    '',
    'NOTES:',
    take.verdict,
    ...take.context,
  ].join('\n');

const BANNED = /probab|chance|odds|likely|guarantee|\bwill\b|\bbuy\b|\bsell\b|\$|%|[*#]/i;

/**
 * Accept AI wording only if it stays inside the notes. This catches invented figures,
 * forecasts and advice; it cannot catch every wrong statement.
 */
export function acceptable(text: string, source: string): boolean {
  const t = text.trim();
  if (t.length < 30 || t.length > 200 || BANNED.test(t)) return false;
  const known = new Set(source.match(/\d+/g) ?? []);
  if ((t.match(/\d+/g) ?? []).some((n) => !known.has(n))) return false;
  // It may not introduce a direction the notes never mention.
  return ['bullish', 'bearish', 'uptrend', 'downtrend', 'confirmed'].every(
    (word) => !t.toLowerCase().includes(word) || source.toLowerCase().includes(word),
  );
}

interface Interaction {
  status?: string;
  output_text?: string;
  steps?: { type?: string; content?: { type?: string; text?: string }[] }[];
}

export function textOf(r: Interaction): string {
  if (r.output_text) return r.output_text;
  const step = [...(r.steps ?? [])].reverse().find((s) => s.type !== 'thought' && s.content?.some((c) => c.text));
  return step?.content?.map((c) => c.text ?? '').join('') ?? '';
}

/** Returns null on any problem, so the rule-based wording is used instead. */
export async function rewrite(take: AnalystTake, key: string, log: (m: string) => void = console.log): Promise<string | null> {
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      // The key travels in a header, never in the address.
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' },
      body: JSON.stringify({ model: GEMINI_MODEL, input: prompt(take), store: false, generation_config: { max_output_tokens: 1000 } }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      log(`Gemini unavailable: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      return null;
    }
    const body = (await res.json()) as Interaction;
    const text = textOf(body).trim();
    if (body.status && body.status !== 'completed') {
      log(`Gemini did not finish (${body.status}).`);
      return null;
    }
    if (!acceptable(text, prompt(take).split('NOTES:')[1])) {
      log(text ? 'Gemini wording failed the safety check; using rule wording.' : 'Gemini returned no readable text.');
      return null;
    }
    return text;
  } catch (e) {
    log(`Gemini unavailable: ${(e as Error).message}`);
    return null;
  }
}
