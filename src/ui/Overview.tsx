import type { Analyses } from '../analytics/analyse';
import { usd } from '../analytics/decision';
import { lastValue } from '../analytics/indicators';
import type { Zone } from '../analytics/levels';
import { divergenceSummary } from '../analytics/divergenceSummary';
import Divergences from './Divergences';
import { analystTake } from '../analytics/analystTake';
import AnalystTakeCard from './AnalystTakeCard';
import FearGreed from './FearGreed';
import { num, pct, tone } from './format';
import type { View } from './view';

const Zones = ({ title, zones, price }: { title: string; zones: Zone[]; price: number }) => (
  <>
    <h3>{title}</h3>
    {zones.length ? (
      zones.map((z) => (
        <div className="row" key={z.mid}>
          <span>
            {usd(z.low)}–{usd(z.high)} <span className="muted small">{pct(z.mid / price - 1)}</span>
          </span>
          <span className="muted small" title={z.sources.join(', ')}>
            strength {z.score} · {z.touches} touches
          </span>
        </div>
      ))
    ) : (
      <p className="muted small">None found in loaded history.</p>
    )}
  </>
);

export default function Overview({ analyses, view, price }: { analyses: Analyses; view: View; price: number }) {
  const { stance, comp, cycle, rev, zones, signals, lenses, brief, scenarios } = view;
  const d = analyses['1d'];
  const bull = signals.filter((s) => s.value > 0);
  const bear = signals.filter((s) => s.value < 0);
  return (
    <>
      <AnalystTakeCard take={analystTake(analyses, view, price)} />
      <div className="grid">
        <section className="card">
          <h2>Conditional stance</h2>
          <div className="big">{stance.name}</div>
          <p>{stance.action}</p>
          <ul className="small muted">
            {stance.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
        <FearGreed reading={view.fearGreed} />
        <Divergences rows={divergenceSummary(analyses)} />
        <section className="card">
          <h2>Market state</h2>
          {lenses.map((l) => (
            <div className="row" key={l.label}>
              <span className="muted">{l.label}</span>
              <span className={l.tone}>{l.value}</span>
            </div>
          ))}
          <div className="row">
            <span className="muted">Drawdown from high</span>
            <span>{pct(cycle.drawdown)}</span>
          </div>
          <div className="row">
            <span className="muted">Daily volume vs 20-day average</span>
            <span>{num(d ? lastValue(d.ind.relVol) : null, 2)}×</span>
          </div>
          <div className="row">
            <span className="muted">Volatility regime</span>
            <span>{d?.volatility ?? 'n/a'}</span>
          </div>
        </section>
        <section className="card">
          <h2>Evidence score</h2>
          <div className={`big ${tone(comp.score)}`}>{comp.score === null ? 'Not enough data' : `${comp.score > 0 ? '+' : ''}${comp.score}`}</div>
          <p className="small muted">Scale −100 (bearish) to +100 (bullish). A weighting of evidence with untested weights, not a probability.</p>
          <div className="row">
            <span className="muted">Technical only</span>
            <span className={tone(comp.technicalScore)}>{comp.technicalScore ?? 'n/a'}</span>
          </div>
          <div className="row">
            <span className="muted">Data coverage</span>
            <span>{Math.round(comp.coverage * 100)}%</span>
          </div>
          <div className="meter">
            <i style={{ width: `${comp.coverage * 100}%` }} />
          </div>
        </section>
      </div>

      <div className="grid">
        <section className="card">
          <h2>Reversal monitor</h2>
          {rev ? (
            <>
              <p className="small muted">
                {rev.stage} of 5 stages met in order. Stages are guides, not guarantees.
                {rev.invalidation ? ` Invalidation: daily close below ${usd(rev.invalidation)}.` : ''}
              </p>
              {rev.stages.map((s, i) => (
                <details key={s.title} open={i === rev.stage}>
                  <summary>
                    <span className={s.met ? 'good' : 'muted'}>{s.met ? '✓' : '○'}</span> {i + 1}. {s.title}
                  </summary>
                  <ul className="small">
                    {s.checks.map((c) => (
                      <li key={c.label} className={c.met ? 'good' : 'muted'}>
                        {c.met ? 'Met' : 'Missing'}: {c.label}
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
              {rev.conflicts.map((c) => (
                <p className="small" key={c}>⚠ {c}</p>
              ))}
            </>
          ) : (
            <p className="muted">Not enough daily history.</p>
          )}
        </section>
        <section className="card">
          <h2>Key zones</h2>
          <Zones title="Resistance (above)" zones={zones.resistances} price={price} />
          <Zones title="Support (below)" zones={zones.supports} price={price} />
        </section>
        <section className="card">
          <h2>Evidence</h2>
          <h3 className="good">Bullish ({bull.length})</h3>
          <ul className="small">{bull.map((s) => <li key={s.label}>{s.label} <span className="muted">{s.detail}</span></li>)}</ul>
          <h3 className="bad">Bearish ({bear.length})</h3>
          <ul className="small">{bear.map((s) => <li key={s.label}>{s.label} <span className="muted">{s.detail}</span></li>)}</ul>
        </section>
      </div>

      <section className="card wide">
        <h2>Briefing</h2>
        {brief
          .filter((b) => !['Bullish evidence', 'Bearish evidence', 'Key zones'].includes(b.title))
          .map((b) => (
            <div key={b.title}>
              <h3>{b.title}</h3>
              <ul className="small">{b.items.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          ))}
      </section>

      <section className="card wide">
        <h2>Scenarios (no odds, no price forecasts)</h2>
        <div className="grid">
          {scenarios.map((s) => (
            <div key={s.name}>
              <h3>{s.name}</h3>
              <ul className="small">
                <li>Trigger: {s.trigger}</li>
                <li>Watch: {s.watch}</li>
                <li>Invalidated by: {s.invalidation}</li>
                <li>Action: {s.action}</li>
              </ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
