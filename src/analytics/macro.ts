import { DAY_MS, type Point } from './context';

/** Fed assets − Treasury account − reverse repo, in USD billions. US only, not global liquidity. */
export function liquidityProxy(series: Record<string, Point[]>): Point[] {
  const { WALCL, WTREGEN, RRPONTSYD } = series;
  if (!WALCL?.length || !WTREGEN?.length || !RRPONTSYD?.length) return [];
  const latestAtOrBefore = (list: Point[], t: number) => {
    for (let i = list.length - 1; i >= 0; i--) if (list[i].t <= t) return t - list[i].t <= 10 * DAY_MS ? list[i].v : null;
    return null;
  };
  const out: Point[] = [];
  for (const a of WALCL) {
    const tga = latestAtOrBefore(WTREGEN, a.t);
    const rrp = latestAtOrBefore(RRPONTSYD, a.t);
    // WALCL and WTREGEN are published in millions, RRPONTSYD in billions.
    if (tga !== null && rrp !== null) out.push({ t: a.t, v: a.v / 1000 - tga / 1000 - rrp });
  }
  return out;
}

export function pearson(x: number[], y: number[]): number | null {
  const n = Math.min(x.length, y.length);
  if (n < 20) return null;
  const mx = x.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const my = y.slice(0, n).reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

/**
 * Correlate same-period changes: BTC return vs factor change, on dates both published.
 * Uses the latest `window` pairs.
 */
export function returnCorrelation(btc: Point[], factor: Point[], window = 90) {
  const day = (t: number) => Math.floor(t / DAY_MS);
  const prices = new Map(btc.map((p) => [day(p.t), p.v]));
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 1; i < factor.length; i++) {
    const a = prices.get(day(factor[i - 1].t));
    const b = prices.get(day(factor[i].t));
    if (a && b && factor[i - 1].v) {
      x.push(b / a - 1);
      y.push(factor[i].v - factor[i - 1].v);
    }
  }
  const xs = x.slice(-window);
  return { r: pearson(xs, y.slice(-window)), samples: xs.length };
}
