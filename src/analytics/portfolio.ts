export interface PortfolioInput {
  btc: number;
  avgCost: number;
  /** Cash available to deploy, in the display currency. */
  cash: number;
  currency: 'USD' | 'THB';
  horizonMonths: number;
  /** Largest portfolio loss you accept, e.g. 0.3 for 30%. */
  maxDrawdown: number;
  tranches: number;
  feePct: number;
}

export const DEFAULT_PORTFOLIO: PortfolioInput = {
  btc: 0,
  avgCost: 0,
  cash: 0,
  currency: 'THB',
  horizonMonths: 24,
  maxDrawdown: 0.3,
  tranches: 5,
  feePct: 0.25,
};

export interface Order {
  /** Price at which the buy executes. */
  price: number;
  cash: number;
}

export type StrategyName = 'Fixed DCA' | 'Staged support buys' | 'Breakout and retest' | 'Wait for confirmation';

export interface Levels {
  price: number;
  supports: number[];
  breakout: number | null;
  confirmation: number | null;
}

/**
 * Orders each strategy would fill if price moved in a straight line from today to `end`.
 * That path is a simplifying assumption, not a forecast.
 */
export function ordersFor(name: StrategyName, p: PortfolioInput, lv: Levels, end: number): Order[] {
  const n = Math.max(1, Math.floor(p.tranches));
  const each = p.cash / n;
  if (p.cash <= 0 || lv.price <= 0) return [];
  if (name === 'Fixed DCA') {
    return Array.from({ length: n }, (_, i) => ({ price: lv.price + (end - lv.price) * ((i + 1) / n), cash: each }));
  }
  if (name === 'Staged support buys') {
    if (!lv.supports.length) return [];
    const per = p.cash / lv.supports.length;
    return lv.supports.filter((s) => end <= s).map((s) => ({ price: s, cash: per }));
  }
  if (name === 'Breakout and retest') {
    if (!lv.breakout || end < lv.breakout) return [];
    // Half on the retest of the level, half spread on the way to the end price.
    return [
      { price: lv.breakout, cash: p.cash / 2 },
      { price: (lv.breakout + end) / 2, cash: p.cash / 2 },
    ];
  }
  if (!lv.confirmation || end < lv.confirmation) return [];
  return [{ price: lv.confirmation, cash: p.cash }];
}

export function outcome(p: PortfolioInput, orders: Order[], end: number, price: number) {
  const fee = p.feePct / 100;
  const bought = orders.reduce((s, o) => s + (o.cash * (1 - fee)) / o.price, 0);
  const spent = orders.reduce((s, o) => s + o.cash, 0);
  const btc = p.btc + bought;
  const cost = p.btc * p.avgCost + spent;
  const remainingCash = p.cash - spent;
  const value = btc * end + remainingCash;
  const startValue = p.btc * price + p.cash;
  const change = startValue ? value / startValue - 1 : 0;
  return {
    bought,
    spent,
    btc,
    remainingCash,
    averageEntry: btc ? cost / btc : 0,
    value,
    change,
    pnlOnCost: btc * end - cost,
    breachesLimit: change < -p.maxDrawdown,
  };
}

export const STRESS = [-0.5, -0.4, -0.3, -0.2, -0.1, 0.1, 0.25];
export const STRATEGIES: StrategyName[] = ['Fixed DCA', 'Staged support buys', 'Breakout and retest', 'Wait for confirmation'];
