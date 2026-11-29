import { useState } from 'react';
import { isFresh, type Context } from '../analytics/context';
import { ordersFor, outcome, STRATEGIES, STRESS, type Levels, type PortfolioInput } from '../analytics/portfolio';
import { num, pct, tone } from './format';
import type { View } from './view';

interface Props {
  portfolio: PortfolioInput;
  onChange: (p: PortfolioInput) => void;
  context: Context;
  view: View;
  price: number;
  fxOverride: number;
  now: number;
}

export default function Planner({ portfolio: p, onChange, context, view, price, fxOverride, now }: Props) {
  const [move, setMove] = useState(0.25);
  const usdPrice = isFresh(context.usdSpot, now) ? context.usdSpot.data! : null;
  const fx = fxOverride || (isFresh(context.usdThb, now) ? context.usdThb.data! : null);
  const rate = p.currency === 'USD' ? 1 : fx;

  const field = (key: keyof PortfolioInput, label: string, scale = 1) => (
    <label>
      {label}
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={(p[key] as number) ? +((p[key] as number) * scale).toFixed(8) : ''}
        placeholder="0"
        onChange={(e) => onChange({ ...p, [key]: Math.max(0, Number(e.target.value) || 0) / scale })}
      />
    </label>
  );

  const inputs = (
    <section className="card wide">
      <h2>Your portfolio (stays on this device)</h2>
      <div className="fields">
        <label>
          Currency
          <select value={p.currency} onChange={(e) => onChange({ ...p, currency: e.target.value as 'USD' | 'THB' })}>
            <option>THB</option>
            <option>USD</option>
          </select>
        </label>
        {field('btc', 'BTC you hold')}
        {field('avgCost', `Average cost per BTC (${p.currency})`)}
        {field('cash', `Cash to deploy (${p.currency})`)}
        {field('horizonMonths', 'Time horizon (months)')}
        {field('maxDrawdown', 'Largest loss you accept (%)', 100)}
        {field('tranches', 'Number of DCA buys')}
        {field('feePct', 'Fee per buy (%)')}
      </div>
      <p className="small muted">Changing currency does not convert the amounts you typed.</p>
    </section>
  );

  if (!usdPrice || !rate) {
    return (
      <>
        {inputs}
        <div className="banner">
          {!usdPrice
            ? 'Coinbase BTC-USD price is unavailable, so values cannot be calculated. (The chart price is in USDT and is not used as USD.)'
            : 'The USD to THB rate is unavailable. Enter one under Settings, or switch to USD.'}
        </div>
      </>
    );
  }

  const spot = usdPrice * rate;
  // Chart levels are converted by their distance from the chart price.
  const convert = (level: number) => spot * (level / price);
  const { supports, resistances } = view.zones;
  const levels: Levels = {
    price: spot,
    supports: supports.map((z) => convert(z.mid)),
    breakout: resistances[0] ? convert(resistances[0].high) : null,
    confirmation: resistances.length ? convert(Math.max(...resistances.map((z) => z.high))) : null,
  };
  const money = (v: number) => num(v);
  const end = spot * (1 + move);
  const results = STRATEGIES.map((name) => {
    const orders = ordersFor(name, p, levels, end);
    return { name, orders, o: outcome(p, orders, end, spot) };
  });
  const holdingValue = p.btc * spot;
  const months = Math.max(1, p.horizonMonths);

  return (
    <>
      {inputs}
      <section className="card wide">
        <h2>Today</h2>
        <div className="row"><span className="muted">BTC price ({p.currency})</span><span>{money(spot)}</span></div>
        <div className="row"><span className="muted">Holding value</span><span>{money(holdingValue)}</span></div>
        <div className="row">
          <span className="muted">Unrealised profit / loss</span>
          <span className={tone(holdingValue - p.btc * p.avgCost)}>{p.btc && p.avgCost ? `${money(holdingValue - p.btc * p.avgCost)} (${pct(spot / p.avgCost - 1)})` : 'n/a'}</span>
        </div>
        <div className="row"><span className="muted">BTC share of holding + cash</span><span>{holdingValue + p.cash ? pct(holdingValue / (holdingValue + p.cash)).replace('+', '') : 'n/a'}</span></div>
        <div className="row"><span className="muted">Even monthly DCA over your horizon</span><span>{money(p.cash / months)} / month</span></div>
        <p className="small muted">
          USD price: Coinbase BTC-USD. {p.currency === 'THB' && `Rate ${num(rate, 2)} THB per USD (${fxOverride ? 'your override' : 'ECB daily reference; your bank or exchange rate will differ'}). `}
          Current stance: {view.stance.name}. No leverage, no orders.
        </p>
      </section>

      <section className="card wide">
        <h2>Compare strategies</h2>
        <label className="small">
          If price moves in a straight line to:{' '}
          <select value={move} onChange={(e) => setMove(Number(e.target.value))}>
            {[...STRESS, 0.5].sort((a, b) => a - b).map((s) => (
              <option key={s} value={s}>{pct(s, 0)} ({money(spot * (1 + s))})</option>
            ))}
          </select>
        </label>
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Strategy</th><th>Buys</th><th>BTC after</th><th>Avg entry</th><th>Cash left</th><th>Total value</th><th>Change vs today</th><th>P&L on cost</th></tr>
            </thead>
            <tbody>
              {results.map(({ name, orders, o }) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td>{orders.length}</td>
                  <td>{num(o.btc, 6)}</td>
                  <td>{o.averageEntry ? money(o.averageEntry) : 'n/a'}</td>
                  <td>{money(o.remainingCash)}</td>
                  <td>{money(o.value)}</td>
                  <td className={tone(o.change)}>{pct(o.change)}{o.breachesLimit ? ' ⚠ over your limit' : ''}</td>
                  <td className={tone(o.pnlOnCost)}>{money(o.pnlOnCost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {results.map(({ name }) => {
          const planned = ordersFor(name, p, levels, name === 'Fixed DCA' || name === 'Staged support buys' ? 0 : Number.MAX_SAFE_INTEGER);
          const text =
            name === 'Fixed DCA'
              ? `${p.tranches} equal buys of ${money(p.cash / p.tranches)}`
              : name === 'Staged support buys'
                ? planned.map((o) => `${money(o.cash)} at ${money(o.price)}`).join(', ') || 'no support zone found'
                : name === 'Breakout and retest'
                  ? levels.breakout ? `after a daily close above ${money(levels.breakout)}, buy on the retest` : 'no resistance found'
                  : levels.confirmation ? `all in only above ${money(levels.confirmation)} after confirmation` : 'no resistance found';
          return <p className="small" key={name}><strong>{name}:</strong> {text}</p>;
        })}
      </section>

      <section className="card wide">
        <h2>Stress test (change in total value)</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Price move</th><th>Hold only</th>{STRATEGIES.map((s) => <th key={s}>{s}</th>)}</tr>
            </thead>
            <tbody>
              {STRESS.map((s) => (
                <tr key={s}>
                  <td>{pct(s, 0)}</td>
                  {[null, ...STRATEGIES].map((name) => {
                    const target = spot * (1 + s);
                    const o = outcome(p, name ? ordersFor(name, p, levels, target) : [], target, spot);
                    return <td key={name ?? 'hold'} className={tone(o.change)}>{pct(o.change)}{o.breachesLimit ? ' ⚠' : ''}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">⚠ = loss exceeds your limit. A straight-line path is a simplification, not a forecast; real prices swing along the way.</p>
      </section>
    </>
  );
}
