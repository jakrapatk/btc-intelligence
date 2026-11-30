/// <reference types="node" />
// Runs on GitHub's timer (see .github/workflows/notify.yml). Sends market information only:
// your holdings live in your browser and are never available here.
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import { analyse, type Analyses } from '../src/analytics/analyse';
import { analystTake } from '../src/analytics/analystTake';
import { buildView } from '../src/analytics/buildView';
import { splitClosed } from '../src/analytics/candles';
import { usd } from '../src/analytics/decision';
import { DEFAULT_WEIGHTS } from '../src/analytics/evidence';
import { TIMEFRAMES, type Candle } from '../src/analytics/types';
import { loadMarket, parseBinance, parseCoinbase } from '../src/data/candles';
import { emptyContext, loadContext } from '../src/data/contextFeeds';
import { getJson } from '../src/data/http';
import { rewrite } from '../src/notify/gemini';
import { detectFalls, shouldSend, tagsFor, type Sent } from '../src/notify/alerts';
import { activeDrawings, bangkok, formatReport } from '../src/notify/report';
import { alreadySent, dueSlot } from '../src/notify/schedule';
import { patternSvg, type Drawing } from '../src/viz/patternSvg';


const APP = 'https://jakrapatk.github.io/btc-intelligence/';
const topic = process.env.NTFY_TOPIC?.trim();

async function send(title: string, message: string, priority: number, tags: string[], click = APP) {
  if (!topic) {
    console.log(`NTFY_TOPIC is not set, so nothing was sent. Preview:\n${title}\n${message}`);
    return;
  }
  // The topic is private: never print it. Logs of a public repository are public.
  const res = await fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic, title, message, priority, tags, click }) });
  if (!res.ok) throw new Error(`ntfy refused the message: HTTP ${res.status}`);
  console.log(`Sent: ${title}`);
}

async function sendPicture(drawings: Drawing[]) {
  if (!drawings.length) return;
  const png = new Resvg(patternSvg(drawings), { fitTo: { mode: 'width', value: 900 }, font: { defaultFontFamily: 'DejaVu Sans' } }).render().asPng();
  if (!topic) {
    await writeFile('.notify/preview.png', png);
    console.log(`Picture of ${drawings.length} patterns (${Math.round(png.length / 1024)} KB) saved as a preview, not sent.`);
    return;
  }
  // Header values must be plain ASCII.
  const res = await fetch(`https://ntfy.sh/${topic}`, {
    method: 'PUT',
    headers: { Title: 'BTC patterns drawn', Filename: 'patterns.png', Click: `${APP}#patterns`, Priority: '2' },
    body: new Uint8Array(png),
  });
  if (!res.ok) throw new Error(`ntfy refused the picture: HTTP ${res.status}`);
  console.log('Sent: pattern picture');
}

/** Recent messages on the private channel: the memory of what was already sent. */
async function recent(): Promise<Sent[]> {
  const res = await fetch(`https://ntfy.sh/${topic}/json?poll=1&since=12h`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.text()).split('\n').filter(Boolean).map((line) => JSON.parse(line) as Sent);
}

/** The scheduled report still waiting to be sent, if any. */
async function pendingSlot(): Promise<string | null> {
  const slot = dueSlot(Date.now());
  if (!slot || !topic) return null;
  try {
    return alreadySent(slot, await recent()) ? null : slot;
  } catch {
    // Better to wait for the next run than to send the same report again and again.
    console.log('Could not read earlier messages; trying the report next run.');
    return null;
  }
}

async function report(slot?: string) {
  const market = await loadMarket();
  const context = emptyContext();
  await loadContext((key, value) => {
    context[key] = value as never;
  });
  // The browser reads macro data from the website; here it is the file just downloaded.
  try {
    const file = JSON.parse(await readFile('public/data/macro.json', 'utf8')) as { fetchedAt: number; series: Record<string, [string, number][]> };
    context.macro = {
      ...context.macro,
      error: undefined,
      asOf: file.fetchedAt,
      retrievedAt: Date.now(),
      data: Object.fromEntries(Object.entries(file.series).map(([k, v]) => [k, v.map(([d, x]) => ({ t: Date.parse(d), v: x }))])),
    };
  } catch {
    console.log('No macro snapshot; reporting without it.');
  }

  const now = Date.now();
  const analyses: Analyses = Object.fromEntries(TIMEFRAMES.map((tf) => [tf, analyse(splitClosed(market.candles[tf], tf, now).closed, tf)]));
  const hours = market.candles['1h'];
  const price = hours[hours.length - 1].c;
  const dayAgo = hours[hours.length - 25]?.c;
  const view = buildView({ analyses, monthly: market.candles['1M'], context, price, now, weights: DEFAULT_WEIGHTS, minCoverage: 0.6, previous: null });
  const take = analystTake(analyses, view, price);
  const key = process.env.GEMINI_API_KEY?.trim();
  const wording = key ? await rewrite(take, key) : null;
  console.log(key ? `AI wording ${wording ? 'used' : 'not used'}.` : 'GEMINI_API_KEY is not set; using rule wording.');
  const { title, message } = formatReport(view, analyses, price, dayAgo ? price / dayAgo - 1 : null, take, wording);
  await send(
    title,
    message,
    3,
    slot ? ['bar_chart', slot] : ['bar_chart'],
    `${APP}#patterns`,
  );
  await sendPicture(activeDrawings(analyses, price));
}

async function fiveMinute(): Promise<Candle[]> {
  try {
    return parseBinance(await getJson('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=5m&limit=300'));
  } catch {
    // Coinbase returns at most 300 candles: 25 hours of 5-minute data.
    return parseCoinbase(await getJson<number[][]>('https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=300'));
  }
}

async function check() {
  const candles = await fiveMinute();
  const now = Date.now();
  const price = candles[candles.length - 1].c;
  const falls = detectFalls(candles, now);
  if (!falls.length) {
    console.log('No unusual fall.');
    return;
  }
  let history: Sent[] = [];
  if (topic) {
    // Recent messages on the channel tell us what was already sent.
    try {
      history = await recent();
    } catch {
      console.log('Could not read earlier alerts; sending anyway.');
    }
  }
  for (const fall of falls.filter((f) => shouldSend(f, history, now))) {
    await send(
      `BTC falling: ${(fall.change * 100).toFixed(1)}% in ${fall.id}`,
      `Price ${usd(price)} at ${bangkok(now)}. Open the app and check support and your limits before acting. Do not trade on this alert alone.`,
      5,
      ['rotating_light', ...tagsFor(fall)],
    );
  }
}

const mode = process.argv[2];
if (mode === 'report') await report();
else if (mode === 'check') await check();
// Used by the workflow: is a report waiting? Then it also downloads macro data first.
else if (mode === 'due') {
  const slot = await pendingSlot();
  console.log(slot ? `Report due: ${slot}` : 'No report due.');
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `report=${slot ? 'yes' : 'no'}\n`);
}
// Every timed run: fall alerts first, then any report that has not gone out yet.
else if (mode === 'auto') {
  // A failed fall check must not also cost the report.
  try {
    await check();
  } catch (e) {
    console.log(`Fall check failed: ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  }
  const slot = await pendingSlot();
  if (slot) await report(slot);
  else console.log('No report due.');
}
else if (mode === 'test') await send('BTC Intelligence test', `Notifications work. Sent ${bangkok(Date.now())}.`, 3, ['white_check_mark']);
else throw new Error('use: report | check | test | due | auto');
