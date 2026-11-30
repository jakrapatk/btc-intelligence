import type { AnalystTake } from '../analytics/analystTake';
import { useTime } from './format';

export default function AnalystTakeCard({ take, title = 'Analyst take', next = '4H' }: { take: AnalystTake; title?: string; next?: string }) {
  const time = useTime();
  return (
    <section className="card wide">
      <h2>{title}</h2>
      <p>
        <strong>{take.verdict}</strong>
      </p>
      {take.context.map((line) => (
        <p className="small" key={line}>
          {line}
        </p>
      ))}
      {take.levels.map((line) => (
        <div className="row small" key={line}>
          <span>{line}</span>
        </div>
      ))}
      <p className="small muted">
        {take.nextCheck ? `Next ${next} close: ${time(take.nextCheck)}. ` : ''}Written by fixed, untested rules. Not financial advice.
      </p>
    </section>
  );
}
