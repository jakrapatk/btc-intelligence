import { DAY_MS, type Context, type Point, type Sourced } from '../analytics/context';
import { getJson } from './http';
import { load, save } from './storage';

interface Feed<T> {
  source: string;
  unit: string;
  maxAgeMs: number;
  /** Don't refetch more often than this. */
  ttlMs: number;
  fetch: () => Promise<{ data: T; asOf: number }>;
}

const HOUR = 3_600_000;
const last = (p: Point[]) => {
  if (!p.length) throw new Error('empty response');
  return p[p.length - 1].t;
};
const series = (data: Point[]) => ({ data, asOf: last(data) });

async function coinMetrics(metric: string) {
  const res = await getJson<{ data: Record<string, string>[] }>(
    `https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=${metric}&frequency=1d&page_size=400&paging_from=end`,
  );
  return series(res.data.filter((r) => r[metric]).map((r) => ({ t: Date.parse(r.time), v: +r[metric] })));
}

type Feeds = { [K in keyof Context]: Feed<NonNullable<Context[K]['data']>> };

export const FEEDS: Feeds = {
  fearGreed: {
    source: 'Alternative.me', unit: 'index 0-100', maxAgeMs: 2 * DAY_MS, ttlMs: HOUR,
    fetch: async () => {
      const res = await getJson<{ data: { value: string; value_classification: string; timestamp: string }[] }>('https://api.alternative.me/fng/?limit=90');
      const history = res.data.map((r) => ({ t: +r.timestamp * 1000, v: +r.value })).reverse();
      return { data: { value: +res.data[0].value, label: res.data[0].value_classification, history }, asOf: last(history) };
    },
  },
  funding: {
    source: 'Binance USDⓈ-M futures', unit: 'rate per 8h', maxAgeMs: DAY_MS, ttlMs: HOUR,
    fetch: async () => {
      const rows = await getJson<{ fundingTime: number; fundingRate: string }[]>('https://fapi.binance.com/fapi/v1/fundingRate?symbol=BTCUSDT&limit=200');
      return series(rows.map((r) => ({ t: r.fundingTime, v: +r.fundingRate })));
    },
  },
  openInterest: {
    source: 'Binance USDⓈ-M futures', unit: 'BTC', maxAgeMs: 2 * DAY_MS, ttlMs: HOUR,
    fetch: async () => {
      const rows = await getJson<{ timestamp: number; sumOpenInterest: string }[]>('https://fapi.binance.com/futures/data/openInterestHist?symbol=BTCUSDT&period=1d&limit=30');
      return series(rows.map((r) => ({ t: r.timestamp, v: +r.sumOpenInterest })));
    },
  },
  basis: {
    source: 'Binance perpetual mark vs index', unit: 'USDT', maxAgeMs: HOUR, ttlMs: 60_000,
    fetch: async () => {
      const r = await getJson<{ markPrice: string; indexPrice: string; time: number }>('https://fapi.binance.com/fapi/v1/premiumIndex?symbol=BTCUSDT');
      return { data: { mark: +r.markPrice, index: +r.indexPrice }, asOf: r.time };
    },
  },
  mvrv: { source: 'Coin Metrics Community', unit: 'ratio', maxAgeMs: 4 * DAY_MS, ttlMs: 6 * HOUR, fetch: () => coinMetrics('CapMVRVCur') },
  activeAddresses: { source: 'Coin Metrics Community', unit: 'addresses/day', maxAgeMs: 4 * DAY_MS, ttlMs: 6 * HOUR, fetch: () => coinMetrics('AdrActCnt') },
  hashrate: {
    source: 'mempool.space', unit: 'H/s', maxAgeMs: 4 * DAY_MS, ttlMs: 6 * HOUR,
    fetch: async () => {
      const r = await getJson<{ hashrates: { timestamp: number; avgHashrate: number }[] }>('https://mempool.space/api/v1/mining/hashrate/1y');
      return series(r.hashrates.map((x) => ({ t: x.timestamp * 1000, v: x.avgHashrate })));
    },
  },
  stablecoins: {
    source: 'DefiLlama', unit: 'USD', maxAgeMs: 3 * DAY_MS, ttlMs: 6 * HOUR,
    fetch: async () => {
      const rows = await getJson<{ date: string; totalCirculatingUSD: Record<string, number> }[]>('https://stablecoins.llama.fi/stablecoincharts/all');
      return series(rows.slice(-400).map((r) => ({ t: +r.date * 1000, v: Object.values(r.totalCirculatingUSD).reduce((a, b) => a + b, 0) })));
    },
  },
  dominance: {
    source: 'CoinGecko', unit: '% / USD', maxAgeMs: DAY_MS, ttlMs: HOUR,
    fetch: async () => {
      const r = await getJson<{ data: { market_cap_percentage: { btc: number }; total_market_cap: { usd: number }; updated_at: number } }>('https://api.coingecko.com/api/v3/global');
      return { data: { btcDominance: r.data.market_cap_percentage.btc, totalMarketCapUsd: r.data.total_market_cap.usd }, asOf: r.data.updated_at * 1000 };
    },
  },
  macro: {
    // Written by scripts/fetch-macro.mjs: FRED sends no CORS header, so browsers can't call it.
    source: 'FRED (snapshot)', unit: 'mixed', maxAgeMs: 10 * DAY_MS, ttlMs: HOUR,
    fetch: async () => {
      const r = await getJson<{ fetchedAt: number; series: Record<string, [string, number][]> }>('./data/macro.json', { retries: 0 });
      const data = Object.fromEntries(Object.entries(r.series).map(([k, v]) => [k, v.map(([d, x]) => ({ t: Date.parse(d), v: x }))]));
      return { data, asOf: r.fetchedAt };
    },
  },
  usdSpot: {
    source: 'Coinbase BTC-USD', unit: 'USD', maxAgeMs: HOUR, ttlMs: 30_000,
    fetch: async () => {
      const r = await getJson<{ price: string; time: string }>('https://api.exchange.coinbase.com/products/BTC-USD/ticker');
      return { data: +r.price, asOf: Date.parse(r.time) };
    },
  },
  ethDaily: {
    source: 'Binance spot ETH/USDT', unit: 'USDT', maxAgeMs: 2 * DAY_MS, ttlMs: HOUR,
    fetch: async () => {
      const rows = await getJson<[number, string, string, string, string, string, number][]>('https://data-api.binance.vision/api/v3/klines?symbol=ETHUSDT&interval=1d&limit=60');
      // Closed days only, stamped at their close.
      return series(rows.filter((r) => r[6] < Date.now()).map((r) => ({ t: r[6], v: +r[4] })));
    },
  },
  usdThb: {
    source: 'Frankfurter (ECB reference)', unit: 'THB per USD', maxAgeMs: 6 * DAY_MS, ttlMs: 6 * HOUR,
    fetch: async () => {
      const r = await getJson<{ date: string; rates: { THB: number } }>('https://api.frankfurter.dev/v1/latest?base=USD&symbols=THB');
      return { data: r.rates.THB, asOf: Date.parse(r.date) };
    },
  },
};

