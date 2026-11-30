import { aggregate, closeTime, dedupe } from '../analytics/candles';
import type { Candle, Timeframe } from '../analytics/types';
import { TIMEFRAMES } from '../analytics/types';
import { getJson } from './http';
import { load, save } from './storage';

export type Venue = 'binance' | 'coinbase';
export const VENUE_LABEL: Record<Venue, string> = {
  binance: 'Binance spot BTC/USDT',
  coinbase: 'Coinbase spot BTC-USD',
};

export type CandleSet = Record<Timeframe, Candle[]>;
export interface Market {
  venue: Venue;
  candles: CandleSet;
  retrievedAt: number;
  /** True when served from the local cache because the network failed. */
  fromCache: boolean;
  errors: string[];
}

type Kline = [number, string, string, string, string, string, ...unknown[]];
export const parseBinance = (rows: Kline[]): Candle[] =>
  rows.map((r) => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }));

/** Coinbase rows are [seconds, low, high, open, close, volume], newest first. */
export const parseCoinbase = (rows: number[][]): Candle[] =>
  dedupe(rows.map((r) => ({ t: r[0] * 1000, l: r[1], h: r[2], o: r[3], c: r[4], v: r[5] })));

const emptyCandles = () => Object.fromEntries(TIMEFRAMES.map((tf) => [tf, []])) as unknown as CandleSet;

async function binance(): Promise<CandleSet> {
  const lists = await Promise.all(
    TIMEFRAMES.map((tf) =>
      getJson<Kline[]>(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${tf}&limit=1000`).then(parseBinance),
    ),
  );
  return Object.fromEntries(TIMEFRAMES.map((tf, i) => [tf, dedupe(lists[i])])) as CandleSet;
}

async function coinbasePages(granularity: number, pages: number): Promise<Candle[]> {
  const span = granularity * 300 * 1000;
  const now = Date.now();
  const all: Candle[] = [];
  // Sequential on purpose: Coinbase rate-limits bursts.
  for (let p = 0; p < pages; p++) {
    const end = new Date(now - p * span).toISOString();
    const start = new Date(now - (p + 1) * span).toISOString();
    const rows = await getJson<number[][]>(
      `https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${granularity}&start=${start}&end=${end}`,
    );
    all.push(...parseCoinbase(rows));
    await new Promise((r) => setTimeout(r, 200));
  }
  return dedupe(all);
}

async function coinbase(): Promise<CandleSet> {
  const quarters = await coinbasePages(900, 4);
  const hours = await coinbasePages(3600, 4);
  const days = await coinbasePages(86_400, 11);
  return { '15m': quarters, '1h': hours, '4h': aggregate(hours, '4h'), '1d': days, '1w': aggregate(days, '1w'), '1M': aggregate(days, '1M') };
}

/**
 * All timeframes always come from one venue; venues are never spliced.
 * Falls back to the last good download, clearly marked.
 */
export async function loadMarket(): Promise<Market> {
  const errors: string[] = [];
  for (const [venue, fetcher] of [
    ['binance', binance],
    ['coinbase', coinbase],
  ] as const) {
    try {
      const market: Market = { venue, candles: await fetcher(), retrievedAt: Date.now(), fromCache: false, errors };
      save('market', market);
      return market;
    } catch (e) {
      errors.push(`${VENUE_LABEL[venue]}: ${(e as Error).message}`);
    }
  }
  const cached = load<Market | null>('market', null);
  // A copy saved by an older version of the app may lack a timeframe.
  if (cached) return { ...cached, candles: { ...emptyCandles(), ...cached.candles }, fromCache: true, errors };
  throw new Error(errors.join('; '));
}

/** Insert or replace the newest candle from the live stream. */
export function upsert(list: Candle[], c: Candle): Candle[] {
  const last = list[list.length - 1];
  if (!last || c.t > last.t) return [...list, c];
  if (c.t === last.t) return [...list.slice(0, -1), c];
  return list;
}

/** Has the newest candle's period ended long enough ago that data must be stale? */
export const isStale = (list: Candle[], tf: Timeframe, now: number) => {
  const last = list[list.length - 1];
  return !last || now > closeTime(last.t, tf) + 10 * 60_000;
};

export function streamBinance(onCandle: (tf: Timeframe, c: Candle) => void, onState: (up: boolean) => void): () => void {
  let ws: WebSocket | null = null;
  let stopped = false;
  let delay = 1000;
  let timer = 0;
  const connect = () => {
    const streams = TIMEFRAMES.map((tf) => `btcusdt@kline_${tf}`).join('/');
    ws = new WebSocket(`wss://data-stream.binance.vision/stream?streams=${streams}`);
    ws.onopen = () => {
      delay = 1000;
      onState(true);
    };
    ws.onmessage = (event) => {
      try {
        const k = JSON.parse(event.data as string).data?.k;
        if (k) onCandle(k.i as Timeframe, { t: k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: +k.v });
      } catch {
        /* ignore malformed frames */
      }
    };
    ws.onclose = () => {
      onState(false);
      if (!stopped) {
        timer = window.setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30_000);
      }
    };
  };
  connect();
  return () => {
    stopped = true;
    clearTimeout(timer);
    ws?.close();
  };
}
