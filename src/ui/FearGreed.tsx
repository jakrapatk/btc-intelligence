import type { FearGreedReading } from '../analytics/buildView';
import { useTime } from './format';

export default function FearGreed({ reading }: { reading: FearGreedReading | null }) {
  const time = useTime();
  return (
    <section className="card">
      <h2>Fear &amp; Greed index</h2>
      {reading ? (
        <>
          <div className="big">
            {reading.value} <span className="muted">{reading.label}</span>
          </div>
          <div className="gauge" role="img" aria-label={`${reading.value} out of 100, ${reading.label}`}>
            <i style={{ left: `${reading.value}%` }} />
          </div>
          <div className="row small muted" style={{ border: 0 }}>
            <span>0 · Extreme fear</span>
            <span>Extreme greed · 100</span>
          </div>
          {reading.past.map((p) => (
            <div className="row small" key={p.label}>
              <span className="muted">{p.label}</span>
              <span>{p.value ?? 'n/a'}</span>
            </div>
          ))}
          <p className="small muted">
            Source: Alternative.me, daily, as of {time(reading.asOf, true)}. It measures market mood. Extreme fear is not by itself a buy signal.
          </p>
        </>
      ) : (
        <p className="muted">Unavailable or out of date right now.</p>
      )}
    </section>
  );
}
