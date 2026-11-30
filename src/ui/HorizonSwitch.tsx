export type Horizon = 'long' | 'short';

export default function HorizonSwitch({ value, onChange }: { value: Horizon; onChange: (h: Horizon) => void }) {
  return (
    <div className="chips" role="group" aria-label="Time horizon">
      {(
        [
          ['long', 'Long term (1H–1M)'],
          ['short', 'Short term (15M, 1H)'],
        ] as const
      ).map(([id, label]) => (
        <button key={id} className={value === id ? 'on' : ''} aria-pressed={value === id} onClick={() => onChange(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}
