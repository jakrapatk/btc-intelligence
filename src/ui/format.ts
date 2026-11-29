import { createContext, useContext } from 'react';

export const BangkokContext = createContext(false);

export function useTime() {
  const bangkok = useContext(BangkokContext);
  return (t: number | null | undefined, dateOnly = false) => {
    if (!t) return 'n/a';
    const s = new Date(t + (bangkok ? 7 * 3_600_000 : 0)).toISOString();
    return dateOnly ? s.slice(0, 10) : `${s.slice(0, 16).replace('T', ' ')}${bangkok ? ' BKK' : ' UTC'}`;
  };
}

export const num = (v: number | null | undefined, digits = 0) =>
  v == null || !Number.isFinite(v) ? 'n/a' : v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const pct = (v: number | null | undefined, digits = 1) =>
  v == null || !Number.isFinite(v) ? 'n/a' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(digits)}%`;
export const tone = (v: number | null | undefined) => (!v ? 'neutral' : v > 0 ? 'good' : 'bad');
