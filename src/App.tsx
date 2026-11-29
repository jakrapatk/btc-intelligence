import { useCallback, useEffect, useMemo, useState } from 'react';
import { analyse, type Analyses } from './analytics/analyse';
import { splitClosed } from './analytics/candles';
import { isFresh, type Context } from './analytics/context';
import { cycleStats } from './analytics/cycle';
import { briefing, lenses, scenarios, snapshot, stance, whatChanged, type Snapshot } from './analytics/decision';
import { collectSignals, composite } from './analytics/evidence';
import { findZones } from './analytics/levels';
import { monitorReversal } from './analytics/reversal';
import { TIMEFRAMES, type Candle, type Timeframe } from './analytics/types';
import { isStale, loadMarket, streamBinance, upsert, VENUE_LABEL, type Market } from './data/candles';
import { emptyContext, loadContext } from './data/contextFeeds';
import { load, save } from './data/storage';
import ChartPage from './ui/ChartPage';
import { BangkokContext, num, pct, tone } from './ui/format';
import Intelligence from './ui/Intelligence';
import Overview from './ui/Overview';
import Planner from './ui/Planner';
import { sanitizePortfolio, sanitizeSettings, type Settings } from './ui/settings';
import SettingsPage from './ui/SettingsPage';

const PAGES = ['Overview', 'Chart', 'Intel', 'Planner', 'Settings'] as const;
type Page = (typeof PAGES)[number];

const GAPS = ['SOPR, NUPL, liquidation heatmaps, ETF flows, options skew and global M2: no permitted free source, so not shown.'];

