export interface Candle {
  /** Open time, UTC milliseconds. */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export type Timeframe = '1h' | '4h' | '1d' | '1w' | '1M';
export const TIMEFRAMES: Timeframe[] = ['1h', '4h', '1d', '1w', '1M'];
export const TF_LABEL: Record<Timeframe, string> = { '1h': '1H', '4h': '4H', '1d': '1D', '1w': '1W', '1M': '1M' };

export type Series = (number | null)[];
export type Bias = 'bullish' | 'bearish' | 'neutral';
