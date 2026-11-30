import { useMemo, useState } from 'react';
import type { Analyses } from '../analytics/analyse';
import { backtest, STRATEGY_LIST } from '../analytics/backtest';
import { isFresh, type Context } from '../analytics/context';
import { CATEGORY_LABEL, type Category } from '../analytics/evidence';
import type { PortfolioInput } from '../analytics/portfolio';
import { TF_LABEL, TIMEFRAMES, type Timeframe } from '../analytics/types';
import { VENUE_LABEL, type Market } from '../data/candles';
import { pct, tone, useTime } from './format';
import { DEFAULT_SETTINGS, sanitizePortfolio, sanitizeSettings, type Settings } from './settings';

interface Props {
  analyses: Analyses;
  market: Market;
  context: Context;
  now: number;
  settings: Settings;
  portfolio: PortfolioInput;
  onSettings: (s: Settings) => void;
  onPortfolio: (p: PortfolioInput) => void;
}

export default function SettingsPage({ analyses, market, context, now, settings: s, portfolio, onSettings, onPortfolio }: Props) {
  const time = useTime();
  const [tf, setTf] = useState<Timeframe>('1d');
  const [message, setMessage] = useState('');
  const candles = analyses[tf]?.candles;
  const results = useMemo(
    () =>
      candles && candles.length > 100
        ? STRATEGY_LIST.map((st) => backtest(candles, st, { fee: s.fee, slippage: s.slippage }, tf === '1d' ? 30 : tf === '4h' ? 42 : tf === '1h' ? 168 : tf === '15m' ? 672 : 4))
        : [],
    [candles, s.fee, s.slippage, tf],
  );

  const history = TIMEFRAMES.map((t) => {
    const list = analyses[t]?.patterns ?? [];
    const count = (...st: string[]) => list.filter((p) => st.includes(p.status)).length;
    return { t, total: list.length, hit: count('target hit'), failed: count('failed'), dead: count('invalidated', 'expired'), open: count('forming', 'attempted', 'confirmed', 'retest') };
  });

  const number = (label: string, value: number, set: (v: number) => void, scale = 1) => (
    <label key={label}>
      {label}
      <input type="number" min="0" step="any" value={+(value * scale).toFixed(6)} onChange={(e) => set(Math.max(0, Number(e.target.value) || 0) / scale)} />
    </label>
  );

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ settings: s, portfolio }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'btc-settings.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data.settings && !data.portfolio) throw new Error('not a settings file');
      if (data.settings) onSettings(sanitizeSettings(data.settings));
      if (data.portfolio) onPortfolio(sanitizePortfolio(data.portfolio));
      setMessage('Imported.');
    } catch (e) {
      setMessage(`Import failed: ${(e as Error).message}`);
    }
  };

  return (
    <>
      <section className="card wide">
        <h2>Backtest (long or cash, closed-candle signals, fill at next open)</h2>
        <div className="chips">
          {TIMEFRAMES.map((t) => (
            <button key={t} className={t === tf ? 'on' : ''} onClick={() => setTf(t)}>{TF_LABEL[t]}</button>
          ))}
        </div>
        {results.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr><th>Rule</th><th>Period</th><th>Trades</th><th>Wins</th><th>Quick losses</th><th>Return</th><th>Max drawdown</th><th>Buy & hold</th><th>B&H drawdown</th><th>Regular DCA</th></tr>
              </thead>
              <tbody>
                {results.flatMap((r) =>
                  (['train', 'test'] as const).map((k) => {
                    const w = r[k];
                    return (
                      <tr key={r.name + k}>
                        <td>{k === 'train' ? r.name : ''}</td>
                        <td>{k === 'train' ? 'First 70%' : 'Last 30%'} <span className="muted">{time(w.from, true)} → {time(w.to, true)}</span></td>
                        <td>{w.result.trades.length}{w.result.trades.length < 30 ? ' ⚠' : ''}</td>
                        <td>{w.result.wins}</td>
                        <td>{w.result.quickFailures}</td>
                        <td className={tone(w.result.total)}>{pct(w.result.total)}</td>
                        <td>{pct(w.result.maxDrawdown)}</td>
                        <td className={tone(w.hold.total)}>{pct(w.hold.total)}</td>
                        <td>{pct(w.hold.maxDrawdown)}</td>
                        <td className={tone(w.dca.total)}>{pct(w.dca.total)}</td>
                      </tr>
                    );
                  }),
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">Not enough candles on this timeframe for a meaningful test.</p>
        )}
        <p className="small muted">
          ⚠ fewer than 30 trades: too small to conclude anything. Rules are fixed in advance and not tuned; both periods are shown. DCA return is on
          money invested, so it is not directly comparable. Past results say nothing certain about the future.
        </p>
        <h3>Pattern history in loaded data (up to the last 60 pivot points per timeframe)</h3>
        <div className="scroll">
          <table>
            <thead><tr><th>TF</th><th>Detected</th><th>Target hit</th><th>False breakout</th><th>Invalidated / expired</th><th>Still open</th></tr></thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.t}><td>{TF_LABEL[h.t]}</td><td>{h.total}</td><td>{h.hit}</td><td>{h.failed}</td><td>{h.dead}</td><td>{h.open}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">Counts only, from a small sample. They are not probabilities.</p>
      </section>

      <section className="card wide">
        <h2>Data source health</h2>
        <div className="scroll">
          <table>
            <thead><tr><th>Source</th><th>Data</th><th>State</th><th>As of</th><th>Note</th></tr></thead>
            <tbody>
              <tr>
                <td>{VENUE_LABEL[market.venue]}</td><td>candles</td>
                <td className={market.fromCache ? 'bad' : 'good'}>{market.fromCache ? 'cached' : 'ok'}</td>
                <td>{time(market.retrievedAt)}</td><td>{market.errors.join('; ')}</td>
              </tr>
              {Object.entries(context).map(([key, f]) => (
                <tr key={key}>
                  <td>{f.source}</td><td>{key}</td>
                  <td className={isFresh(f, now) ? 'good' : 'bad'}>{isFresh(f, now) ? 'ok' : f.data ? 'stale' : 'unavailable'}</td>
                  <td>{time(f.asOf)}</td><td>{f.error ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card wide">
        <h2>Settings</h2>
        <h3>Evidence weights (untested defaults)</h3>
        <div className="fields">
          {(Object.keys(s.weights) as Category[]).map((k) => number(CATEGORY_LABEL[k], s.weights[k], (v) => onSettings({ ...s, weights: { ...s.weights, [k]: v } })))}
          {number('Minimum coverage for score (%)', s.minCoverage, (v) => onSettings({ ...s, minCoverage: v }), 100)}
        </div>
        <h3>Pattern scanner</h3>
        <div className="fields">
          {number('Pivot strength (bars, 2-10)', s.pattern.pivotK, (v) => onSettings(sanitizeSettings({ ...s, pattern: { ...s.pattern, pivotK: v } })))}
          {number('Touch tolerance (ATR)', s.pattern.tolAtr, (v) => onSettings({ ...s, pattern: { ...s.pattern, tolAtr: v } }))}
          {number('Breakout buffer (ATR)', s.pattern.breakoutAtr, (v) => onSettings({ ...s, pattern: { ...s.pattern, breakoutAtr: v } }))}
          {number('Minimum breakout volume (× average)', s.pattern.minRelVol, (v) => onSettings({ ...s, pattern: { ...s.pattern, minRelVol: v } }))}
        </div>
        <h3>Costs and display</h3>
        <div className="fields">
          {number('Backtest fee (%)', s.fee, (v) => onSettings({ ...s, fee: v }), 100)}
          {number('Backtest slippage (%)', s.slippage, (v) => onSettings({ ...s, slippage: v }), 100)}
          {number('THB per USD override (0 = automatic)', s.fxOverride, (v) => onSettings({ ...s, fxOverride: v }))}
        </div>
        <p>
          <label><input type="checkbox" checked={s.bangkok} onChange={(e) => onSettings({ ...s, bangkok: e.target.checked })} /> Show Bangkok time</label>
        </p>
        <div className="chips">
          <button onClick={() => onSettings(DEFAULT_SETTINGS)}>Reset settings</button>
          <button onClick={exportFile}>Export backup</button>
          <label>
            Import backup <input type="file" accept="application/json" onChange={(e) => void importFile(e.target.files?.[0])} />
          </label>
        </div>
        <p className="small muted">The backup contains your holdings. Keep it private. {message}</p>
      </section>

      <section className="card wide">
        <h2>Put this on your phone</h2>
        <ul className="small">
          <li>iPhone: open the website in Safari → Share → Add to Home Screen.</li>
          <li>Android: open it in Chrome → ⋮ menu → Add to Home screen.</li>
          <li>Holdings are saved per device. Use Export / Import to move them.</li>
        </ul>
      </section>
    </>
  );
}
