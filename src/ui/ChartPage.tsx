import { useMemo, useRef, useState } from 'react';
import type { Analyses } from '../analytics/analyse';
import { closeTime, splitClosed } from '../analytics/candles';
import { usd } from '../analytics/decision';
import { lastValue } from '../analytics/indicators';
import type { findZones } from '../analytics/levels';
import { isActive, type Pattern } from '../analytics/patterns';
import { LONG_TERM, SHORT_TERM, TF_LABEL, type Timeframe } from '../analytics/types';
import type { Horizon } from './HorizonSwitch';
import type { Market } from '../data/candles';
import { load, save } from '../data/storage';
import ChartHelp from './ChartHelp';
import ChartView, { type Overlays } from './ChartView';
import { num, useTime } from './format';
import PatternGallery from './PatternGallery';

const OVERLAY_LABEL: Record<keyof Overlays, string> = {
  ema: 'EMA 20/50/100',
  sma200: 'SMA 200',
  bb: 'Bollinger',
  vwap: 'VWAP (intraday)',
  zones: 'Support / resistance',
  patterns: 'Patterns',
  divergences: 'Divergences',
};

function Details({ p, firstSeen }: { p: Pattern; firstSeen: number | undefined }) {
  const time = useTime();
  const range = (r: [number, number] | null) => (r ? `${usd(r[0])}–${usd(r[1])}` : 'n/a');
  const rows: [string, string][] = [
    ['Status', p.status],
    ['Direction', p.direction ? `broke ${p.direction}` : p.bias === 'neutral' ? 'either way' : `${p.bias} setup`],
    ['Quality (tidiness, not probability)', `${p.quality}/100 · ${p.qualityNotes.join(', ')}`],
    ['Formation', `${time(p.startTime, true)} → ${time(p.endTime, true)}`],
    ['Knowable from', `${time(closeTime(p.detectedTime, p.tf))} (${p.confirmDelay} bars after last pivot)`],
    ['First seen on this device', time(firstSeen)],
    ['Upper level', usd(p.upLevel)],
    ['Lower level', usd(p.downLevel)],
    ['Target range if it breaks up', range(p.targetUp)],
    ['Target range if it breaks down', range(p.targetDown)],
    ['Invalidation', p.invalidation],
    ['Breakout volume', p.breakoutRelVol === null ? 'no confirmed breakout' : `${p.breakoutRelVol.toFixed(2)}× average`],
    ['Pivots', p.pivots.map((v) => `${v.type} ${usd(v.price)} (${time(v.t, true)})`).join(' · ')],
  ];
  return (
    <section className="card wide">
      <h2>
        {TF_LABEL[p.tf]} {p.name}
      </h2>
      {rows.map(([k, v]) => (
        <div className="row small" key={k}>
          <span className="muted">{k}</span>
          <span style={{ textAlign: 'right' }}>{v}</span>
        </div>
      ))}
    </section>
  );
}

