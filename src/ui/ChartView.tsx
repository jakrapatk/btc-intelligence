import {
  CandlestickSeries,
  createChart,
  createSeriesMarkers,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type LogicalRange,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useContext, useEffect, useRef } from 'react';
import type { Analysis } from '../analytics/analyse';
import { closeTime } from '../analytics/candles';
import type { Zone } from '../analytics/levels';
import { at, type Pattern } from '../analytics/patterns';
import type { Candle, Series, Timeframe } from '../analytics/types';
import { BangkokContext } from './format';

export interface Overlays {
  ema: boolean;
  sma200: boolean;
  bb: boolean;
  vwap: boolean;
  zones: boolean;
  patterns: boolean;
  divergences: boolean;
}

interface Props {
  analysis: Analysis;
  live: Candle | null;
  overlays: Overlays;
  patterns: Pattern[];
  selected: string | null;
  onSelect: (id: string) => void;
  zones: Zone[];
}

const UP = '#3fb950';
const DOWN = '#f85149';

export default function ChartView({ analysis, live, overlays, patterns, selected, onSelect, zones }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const candleSeries = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const range = useRef<{ tf: Timeframe; value: LogicalRange | null } | null>(null);
  const bangkok = useContext(BangkokContext);
  const offset = bangkok ? 7 * 3600 : 0;
  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  });

  useEffect(() => {
    const { candles: c, ind, tf } = analysis;
    if (!ref.current || !c.length) return;
    const time = (t: number) => (t / 1000 + offset) as UTCTimestamp;
    const chart: IChartApi = createChart(ref.current, {
      autoSize: true,
      layout: { background: { color: '#161b22' }, textColor: '#8b949e', attributionLogo: true },
      grid: { vertLines: { color: '#21262d' }, horzLines: { color: '#21262d' } },
      crosshair: { mode: CrosshairMode.Normal },
      timeScale: { timeVisible: tf === '15m' || tf === '1h' || tf === '4h', borderColor: '#2d333b' },
      rightPriceScale: { borderColor: '#2d333b' },
    });

    const quiet = { priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
    const line = (values: Series, color: string, pane = 0) => {
      const s = chart.addSeries(LineSeries, { color, lineWidth: 1, ...quiet }, pane);
      s.setData(c.flatMap((x, i) => (values[i] == null ? [] : [{ time: time(x.t), value: values[i]! }])));
      return s;
    };
    const segment = (a: [number, number], b: [number, number], color: string, pane = 0, dashed = false, width: 1 | 2 | 3 = 2) => {
      if (b[0] <= a[0]) return;
      chart
        .addSeries(LineSeries, { color, lineWidth: width, lineStyle: dashed ? LineStyle.Dashed : LineStyle.Solid, ...quiet, autoscaleInfoProvider: () => null }, pane)
        .setData([
          { time: time(a[0]), value: a[1] },
          { time: time(b[0]), value: b[1] },
        ]);
    };

    const price = chart.addSeries(CandlestickSeries, { upColor: UP, downColor: DOWN, borderVisible: false, wickUpColor: UP, wickDownColor: DOWN });
    price.setData(c.map((x) => ({ time: time(x.t), open: x.o, high: x.h, low: x.l, close: x.c })));
    candleSeries.current = price;

    const volume = chart.addSeries(HistogramSeries, { priceScaleId: 'volume', priceFormat: { type: 'volume' }, ...quiet });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    volume.setData(c.map((x) => ({ time: time(x.t), value: x.v, color: x.c >= x.o ? '#3fb95055' : '#f8514955' })));

    if (overlays.ema) {
      line(ind.ema20, '#58a6ff');
      line(ind.ema50, '#d29922');
      line(ind.ema100, '#a371f7');
    }
    if (overlays.sma200) line(ind.sma200, '#e6edf3');
    if (overlays.bb) {
      line(ind.bb.upper, '#6e7681');
      line(ind.bb.lower, '#6e7681');
    }
    if (overlays.vwap && ind.vwap) line(ind.vwap, '#f778ba');
    if (overlays.zones) {
      for (const z of zones) {
        price.createPriceLine({
          price: z.mid,
          color: z.mid > c[c.length - 1].c ? '#f8514999' : '#3fb95099',
          lineStyle: LineStyle.Dotted,
          lineWidth: 1,
          title: z.mid > c[c.length - 1].c ? 'R' : 'S',
        });
      }
    }

    const rsiLine = line(ind.rsi, '#a371f7', 1);
    for (const level of [30, 70]) rsiLine.createPriceLine({ price: level, color: '#6e7681', lineStyle: LineStyle.Dashed, lineWidth: 1, title: '' });
    chart.addSeries(HistogramSeries, quiet, 2).setData(
      c.flatMap((x, i) => (ind.macd.hist[i] == null ? [] : [{ time: time(x.t), value: ind.macd.hist[i]!, color: ind.macd.hist[i]! >= 0 ? '#3fb95088' : '#f8514988' }])),
    );
    line(ind.macd.line, '#58a6ff', 2);
    line(ind.macd.signal, '#d29922', 2);

    if (overlays.divergences) {
      for (const d of analysis.divergences.filter((x) => x.to.i > c.length - 150).slice(-8)) {
        const color = d.bias === 'bullish' ? UP : DOWN;
        const hidden = d.kind === 'hidden';
        segment([d.from.t, d.from.price], [d.to.t, d.to.price], color, 0, hidden, 1);
        segment([d.from.t, d.from.value], [d.to.t, d.to.value], color, d.indicator === 'RSI' ? 1 : 2, hidden, 1);
      }
    }

    if (overlays.patterns) {
      const last = c.length - 1;
      for (const p of patterns) {
        const hot = p.id === selected;
        const color = hot ? '#f7931a' : p.bias === 'bullish' ? '#56d364' : p.bias === 'bearish' ? '#ff7b72' : '#79c0ff';
        const end = Math.min(last, p.breakoutIndex ?? (['invalidated', 'expired'].includes(p.status) ? p.statusIndex : last));
        for (const l of [p.upper, p.lower]) {
          segment([p.startTime, at(l, p.startIndex)], [c[end].t, at(l, end)], color, 0, false, hot ? 3 : 1);
        }
        if (hot) {
          // Hypothetical paths toward the measured-move ranges, always dashed.
          let future = c[last].t;
          for (let i = 0; i < 12; i++) future = closeTime(future, tf);
          if (p.targetUp) segment([c[last].t, c[last].c], [future, p.targetUp[1]], UP, 0, true, 1);
          if (p.targetDown) segment([c[last].t, c[last].c], [future, p.targetDown[0]], DOWN, 0, true, 1);
        }
      }
      const chosen = patterns.find((p) => p.id === selected);
      if (chosen) {
        createSeriesMarkers(price, [
          ...chosen.pivots.map((v) => ({
            time: time(v.t),
            position: v.type === 'H' ? ('aboveBar' as const) : ('belowBar' as const),
            shape: 'circle' as const,
            color: '#f7931a',
          })),
          { time: time(chosen.detectedTime), position: 'belowBar' as const, shape: 'arrowUp' as const, color: '#e6edf3', text: 'detected' },
        ].sort((a, b) => a.time - b.time));
      }
    }

    chart.panes()[0].setStretchFactor(3);
    chart.panes()[1]?.setStretchFactor(1);
    chart.panes()[2]?.setStretchFactor(1);
    // Keep the user's zoom when only data or overlays change.
    if (range.current?.tf === tf && range.current.value) chart.timeScale().setVisibleLogicalRange(range.current.value);
    else chart.timeScale().setVisibleLogicalRange({ from: c.length - 140, to: c.length + 6 });

    chart.subscribeClick((e) => {
      if (e.time === undefined) return;
      const t = ((e.time as number) - offset) * 1000;
      const hit = patterns.find((p) => t >= p.startTime && t <= p.endTime);
      if (hit) select.current(hit.id);
    });

    return () => {
      range.current = { tf, value: chart.timeScale().getVisibleLogicalRange() };
      candleSeries.current = null;
      chart.remove();
    };
  }, [analysis, overlays, patterns, selected, zones, offset]);

  // Paint the still-forming candle without rebuilding the chart.
  useEffect(() => {
    const last = analysis.candles[analysis.candles.length - 1];
    if (!live || !last || live.t <= last.t) return;
    candleSeries.current?.update({ time: (live.t / 1000 + offset) as UTCTimestamp, open: live.o, high: live.h, low: live.l, close: live.c });
  }, [live, analysis, overlays, patterns, selected, zones, offset]);

  return <div className="chart" ref={ref} />;
}
