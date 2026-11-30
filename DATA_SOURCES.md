# Data sources

Endpoints were tested on 2026-11-29 from a Mac in the developer's location (HTTP 200; browser access headers present unless noted). Availability, limits, regional access and terms can change. Check each provider's terms before any use beyond personal research.

| Data | Endpoint | Key | Browser | Refresh | Notes |
|---|---|---|---|---|---|
| Candles | `data-api.binance.vision/api/v3/klines` BTCUSDT | no | yes | 5 min + live stream | Primary. Quote is USDT, not USD. 1000 bars per timeframe; history starts Aug 2017 |
| Live candles | `wss://data-stream.binance.vision` | no | yes | live | |
| Candle fallback | `api.exchange.coinbase.com/products/BTC-USD/candles` | no | yes | 5 min | 300 per request; 4H, 1W, 1M are aggregated. Shorter history. Venues are never mixed |
| USD spot (planner) | `api.exchange.coinbase.com/products/BTC-USD/ticker` | no | yes | 5 min | |
| USD/THB | `api.frankfurter.dev/v1/latest` | no | yes | 6 h | ECB daily reference, not a tradable rate |
| Fear & Greed | `api.alternative.me/fng` | no | yes | 1 h | Attribution required |
| Funding, premium | `fapi.binance.com/fapi/v1` | no | yes | up to 1 h | Blocked in some countries |
| Open interest | `fapi.binance.com/futures/data/openInterestHist` | no | yes | 1 h | Only about 30 days of history |
| MVRV, active addresses | `community-api.coinmetrics.io` | no | yes | 6 h | Community data, non-commercial licence (CC BY-NC 4.0) |
| Hash rate | `mempool.space/api/v1/mining/hashrate/1y` | no | yes | 6 h | |
| Stablecoin supply | `stablecoins.llama.fi/stablecoincharts/all` | no | yes | 6 h | Large download |
| Dominance, market cap | `api.coingecko.com/api/v3/global` | no | yes | 1 h | Keyless access is tightly rate limited |
| Macro | `fred.stlouisfed.org/graph/fredgraph.csv` | no | **no** (no CORS) | daily in CI | Snapshot written to `data/macro.json`. Confirmed working from GitHub Actions on 2026-11-29 |

FRED series (US government sources only): WALCL, WTREGEN (millions), RRPONTSYD (billions), M2SL, DGS10, DFII10, CPIAUCSL, DTWEXBGS, DCOILBRENTEU (Brent, from the US EIA). This product uses FRED data but is not endorsed or certified by the Federal Reserve Bank of St. Louis. Third-party series such as S&P 500 and VIX are left out for licensing reasons.

## US market watch (Intel page, display only)

Free TradingView embeddable widgets (market overview, top stories, economic calendar), framed from `www.tradingview-widget.com` with TradingView attribution. No data is downloaded, stored or republished by this project, and none of it enters scoring or phone reports. Index lines are CFD quotes (FOREXCOM:SPXUSD, NSXUSD, DJI), not official index values. Headlines can be hours old. The widgets' licence terms are TradingView's; their docs describe them as free to embed with attribution. The frames are another origin, so they cannot read app storage; TradingView does see the visit (page, widget, IP).

## What's moving (Intel page)

Fixed rules (`src/analytics/movers.ts`) set bitcoin's 7- or 30-day change beside ether (Binance ETHUSDT daily closes), FRED yields, dollar and Brent, and DefiLlama stablecoin supply. Rules of thumb, not tested for explanatory power, and never a claim of cause.

## Stored with every optional feed

Source, unit, time of newest observation, retrieval time and a maximum age. Stale or missing inputs are shown as such and excluded from scores. The macro snapshot's age is measured from when it was fetched; individual series publish with their own delays (dates are shown on the Intel screen) and are revised later.

## Not available

SOPR, NUPL, liquidation heatmaps, ETF flows, options skew, global M2, equity and volatility indices. They are not estimated. Realized price is shown only as a labelled proxy (price ÷ MVRV).
