# BTC Intelligence

A free Bitcoin research and decision-support web app for spot investors. It runs entirely in your browser: no server, no paid API, no keys, no trading.

> Not financial advice. Rules and weights are untested defaults. It never places orders and only watches the market while it is open.

## Use it on your phone

Open your published website, then:

- **iPhone:** Safari → Share → *Add to Home Screen*
- **Android:** Chrome → ⋮ → *Add to Home screen*

Holdings you type are saved only in that browser. Use **Settings → Export backup / Import backup** to move them between devices.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
```

```bash
npm run fetch:macro
```

```bash
npm run dev
```

Open the address it prints (normally http://localhost:5173). `fetch:macro` is optional; without it the macro section shows as unavailable.

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run lint` | Code checks |
| `npm run build` | Static website in `dist/` |
| `npm run preview` | Serve the built website locally |

## Publish (GitHub Pages)

Every push to `main` runs tests, builds and publishes (`.github/workflows/deploy.yml`). It also rebuilds daily to refresh macro data.

One-time setup for a new copy: repository **Settings → Pages → Build and deployment → Source: GitHub Actions**. Free Pages requires a public repository.

GitHub pauses scheduled workflows in repositories with no activity for 60 days. If macro data shows as stale, open the **Actions** tab and re-enable or run the workflow.

### Optional: Firebase Hosting instead

Not set up or tested here. On the free Spark plan (do not upgrade to Blaze): `npm run build`, then `npx firebase-tools login`, `npx firebase-tools use --add`, `npx firebase-tools deploy --only hosting`.

## What is inside

| Screen | Contents |
|---|---|
| Overview | Conditional stance, market state, evidence score and coverage, reversal stages, zones, briefing, scenarios  Switch to **Short term** for a 15M/1H view (also changes the Chart screen). |
| Chart | 15M/1H/4H/1D/1W/1M candles, indicators, divergences, pattern scanner, support and resistance |
| Intel | US market watch (index quotes, headlines, economic calendar) and technical, macro, derivatives, on-chain, sentiment and cycle evidence with freshness |
| Planner | THB/USD holdings, four buying strategies, stress tests |
| Settings | Backtest, pattern history, data health, parameters, backup |

Code: `src/analytics` (pure calculations), `src/data` (data sources), `src/ui` (screens), `tests`.

## Privacy

No analytics, accounts or uploads. Your browser requests public market data directly from the providers in [DATA_SOURCES.md](DATA_SOURCES.md), who can see your IP address as with any website. Never commit a backup file or secrets.

## Credits

Charts: [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) (Apache 2.0; attribution shown in the app). Data providers are listed in DATA_SOURCES.md.

## Phone reports and falling-price alerts

`.github/workflows/notify.yml` sends messages through the free [ntfy](https://ntfy.sh) app, even when your computer is off.

- **Reports:** about 08:00, 12:00, 15:00, 18:00 and 20:00 Bangkok time. If GitHub misses one, the next timed run sends it (once), up to 3 hours late. Times are in `src/notify/schedule.ts`.
- **Short term:** each report includes a 15M/1H reading with the time of its data. It ages quickly.
- **Alerts:** price down 2% over 1 hour or 4% over 24 hours, checked about every 15 minutes, day and night. Change the numbers in `src/notify/alerts.ts`.

Each report also sends a picture of up to six active patterns, and tapping it opens the drawn patterns in the app. ntfy.sh deletes attached pictures after a few hours.

Setup:

1. Create a private channel name and save it as a repository secret (needs the GitHub CLI):

   ```bash
   T="btc-$(openssl rand -hex 12)"; gh secret set NTFY_TOPIC -b "$T" -R OWNER/REPO && echo "Subscribe in the ntfy app to: $T"
   ```

2. Install the **ntfy** app, tap **+**, and subscribe to that name.
3. Test: **Actions → Phone reports and alerts → Run workflow → test**.

Limits: GitHub timers are often late and can be skipped, so this is an early warning and not a stop-loss. GitHub pauses timers after 60 days without repository activity. Anyone who learns the channel name can read and post to it, so keep it private. Messages contain market data only, using default settings. Some sources may be unavailable from GitHub's servers, so a report's evidence score can differ from the app's.

## Analyst take and optional AI wording

The Overview and each report start with a rule-based reading (`src/analytics/analystTake.ts`). No AI is needed.

Optionally, Google Gemini's free tier can add a plain-English version below the rule reading in **phone reports only** (the public website cannot hold a secret key). Price levels always come from the rules. The wording is left out if it adds numbers, forecasts or advice, or if Gemini fails. That check cannot catch every error.

1. Create a key at https://aistudio.google.com/apikey.
2. Save it as a repository secret. This prompts for the key without showing it:

   ```bash
   gh secret set GEMINI_API_KEY -R OWNER/REPO
   ```

To turn AI off again: `gh secret delete GEMINI_API_KEY -R OWNER/REPO`. Google says free-tier content may be used to improve its products; only market notes are sent, never holdings.
