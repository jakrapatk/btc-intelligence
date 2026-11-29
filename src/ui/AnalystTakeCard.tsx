import type { AnalystTake } from '../analytics/analystTake';
import { useTime } from './format';

export default function AnalystTakeCard({ take }: { take: AnalystTake }) {
  const time = useTime();
  return (
    <section className="card wide">
      <h2>Analyst take</h2>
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
        {take.nextCheck ? `Next 4H close: ${time(take.nextCheck)}. ` : ''}Written by fixed, untested rules. Not financial advice.
      </p>
    </section>
  );
}