export default function ChartPage({
  analyses,
  market,
  zones,
  horizon,
}: {
  analyses: Analyses;
  market: Market;
  zones: ReturnType<typeof findZones>;
  horizon: Horizon;
}) {
  const time = useTime();
  const short = horizon === 'short';
  const frames = short ? SHORT_TERM : LONG_TERM;
  // Each view remembers its own timeframe.
  const tfKey = short ? 'tfShort' : 'tf';
  const [tf, setTf] = useState<Timeframe>(() => load(tfKey, short ? '15m' : '1d'));
  const [overlays, setOverlays] = useState<Overlays>(() =>
    load('overlays', { ema: true, sma200: true, bb: false, vwap: false, zones: true, patterns: true, divergences: true }),
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');
  const [showEnded, setShowEnded] = useState(false);
  const [help, setHelp] = useState(false);

  const chartTop = useRef<HTMLDivElement>(null);
  const analysis = analyses[tf];
  const all = useMemo(() => frames.flatMap((t) => analyses[t]?.patterns ?? []), [analyses, frames]);
  const names = [...new Set(all.map((p) => p.name))].sort();
  const rows = all.filter((p) => (filter === 'all' || p.name === filter) && (showEnded || isActive(p)));
  // Draw live patterns plus whatever is selected, so the chart stays readable.
  const drawn = useMemo(
    () => (analysis?.patterns ?? []).filter((p) => (isActive(p) && (filter === 'all' || p.name === filter)) || p.id === selected).slice(0, 5),
    [analysis, filter, selected],
  );
  const zoneList = useMemo(() => [...zones.supports, ...zones.resistances], [zones.supports, zones.resistances]);
  const zoneKey = zoneList.map((z) => Math.round(z.mid)).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableZones = useMemo(() => zoneList, [zoneKey]);

  const firstSeen = useMemo(() => {
    const seen = load<Record<string, number>>('firstSeen', {});
    const now = Date.now();
    for (const p of all) seen[p.id] ??= now;
    save('firstSeen', Object.fromEntries(Object.entries(seen).slice(-500)));
    return seen;
  }, [all]);

  const live = splitClosed(market.candles[tf], tf, Date.now()).live;
  const chosen = all.find((p) => p.id === selected);
  const pick = (p: Pattern) => {
    setTf(p.tf);
    save(tfKey, p.tf);
    setSelected(p.id);
    // On a phone the chart is off screen when a row or picture is tapped.
    chartTop.current?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      <div className="chips" ref={chartTop} style={{ scrollMarginTop: 90 }}>
        {frames.map((t) => (
          <button
            key={t}
            className={t === tf ? 'on' : ''}
            onClick={() => {
              setTf(t);
              save(tfKey, t);
              setSelected(null);
            }}
          >
            {TF_LABEL[t]}
          </button>
        ))}
      </div>
      <div className="chips small">
        {(Object.keys(OVERLAY_LABEL) as (keyof Overlays)[]).map((k) => (
          <button
            key={k}
            className={overlays[k] ? 'on' : ''}
            onClick={() => {
              const next = { ...overlays, [k]: !overlays[k] };
              setOverlays(next);
              save('overlays', next);
            }}
          >
            {OVERLAY_LABEL[k]}
          </button>
        ))}
        <button className={help ? 'on' : ''} aria-expanded={help} aria-label="How to read the chart" onClick={() => setHelp(!help)}>
          ?
        </button>
      </div>
      {help && <ChartHelp />}
      <section className="card wide" style={{ padding: 4 }}>
        {analysis && analysis.candles.length ? (
          <ChartView analysis={analysis} live={live} overlays={overlays} patterns={drawn} selected={selected} onSelect={setSelected} zones={stableZones} />
        ) : (
          <p className="muted">No candles for this timeframe.</p>
        )}
      </section>
      <p className="small muted">
        Panels: price and volume, RSI(14), MACD(12,26,9). Solid divergence = regular, dashed = hidden. Signals use closed candles only; the last
        candle may still be forming.
      </p>
      {chosen && <Details p={chosen} firstSeen={firstSeen[chosen.id]} />}

      <PatternGallery analyses={analyses} patterns={rows} price={market.candles['1h'][market.candles['1h'].length - 1].c} onPick={pick} order={short ? ['1h', '15m'] : undefined} />

      <section className="card wide">
        <h2>Pattern scanner ({frames.map((t) => TF_LABEL[t]).join(', ')})</h2>
        <div className="chips">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Pattern filter">
            <option value="all">All patterns</option>
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <label>
            <input type="checkbox" checked={showEnded} onChange={(e) => setShowEnded(e.target.checked)} /> include finished
          </label>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>TF</th><th>Pattern</th><th>Status</th><th>Quality</th><th>Up level</th><th>Down level</th><th>Detected</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className={`click ${p.id === selected ? 'selected' : ''}`} onClick={() => pick(p)}>
                  <td>{TF_LABEL[p.tf]}</td>
                  <td className={p.bias === 'bullish' ? 'good' : p.bias === 'bearish' ? 'bad' : ''}>{p.name}</td>
                  <td>{p.status}</td>
                  <td>{p.quality}</td>
                  <td>{usd(p.upLevel)}</td>
                  <td>{usd(p.downLevel)}</td>
                  <td>{time(p.detectedTime, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className="muted">No valid pattern right now. The scanner does not force one.</p>}
      </section>

      <section className="card wide">
        <h2>Timeframe summary</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>TF</th><th>Trend</th><th>Structure</th><th>Last swings</th><th>RSI</th><th>MACD</th><th>ADX</th><th>ATR</th><th>Stoch RSI</th><th>Volatility</th><th>Divergence</th><th>Candle shape</th><th>SMA200</th>
              </tr>
            </thead>
            <tbody>
              {frames.map((t) => {
                const a = analyses[t];
                if (!a) return null;
                const macd = [
                  a.macd.signalCross && `signal cross ${a.macd.signalCross}`,
                  a.macd.zeroCross && `zero cross ${a.macd.zeroCross}`,
                  a.macd.histogramRecovery && 'histogram recovering',
                  a.macd.histogramFading && 'histogram fading',
                ].filter(Boolean);
                return (
                  <tr key={t}>
                    <td>{TF_LABEL[t]}</td>
                    <td>{a.trend}</td>
                    <td>{a.structure.trend}{a.structure.bos ? ` · break ${a.structure.bos.direction}` : ''}</td>
                    <td>{a.structure.swings.slice(-4).map((s) => s.label ?? s.type).join(' ')}</td>
                    <td>{num(lastValue(a.ind.rsi))}</td>
                    <td>{macd.join(', ') || ((lastValue(a.ind.macd.hist) ?? 0) > 0 ? 'above signal' : 'below signal')}</td>
                    <td>{num(lastValue(a.ind.adx.adx))}</td>
                    <td>{num(lastValue(a.ind.atr))}</td>
                    <td>{num(lastValue(a.ind.stoch.k))}</td>
                    <td>{a.volatility}</td>
                    <td>{a.recentDivergences.map((d) => `${d.kind} ${d.bias} (${d.indicator})`).join(', ') || 'none'}</td>
                    <td>{a.candleSignals[a.candleSignals.length - 1]?.name ?? 'none'}</td>
                    <td>{lastValue(a.ind.sma200) === null ? `N/A (${a.candles.length} bars)` : num(lastValue(a.ind.sma200))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
