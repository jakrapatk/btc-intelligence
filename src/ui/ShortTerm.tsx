import type { Analyses } from '../analytics/analyse';
import { usd } from '../analytics/decision';
import { divergenceSummary } from '../analytics/divergenceSummary';
import { lastValue } from '../analytics/indicators';
import { isActive } from '../analytics/patterns';
import { rankPatterns, TIER_LABEL } from '../analytics/priority';
import { shortTake } from '../analytics/shortTake';
import { SHORT_TERM, TF_LABEL } from '../analytics/types';
import AnalystTakeCard from './AnalystTakeCard';
import Divergences from './Divergences';
import { num, useTime } from './format';

export default function ShortTerm({ analyses, price, onChart }: { analyses: Analyses; price: number; onChart: () => void }) {
  const time = useTime();
  const ranked = rankPatterns(analyses, price, ['1h', '15m']);
  return (
    <>
      <p className="small muted">
        For the next few hours only. Short timeframes give many false signals and should not drive long-term decisions. This view updates while the
        app is open; phone reports carry only a brief snapshot of it.
      </p>
      <AnalystTakeCard take={shortTake(analyses, price)} title="Short-term take" next="15M" />
      <div className="grid">
        {SHORT_TERM.map((tf) => {
          const a = analyses[tf];
          const rsi = a ? lastValue(a.ind.rsi) : null;
          const rows: [string, string][] = a
            ? [
                ['Trend (moving averages)', a.trend],
                ['Swing structure', a.structure.trend],
                ['RSI(14)', `${num(rsi)}${rsi === null ? '' : rsi >= 70 ? ' (stretched up)' : rsi <= 30 ? ' (stretched down)' : ''}`],
                ['MACD', (lastValue(a.ind.macd.hist) ?? 0) > 0 ? 'above signal' : 'below signal'],
                ['Volume vs 20-candle average', `${num(lastValue(a.ind.relVol), 2)}×`],
                ['Typical candle range (ATR)', lastValue(a.ind.atr) === null ? 'n/a' : usd(lastValue(a.ind.atr)!)],
                ['Last closed candle', time(a.candles.at(-1)?.t)],
              ]
            : [];
          return (
            <section className="card" key={tf}>
              <h2>{TF_LABEL[tf]}</h2>
              {rows.length ? (
                rows.map(([k, v]) => (
                  <div className="row small" key={k}>
                    <span className="muted">{k}</span>
                    <span>{v}</span>
                  </div>
                ))
              ) : (
                <p className="muted">No data.</p>
              )}
            </section>
          );
        })}
        <section className="card">
          <h2>Patterns (15M, 1H)</h2>
          {ranked.length ? (
            ranked.slice(0, 5).map((r) => (
              <div className="row small" key={r.pattern.id} style={{ display: 'block' }}>
                <strong>
                  {TF_LABEL[r.pattern.tf]} {r.pattern.name}
                </strong>{' '}
                <span className="muted">
                  {TIER_LABEL[r.tier]} · {r.pattern.status}
                </span>
                <div className="muted">
                  {r.pattern.breakoutIndex !== null
                    ? `Fails if it closes back ${r.side} ${usd(r.level)}`
                    : [
                        r.pattern.targetUp ? `above ${usd(r.pattern.upLevel)}` : '',
                        r.pattern.targetDown ? `below ${usd(r.pattern.downLevel)}` : '',
                      ]
                        .filter(Boolean)
                        .join(' or ')
                        .replace(/^/, 'Waiting for a close ')}
                </div>
              </div>
            ))
          ) : (
            <p className="muted">
              {SHORT_TERM.some((tf) => analyses[tf]?.patterns.some(isActive)) ? 'No level to watch.' : 'No valid pattern right now.'}
            </p>
          )}
          <p>
            <button onClick={onChart}>See them drawn on the chart</button>
          </p>
        </section>
        <Divergences rows={divergenceSummary(analyses, ['1h', '15m'])} scope="15M, 1H" />
      </div>
    </>
  );
}