const blank = <T>(f: Feed<T>): Sourced<T> => ({ data: null, source: f.source, unit: f.unit, asOf: null, retrievedAt: null, maxAgeMs: f.maxAgeMs });

export function emptyContext(): Context {
  return Object.fromEntries(Object.entries(FEEDS).map(([k, f]) => [k, blank(f as Feed<unknown>)])) as unknown as Context;
}

async function one<T>(key: string, feed: Feed<T>): Promise<Sourced<T>> {
  const cached = load<Sourced<T> | null>(`feed:${key}`, null);
  if (cached?.retrievedAt && Date.now() - cached.retrievedAt < feed.ttlMs) return cached;
  try {
    const { data, asOf } = await feed.fetch();
    const result: Sourced<T> = { ...blank(feed), data, asOf, retrievedAt: Date.now() };
    save(`feed:${key}`, result);
    return result;
  } catch (e) {
    // Keep the old value with its old timestamp, so freshness rules still apply to it.
    return { ...(cached ?? blank(feed)), error: (e as Error).message };
  }
}

/** Each feed is independent: one failure never blocks the others. */
export function loadContext(onUpdate: <K extends keyof Context>(key: K, value: Context[K]) => void): Promise<unknown> {
  return Promise.all(
    (Object.keys(FEEDS) as (keyof Context)[]).map(async (key) => {
      const value = await one(key, FEEDS[key] as Feed<unknown>);
      onUpdate(key, value as never);
    }),
  );
}
