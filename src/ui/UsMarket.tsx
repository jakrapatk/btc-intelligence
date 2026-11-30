import { useState } from 'react';
import { nextUsOpen, usPhase } from '../analytics/usSession';
import { useTime } from './format';

const REFRESH_MS = 15 * 60_000;

/**
 * A TradingView widget, framed straight from TradingView's own address. Being another origin,
 * it cannot read anything this app stores (such as your portfolio), and none of its script runs here.
 */
function Widget({ name, options, height, title }: { name: string; options: object; height: number; title: string }) {
  const config = JSON.stringify({ ...options, colorTheme: 'dark', width: '100%', height });
  return (
    <iframe
      title={title}
      src={`https://www.tradingview-widget.com/embed-widget/${name}/?locale=en#${encodeURIComponent(config)}`}
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      style={{ width: '100%', height, border: 0, display: 'block' }}
    />
  );
}

const Credit = ({ what }: { what: string }) => (
  <p className="small muted">
    {what} by <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView</a>
  </p>
);

export default function UsMarket({ now }: { now: number }) {
  const time = useTime();
  const [manual, setManual] = useState(0);
  const phase = usPhase(now);
  const open = nextUsOpen(now);
  const left = Math.max(0, Math.round((open - now) / 60_000));
  // A new key every 15 minutes reloads the panels, so the headlines stay current while the page is open.
  const batch = `${Math.floor(now / REFRESH_MS)}-${manual}`;
  return (
    <>
      <section className="card wide">
        <h2>US market watch</h2>
        <div className="row small">
          <span className="muted">Right now</span>
          <span>{phase}</span>
        </div>
        <div className="row small">
          <span className="muted">Next opening bell</span>
          <span>
            {time(open)} (in {Math.floor(left / 60)}h {left % 60}m)
          </span>
        </div>
        <p className="small muted">
          Panels reload every 15 minutes while this page is open. US holidays are not accounted for. Stock prices may be delayed, and the index lines
          are CFD tracking quotes, not official index values. Headlines come from a free feed and can be hours old; check each time stamp. None of this counts in the evidence score. TradingView can see that you loaded these panels;
          it cannot see your portfolio.
        </p>
        <button onClick={() => setManual((n) => n + 1)}>Refresh now</button>
      </section>
      <div className="grid">
        <section className="card">
          <h2>S&amp;P 500 and Nasdaq 100</h2>
          <Widget
            key={batch}
            title="US index quotes"
            name="market-overview"
            height={420}
            options={{
              showChart: true,
              dateRange: '1D',
              showSymbolLogo: false,
              tabs: [
                {
                  title: 'US',
                  symbols: [
                    { s: 'FOREXCOM:SPXUSD', d: 'S&P 500' },
                    { s: 'FOREXCOM:NSXUSD', d: 'Nasdaq 100' },
                    { s: 'FOREXCOM:DJI', d: 'Dow 30' },
                  ],
                },
              ],
            }}
          />
          <Credit what="Market data" />
        </section>
        <section className="card">
          <h2>Market news</h2>
          <Widget key={batch} title="US market news" name="timeline" height={420} options={{ feedMode: 'all_symbols', displayMode: 'regular' }} />
          <Credit what="Headlines" />
        </section>
        <section className="card">
          <h2>US economic calendar</h2>
          <Widget key={batch} title="US economic calendar" name="events" height={420} options={{ countryFilter: 'us', importanceFilter: '0,1' }} />
          <Credit what="Calendar" />
        </section>
      </div>
    </>
  );
}
