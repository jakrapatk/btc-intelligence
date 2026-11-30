import type { Analyses } from '../analytics/analyse';
import { changeOver, isFresh, type Context, type Point, type Sourced } from '../analytics/context';
import { LAST_HALVING, PAST_DRAWDOWNS } from '../analytics/cycle';
import { CATEGORY_LABEL, type Category } from '../analytics/evidence';
import { liquidityProxy, returnCorrelation } from '../analytics/macro';
import type { Market } from '../data/candles';
import { num, pct, tone, useTime } from './format';
import UsMarket from './UsMarket';
import WhatsMoving from './WhatsMoving';
import type { View } from './view';

const UNAVAILABLE: Partial<Record<Category, string>> = {
  onchain: 'SOPR and NUPL: unavailable (no verified free source).',
  macro: 'Global M2 and VIX: unavailable (coverage or licensing). US equities are shown at the top but not scored.',
  derivatives: 'Liquidation heatmaps and options skew: unavailable.',
  institutional: 'ETF flows: unavailable (no permitted free source). This category adds nothing to the score.',
};

function Health({ s, now }: { s: Sourced<unknown>; now: number }) {
  const time = useTime();
  const state = isFresh(s, now) ? 'fresh' : s.data ? 'STALE (excluded)' : 'unavailable';
  return (
    <p className="small muted">
      {s.source} · {s.unit} · as of {time(s.asOf)} · retrieved {time(s.retrievedAt)} ·{' '}
      <span className={state === 'fresh' ? 'good' : 'bad'}>{state}</span>
    </p>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="row small">
    <span className="muted">{label}</span>
    <span>{value}</span>
  </div>
);

const latest = (p: Point[] | null) => (p?.length ? p[p.length - 1].v : null);

export default function Intelligence({ analyses, view, context: c, market, now }: { analyses: Analyses; view: View; context: Context; market: Market; now: number }) {
  const time = useTime();
  const { signals, comp, cycle } = view;
  const btc: Point[] = (analyses['1d']?.candles ?? []).map((x) => ({ t: x.t, v: x.c }));
  const macro = c.macro.data;
  const liquidity = macro ? liquidityProxy(macro) : [];
  const mvrv = latest(c.mvrv.data);
  const price = market.candles['1h'][market.candles['1h'].length - 1].c;

  const card = (category: Category, extra?: React.ReactNode) => {
    const mine = signals.filter((s) => s.category === category);
    const score = comp.categories.find((x) => x.category === category)!;
    return (
      <section className="card" key={category}>
        <h2>
          {CATEGORY_LABEL[category]} <span className="muted small">weight {score.weight}</span>{' '}
          <span className={tone(score.score)}>{score.score === null ? 'n/a' : Math.round(score.score * 100)}</span>
        </h2>
        {mine.map((s) => (
          <div className="row small" key={s.label}>
            <span className={tone(s.value)}>{s.label}</span>
            <span className="muted">{s.detail}</span>
          </div>
        ))}
        {!mine.length && <p className="small muted">No fresh inputs.</p>}
        {extra}
        {UNAVAILABLE[category] && <p className="small muted">{UNAVAILABLE[category]}</p>}
      </section>
    );
  };

  const nextHalving = LAST_HALVING + 1458 * 86_400_000;
  return (
    <>
    <WhatsMoving analyses={analyses} context={c} now={now} />
    <UsMarket now={now} />
    <div className="grid">
      {card('technical', <p className="small muted">Source: {market.venue} closed candles. See Chart for detail.</p>)}
      {card(
        'macro',
        <>
          <Stat label="Liquidity proxy (Fed − TGA − RRP, US only)" value={liquidity.length ? `$${num(latest(liquidity))}bn` : 'n/a'} />
          {macro &&
            (
              [
                ['DGS10', '10y yield %'],
                ['DFII10', '10y real yield %'],
                ['M2SL', 'US M2 $bn'],
                ['CPIAUCSL', 'CPI index'],
                ['DTWEXBGS', 'Broad dollar index'],
              ] as const
            ).map(([id, label]) =>
              macro[id]?.length ? (
                <Stat key={id} label={`${label} (${time(macro[id][macro[id].length - 1].t, true)})`} value={num(latest(macro[id]), 2)} />
              ) : null,
            )}
          {macro &&
            [
              ['DTWEXBGS', 'dollar'],
              ['DGS10', '10y yield'],
              ['DFII10', 'real yield'],
            ].map(([id, label]) => {
              const r = macro[id] ? returnCorrelation(btc, macro[id]) : { r: null, samples: 0 };
              return <Stat key={id} label={`Correlation with ${label} (${r.samples} days)`} value={num(r.r, 2)} />;
            })}
          <p className="small muted">Correlation is not causation. FRED data is revised after publication.</p>
          <Stat label="Stablecoin supply" value={c.stablecoins.data ? `$${num(latest(c.stablecoins.data)! / 1e9)}bn (${pct(changeOver(c.stablecoins.data, 30))} 30d)` : 'n/a'} />
          <Health s={c.macro} now={now} />
          <Health s={c.stablecoins} now={now} />
        </>,
      )}
      {card(
        'derivatives',
        <>
          <Stat label="Latest funding (8h)" value={c.funding.data ? pct(latest(c.funding.data), 4) : 'n/a'} />
          <Stat label="Open interest" value={c.openInterest.data ? `${num(latest(c.openInterest.data))} BTC` : 'n/a'} />
          <Stat label="Perpetual premium over index" value={c.basis.data ? pct(c.basis.data.mark / c.basis.data.index - 1, 3) : 'n/a'} />
          <p className="small muted">Leverage readings are hypotheses, not proof of what is driving price.</p>
          <Health s={c.funding} now={now} />
          <Health s={c.openInterest} now={now} />
        </>,
      )}
      {card(
        'onchain',
        <>
          <Stat label="MVRV" value={num(mvrv, 2)} />
          <Stat label="Realized price (proxy = price ÷ MVRV)" value={mvrv ? `$${num(price / mvrv)}` : 'n/a'} />
          <Stat label="Active addresses" value={num(latest(c.activeAddresses.data))} />
          <Stat label="Hash rate" value={c.hashrate.data ? `${num(latest(c.hashrate.data)! / 1e18)} EH/s` : 'n/a'} />
          <Health s={c.mvrv} now={now} />
          <Health s={c.hashrate} now={now} />
        </>,
      )}
      {card('institutional')}
      {card(
        'sentiment',
        <>
          <Stat label="Fear & Greed 30 days ago" value={num(c.fearGreed.data?.history.at(-31)?.v)} />
          <Stat label="BTC dominance" value={c.dominance.data ? `${num(c.dominance.data.btcDominance, 1)}%` : 'n/a'} />
          <Stat label="Total crypto market cap" value={c.dominance.data ? `$${num(c.dominance.data.totalMarketCapUsd / 1e9)}bn` : 'n/a'} />
          <Health s={c.fearGreed} now={now} />
          <Health s={c.dominance} now={now} />
        </>,
      )}
      {card(
        'cycle',
        <>
          <Stat label={`Record high since ${time(cycle.athSince, true)}`} value={`$${num(cycle.ath)}`} />
          <Stat label="Drawdown" value={pct(cycle.drawdown)} />
          <Stat label="200-week SMA" value={cycle.wma200 ? `$${num(cycle.wma200)}` : 'N/A (not enough history)'} />
          <Stat label="Days since April 2024 halving" value={num((now - LAST_HALVING) / 86_400_000)} />
          <Stat label="Next halving (rough estimate)" value={time(nextHalving, true).slice(0, 7)} />
          {PAST_DRAWDOWNS.map((d) => (
            <Stat key={d.peak} label={`After ${d.peak} peak`} value={`about ${pct(d.depth, 0)}, ${d.recovery}`} />
          ))}
          <p className="small muted">Past figures are approximate. Cycles need not repeat.</p>
        </>,
      )}
    </div>
    </>
  );
}
