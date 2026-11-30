export interface Candle {
  /** Open time, UTC milliseconds. */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export type Timeframe = '15m' | '1h' | '4h' | '1d' | '1w' | '1M';
/** Everything that is downloaded and analysed. */
export const TIMEFRAMES: Timeframe[] = ['15m', '1h', '4h', '1d', '1w', '1M'];
/** The main view, stance and phone reports. 15M stays out so its noise cannot move them. */
export const LONG_TERM: Timeframe[] = ['1h', '4h', '1d', '1w', '1M'];
export const SHORT_TERM: Timeframe[] = ['15m', '1h'];
export const TF_LABEL: Record<Timeframe, string> = { '15m': '15M', '1h': '1H', '4h': '4H', '1d': '1D', '1w': '1W', '1M': '1M' };

export type Series = (number | null)[];
export type Bias = 'bullish' | 'bearish' | 'neutral';
