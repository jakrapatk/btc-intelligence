import { useState } from 'react';
import type { Analyses } from '../analytics/analyse';
import { closeTime } from '../analytics/candles';
import { isFresh, type Context } from '../analytics/context';
import { marketMovers, type Effect, type Window } from '../analytics/movers';
import { useTime } from './format';

const TONE: Partial<Record<Effect, string>> = { headwind: 'bad', tailwind: 'good' };

export default function WhatsMoving({ analyses, context: c, now }: { analyses: Analyses; context: Context; now: number }) {
  const time = useTime();
  const [days, setDays] = useState<Window>(7);
  const btc = (analyses['1d']?.candles ?? []).map((x) => ({ t: closeTime(x.t, '1d') - 1, v: x.c }));
  const m = marketMovers(
    {
      btc,
      eth: isFresh(c.ethDaily, now) ? c.ethDaily.data : null,
      macro: isFresh(c.macro, now) ? c.macro.data : null,
      stablecoins: isFresh(c.stablecoins, now) ? c.stablecoins.data : null,
    },
    days,
    now,
  );
  return (
    <section className="card wide">
      <h2>What's moving bitcoin and other assets</h2>
      <div className="chips">
        {([7, 30] as const).map((d) => (
          <button key={d} className={d === days ? 'on' : ''} aria-pressed={d === days} onClick={() => setDays(d)}>
            {d} days
          </button>
        ))}
      </div>
      <p>
        <strong>{m.headline}</strong>
      </p>
      {m.reading.map((line) => (
        <p className="small" key={line}>
          {line}
        </p>
      ))}
      {m.rows.map((r) => (
        <div className="row small" key={r.label}>
          <span>
            {r.label} <span className="muted">to {time(r.asOf, true)}</span>
          </span>
          <span style={{ textAlign: 'right' }}>
            {r.change} <span className={TONE[r.effect] ?? 'muted'}>{r.effect}</span>
          </span>
        </div>
      ))}
      <p className="small muted">
        Headwind and tailwind are fixed rules of thumb for bitcoin, not proof of cause. This card does not read news, ETF flows, gold or stock
        indices. Government figures can be days late. Sources: Binance, FRED, DefiLlama.
      </p>
    </section>
  );
}
