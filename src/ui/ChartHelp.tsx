import type { ReactNode } from 'react';

// Colours and line styles here mirror ChartView.tsx: change both together.
const GREEN = '#3fb950';
const RED = '#f85149';

/** A short sample of a line as the chart draws it. */
const Line = ({ color, style = 'solid' }: { color: string; style?: 'solid' | 'dashed' | 'dotted' }) => (
  <span aria-hidden style={{ display: 'inline-block', width: 28, borderTop: `3px ${style} ${color}`, verticalAlign: 'middle', marginRight: 8 }} />
);

const Item = ({ sample, name, children }: { sample?: ReactNode; name: string; children: ReactNode }) => (
  <p className="small">
    {sample}
    <strong>{name}.</strong> {children}
  </p>
);

export default function ChartHelp() {
  return (
    <section className="card wide">
      <h2>How to read the chart</h2>
      <p className="small muted">These are common readings, not promises. No single line is a reason to buy or sell.</p>

      <h3>Red and green lines</h3>
      <Item sample={<Line color={RED} style="dotted" />} name="Red dotted, flat, marked R">
        Resistance: a price area above where rises have often stalled.
      </Item>
      <Item sample={<Line color={GREEN} style="dotted" />} name="Green dotted, flat, marked S">
        Support: a price area below where falls have often stopped.
      </Item>
      <Item sample={<Line color={GREEN} />} name="Green solid, sloped: regular bullish divergence">
        Price made a lower low but momentum made a higher low. Selling may be weakening.
      </Item>
      <Item sample={<Line color={RED} />} name="Red solid, sloped: regular bearish divergence">
        Price made a higher high but momentum made a lower high. Buying may be weakening.
      </Item>
      <Item sample={<Line color={GREEN} style="dashed" />} name="Green dashed: hidden bullish divergence">
        Price made a higher low while momentum made a lower low. A hint that an uptrend may continue.
      </Item>
      <Item sample={<Line color={RED} style="dashed" />} name="Red dashed: hidden bearish divergence">
        Price made a lower high while momentum made a higher high. A hint that a downtrend may continue.
      </Item>
      <p className="small muted">
        A divergence is drawn twice: on the price, and on the RSI or MACD panel below. It only appears a few candles after the turn, and it can
        fail.
      </p>

      <h3>Buttons</h3>
      <Item sample={<><Line color="#58a6ff" /><Line color="#d29922" /><Line color="#a371f7" /></>} name="EMA 20 (blue), 50 (gold), 100 (purple)">
        Average price, weighted to recent candles. Price above rising lines suggests an uptrend; below falling lines, a downtrend.
      </Item>
      <Item sample={<Line color="#e6edf3" />} name="SMA 200 (white)">
        Plain average of the last 200 candles. Often used as the line between a long-term bull and bear market, mainly on 1D and 1W.
      </Item>
      <Item sample={<Line color="#6e7681" />} name="Bollinger (grey)">
        A band 2 standard deviations around the 20-candle average. A narrow band means quiet trading; touching an edge alone is not a signal.
      </Item>
      <Item sample={<Line color="#f778ba" />} name="VWAP (pink)">
        Average price paid today, weighted by volume. Only on 15M, 1H and 4H; it restarts at 07:00 Bangkok. Above it, today's buyers are on
        average ahead.
      </Item>
      <Item name="Support / resistance">Shows or hides the flat dotted R and S lines.</Item>
      <Item sample={<><Line color="#56d364" /><Line color="#ff7b72" /><Line color="#79c0ff" /></>} name="Patterns">
        Outlines of shapes such as triangles. Green leans bullish, red leans bearish, blue can break either way, orange is the one you tapped.
        The tapped one also shows orange dots on its turning points, a "detected" arrow, and dashed target paths that are possibilities, not
        forecasts.
      </Item>
      <Item name="Divergences">Shows or hides the sloped divergence lines.</Item>

      <h3>The panels</h3>
      <Item name="Candles">Green closed higher than it opened; red closed lower. The thin wick shows the high and low.</Item>
      <Item name="Volume (bars at the bottom of price)">Taller means more trading. A breakout on high volume is more convincing.</Item>
      <Item name="RSI (middle)">
        Momentum from 0 to 100. Above 70 is stretched upward, below 30 stretched downward; it can stay there in a strong trend.
      </Item>
      <Item name="MACD (bottom)">
        Blue line against gold signal line. Blue crossing above gold suggests momentum turning up; below, turning down. The bars show the gap
        between them.
      </Item>
    </section>
  );
}