export default function App() {
  const [page, setPage] = useState<Page>('Overview');
  const [market, setMarket] = useState<Market | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [context, setContext] = useState<Context>(emptyContext);
  const [settings, setSettings] = useState<Settings>(() => sanitizeSettings(load('settings', null)));
  const [portfolio, setPortfolio] = useState(() => sanitizePortfolio(load('portfolio', null)));
  const [now, setNow] = useState(() => Date.now());
  const [previous] = useState(() => load<Snapshot | null>('snapshot', null));

  useEffect(() => save('settings', settings), [settings]);
  useEffect(() => save('portfolio', portfolio), [portfolio]);

  const refresh = useCallback(() => {
    loadMarket()
      .then((m) => {
        setMarket(m);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
    void loadContext((key, value) => setContext((c) => ({ ...c, [key]: value })));
  }, []);

  useEffect(() => {
    refresh();
    const clock = setInterval(() => setNow(Date.now()), 30_000);
    const reload = setInterval(refresh, 5 * 60_000);
    // Phones suspend background tabs, so reload when the app comes back to the front.
    const wake = () => {
      if (document.visibilityState === 'visible') {
        setNow(Date.now());
        refresh();
      }
    };
    document.addEventListener('visibilitychange', wake);
    return () => {
      clearInterval(clock);
      clearInterval(reload);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [refresh]);

  const venue = market?.venue;
  useEffect(() => {
    if (venue !== 'binance') return;
    // Coalesce ticks so analysis and chart don't redraw many times a second.
    const pending = new Map<Timeframe, Candle>();
    const flush = setInterval(() => {
      if (!pending.size) return;
      const batch = [...pending];
      pending.clear();
      setNow(Date.now());
      setMarket((m) => {
        if (!m || m.venue !== 'binance') return m;
        const candles = { ...m.candles };
        for (const [tf, c] of batch) candles[tf] = upsert(candles[tf], c);
        return { ...m, candles, fromCache: false, retrievedAt: Date.now() };
      });
    }, 2000);
    const stop = streamBinance(
      (tf, c) => {
        // Never lose a candle's final values when the next one arrives in the same batch.
        const held = pending.get(tf);
        if (held && held.t !== c.t) setMarket((m) => (m ? { ...m, candles: { ...m.candles, [tf]: upsert(m.candles[tf], held) } } : m));
        pending.set(tf, c);
      },
      setStreaming,
    );
    return () => {
      clearInterval(flush);
      stop();
      setStreaming(false);
    };
  }, [venue]);

  // Analysis only changes when a candle closes, not on every live tick.
  const closedKey = market
    ? TIMEFRAMES.map((tf) => {
        const closed = splitClosed(market.candles[tf], tf, now).closed;
        return `${closed.length}:${closed[closed.length - 1]?.t}`;
      }).join('|') + market.venue
    : '';
  const analyses = useMemo<Analyses>(() => {
    if (!market) return {};
    const t = Date.now();
    return Object.fromEntries(
      TIMEFRAMES.map((tf) => [tf, analyse(splitClosed(market.candles[tf], tf, t).closed, tf, settings.pattern)]),
    );
    // closedKey stands in for the candle arrays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closedKey, settings.pattern]);

  const hourly = market?.candles['1h'] ?? [];
  const price = hourly[hourly.length - 1]?.c ?? 0;
  const dayAgo = hourly[hourly.length - 25]?.c;

  const view = useMemo(() => {
    if (!market || !price) return null;
    const closedOnly = (tf: Timeframe) => analyses[tf]?.candles ?? [];
    const cycle = cycleStats(market.candles['1M'], closedOnly('1w'), price);
    const rev = monitorReversal(analyses);
    const zones = findZones(analyses, price);
    const signals = collectSignals(analyses, context, cycle, now);
    const comp = composite(signals, settings.weights, settings.minCoverage);
    const mvrv = isFresh(context.mvrv, now) ? context.mvrv.data![context.mvrv.data!.length - 1].v : null;
    const ls = lenses(analyses, rev, cycle, mvrv);
    const st = stance(analyses, rev, ls);
    const gaps = [
      ...Object.entries(context)
        .filter(([, s]) => !isFresh(s, now))
        .map(([key, s]) => `${s.source} (${key}): ${s.data ? 'stale, excluded' : 'unavailable'}`),
      ...GAPS,
    ];
    const snap = snapshot(analyses, rev, st, price, now);
    const brief = briefing({ a: analyses, rev, st, zones, signals, comp, changes: whatChanged(previous, snap), gaps });
    return { cycle, rev, zones, signals, comp, lenses: ls, stance: st, brief, snap, scenarios: scenarios(rev, zones, price) };
  }, [market, analyses, context, price, now, settings, previous]);

  // Remember this visit once, after the optional feeds have had time to arrive.
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (saved || !view) return;
    const timer = setTimeout(() => {
      save('snapshot', view.snap);
      setSaved(true);
    }, 10_000);
    return () => clearTimeout(timer);
  }, [view, saved]);

  const stale = market ? market.fromCache || isStale(market.candles['1h'], '1h', now) || now - market.retrievedAt > 15 * 60_000 : false;

  return (
    <BangkokContext.Provider value={settings.bangkok}>
      <header>
        <strong>₿ Intelligence</strong>
        {price > 0 && (
          <span>
            <span className="price">{num(price)}</span>{' '}
            {dayAgo && <span className={tone(price - dayAgo)}>{pct(price / dayAgo - 1)} 24h</span>}
          </span>
        )}
        {market && (
          <span className="muted small">
            {VENUE_LABEL[market.venue]} · {stale ? 'STALE' : streaming ? '● live' : 'polled'}
          </span>
        )}
        <nav>
          {PAGES.map((p) => (
            <button key={p} aria-current={page === p ? 'page' : undefined} onClick={() => setPage(p)}>
              {p}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {stale && market && (
          <div className="banner">
            Data is out of date (downloaded {new Date(market.retrievedAt).toLocaleString()}). Do not act on it.{' '}
            <button onClick={refresh}>Retry</button>
          </div>
        )}
        {error && !market && (
          <div className="banner">
            Could not load market data: {error}. Check your connection. <button onClick={refresh}>Retry</button>
          </div>
        )}
        {!market || !view ? (
          !error && <p className="muted">Loading live market data…</p>
        ) : page === 'Overview' ? (
          <Overview analyses={analyses} view={view} price={price} />
        ) : page === 'Chart' ? (
          <ChartPage analyses={analyses} market={market} zones={view.zones} />
        ) : page === 'Intel' ? (
          <Intelligence analyses={analyses} view={view} context={context} market={market} now={now} />
        ) : page === 'Planner' ? (
          <Planner portfolio={portfolio} onChange={setPortfolio} context={context} view={view} price={price} fxOverride={settings.fxOverride} now={now} />
        ) : (
          <SettingsPage
            analyses={analyses}
            market={market}
            context={context}
            now={now}
            settings={settings}
            portfolio={portfolio}
            onSettings={setSettings}
            onPortfolio={setPortfolio}
          />
        )}
      </main>
      <footer>
        Research and decision support, not financial advice. No orders are placed. Monitoring happens only while this page is open.
        <br />
        Charts by <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView Lightweight Charts™</a>
      </footer>
    </BangkokContext.Provider>
  );
}
