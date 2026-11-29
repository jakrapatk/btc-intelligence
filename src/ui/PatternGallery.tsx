import { useEffect, useRef } from 'react';
import type { Analyses } from '../analytics/analyse';
import type { Pattern } from '../analytics/patterns';
import { PANEL_H, PANEL_W, patternSvg } from '../viz/patternSvg';

/** One labelled picture per pattern, so "where is it?" needs no chart reading. */
export default function PatternGallery({ analyses, patterns, onPick }: { analyses: Analyses; patterns: Pattern[]; onPick: (p: Pattern) => void }) {
  const ref = useRef<HTMLElement>(null);
  // A phone report links here with #patterns.
  useEffect(() => {
    if (location.hash === '#patterns') ref.current?.scrollIntoView();
  }, []);

  return (
    <section className="wide" ref={ref} style={{ scrollMarginTop: 90 }}>
      <h2>Patterns, drawn</h2>
      <p className="small muted">
        Orange lines are the pattern's edges, orange dots its turning points. Tap a picture to see it on the full chart. The scanner is rule-based and
        can be wrong; patterns on different timeframes can disagree.
      </p>
      {patterns.length ? (
        <div className="grid">
          {patterns.map((p) => (
            <button key={p.id} className="picture" onClick={() => onPick(p)}>
              <img
                width={PANEL_W}
                height={PANEL_H}
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(patternSvg([{ candles: analyses[p.tf]!.candles, pattern: p }]))}`}
                alt={`${p.tf} ${p.name}, ${p.status}`}
              />
            </button>
          ))}
        </div>
      ) : (
        <p className="muted">No valid pattern right now.</p>
      )}
    </section>
  );
}
