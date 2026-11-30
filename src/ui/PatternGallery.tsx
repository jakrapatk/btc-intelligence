import { useEffect, useRef } from 'react';
import type { Analyses } from '../analytics/analyse';
import { usd } from '../analytics/decision';
import type { Pattern } from '../analytics/patterns';
import { rankPatterns, TIER_LABEL, type Ranked } from '../analytics/priority';
import { TF_LABEL, type Timeframe } from '../analytics/types';
import { PANEL_H, PANEL_W, patternSvg } from '../viz/patternSvg';
import { useTime } from './format';

const CHECK: Record<string, string> = { '15m': 'every 15 minutes', '1h': 'every hour', '4h': 'every 4 hours', '1d': 'once a day', '1w': 'once a week', '1M': 'once a month' };

function Watch({ r }: { r: Ranked }) {
  const time = useTime();
  const p = r.pattern;
  return (
    <span className="watch small">
      <strong className={r.tier === 0 ? 'hot' : ''}>
        #{r.rank} {TIER_LABEL[r.tier]}
      </strong>{' '}
      · {TF_LABEL[p.tf]} {p.name}
      <br />
      {p.breakoutIndex !== null ? `Fails if it closes back ${r.side}` : `Needs a close ${r.side}`} {usd(r.level)} ·{' '}
      {(r.distance * 100).toFixed(1)}% {r.beyond ? 'past it now' : 'away'} ({r.distanceAtr.toFixed(1)} typical candles)
      <br />
      {r.why}. Check {CHECK[p.tf]}; next close {time(r.nextClose)}.
      <br />
      <span className="muted">
        Past on {TF_LABEL[p.tf]}: {r.record.reached} reached target, {r.record.failed} failed. Small sample, not odds.
      </span>
    </span>
  );
}

/** One labelled picture per pattern, most urgent first. */
export default function PatternGallery({
  analyses,
  patterns,
  price,
  onPick,
  order,
}: {
  analyses: Analyses;
  patterns: Pattern[];
  price: number;
  onPick: (p: Pattern) => void;
  /** Which timeframes to rank, most important first. */
  order?: Timeframe[];
}) {
  const ref = useRef<HTMLElement>(null);
  // A phone report links here with #patterns.
  useEffect(() => {
    if (location.hash === '#patterns') ref.current?.scrollIntoView();
  }, []);

  const ranked = new Map(rankPatterns(analyses, price, order).map((r) => [r.pattern.id, r]));
  const ordered = [...patterns].sort((a, b) => (ranked.get(a.id)?.rank ?? 999) - (ranked.get(b.id)?.rank ?? 999));

  return (
    <section className="wide" ref={ref} style={{ scrollMarginTop: 90 }}>
      <h2>Patterns, drawn: most urgent first</h2>
      <p className="small muted">
        <strong>Watch now</strong>: trying to break, just broke, or the trigger is within one normal candle. <strong>Watch next</strong>: a few candles
        away. <strong>Background</strong>: far off or old. This ranks urgency, not the chance of success. Tap a picture to see it on the full chart.
      </p>
      {ordered.length ? (
        <div className="grid">
          {ordered.map((p) => {
            const r = ranked.get(p.id);
            return (
              <button key={p.id} className="picture" onClick={() => onPick(p)}>
                {r && <Watch r={r} />}
                <img
                  width={PANEL_W}
                  height={PANEL_H}
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(patternSvg([{ candles: analyses[p.tf]!.candles, pattern: p }]))}`}
                  alt={`${p.tf} ${p.name}, ${p.status}`}
                />
              </button>
            );
          })}
        </div>
      ) : (
        <p className="muted">No valid pattern right now.</p>
      )}
    </section>
  );
}
