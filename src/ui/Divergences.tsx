import type { DivergenceRow } from '../analytics/divergenceSummary';
import { TF_LABEL } from '../analytics/types';

const MEANING = {
  'regular-bullish': 'Price made a lower low, momentum did not: selling may be weakening',
  'regular-bearish': 'Price made a higher high, momentum did not: buying may be weakening',
  'hidden-bullish': 'Price held a higher low while momentum dipped: hint an uptrend may continue',
  'hidden-bearish': 'Price made a lower high while momentum rose: hint a downtrend may continue',
};

export default function Divergences({ rows, scope = 'all timeframes' }: { rows: DivergenceRow[]; scope?: string }) {
  return (
    <section className="card">
      <h2>Divergences ({scope})</h2>
      {rows.length ? (
        rows.map((r) => (
          <div className="row small" key={`${r.tf}${r.kind}${r.bias}`} style={{ display: 'block' }}>
            <strong>{TF_LABEL[r.tf]}</strong>{' '}
            <span className={r.bias === 'bullish' ? 'good' : 'bad'}>
              {r.kind} {r.bias}
            </span>{' '}
            · {r.indicators.join(' + ')} · {r.age === 0 ? 'just detected' : `detected ${r.age} candle${r.age === 1 ? '' : 's'} ago`}
            <div className="muted">{MEANING[`${r.kind}-${r.bias}`]}</div>
          </div>
        ))
      ) : (
        <p className="muted">None detected in the last 15 closed candles of these timeframes.</p>
      )}
      <p className="small muted">An early hint, not a buy or sell signal. See the lines on the Chart screen.</p>
    </section>
  );
}
