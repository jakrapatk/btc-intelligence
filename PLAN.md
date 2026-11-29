# Plan and status

## Done
- P0: live candles with fallback, five timeframes, indicators, structure, divergences, walk-forward pattern scanner, support/resistance, reversal stages, local portfolio, tests
- P1: macro snapshot, sentiment, derivatives, on-chain basics, composite evidence, simple backtest, CI/Pages workflow, Firebase config
- Phone layout and home-screen icon

## Deferred
- Patterns: rounding bottoms/tops, cup and handle, Elliott Wave, Wyckoff, manual anchors
- Indicators: Ichimoku, Supertrend, full volume-profile panel (only volume nodes are used)
- Backtest: parameter walk-forward, longer history from the Binance archive, drawn signal history
- Macro: lead/lag analysis (needs point-in-time vintages)
- ETF flows and more on-chain metrics (no permitted free source found)
- Offline mode (service worker), optional local AI (Ollama)
- Exchange-rate and CoinGecko BTC/THB cross-check

## Known limits
- Evidence weights and pattern thresholds are not validated out of sample
- Pattern detection looks at the latest 60 pivot points per timeframe
- Reversal, stance and risk rules are heuristics
- Staged and breakout strategies assume a straight-line price path
