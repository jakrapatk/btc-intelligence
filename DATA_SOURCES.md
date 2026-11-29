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
| Macro | `fred.stlouisfed.org/graph/fredgraph.csv` | no | **no** (no CORS) | daily in CI | Snapshot written to `data/macro.json`. Not tested from GitHub's servers until the first workflow run |

FRED series (US government sources only): WALCL, WTREGEN (millions), RRPONTSYD (billions), M2SL, DGS10, DFII10, CPIAUCSL, DTWEXBGS. This product uses FRED data but is not endorsed or certified by the Federal Reserve Bank of St. Louis. Third-party series such as S&P 500 and VIX are left out for licensing reasons.

## Stored with every optional feed

Source, unit, time of newest observation, retrieval time and a maximum age. Stale or missing inputs are shown as such and excluded from scores. The macro snapshot's age is measured from when it was fetched; individual series publish with their own delays (dates are shown on the Intel screen) and are revised later.

## Not available

SOPR, NUPL, liquidation heatmaps, ETF flows, options skew, global M2, equity and volatility indices. They are not estimated. Realized price is shown only as a labelled proxy (price ÷ MVRV).
