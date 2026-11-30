// Downloads public-domain US government series from FRED's keyless CSV export and
// writes public/data/macro.json. Runs in CI (and optionally on your machine).
import { mkdir, writeFile } from 'node:fs/promises';

const SERIES = ['WALCL', 'WTREGEN', 'RRPONTSYD', 'M2SL', 'DGS10', 'DFII10', 'CPIAUCSL', 'DTWEXBGS', 'DCOILBRENTEU'];
const start = new Date(Date.now() - 3 * 365 * 86_400_000).toISOString().slice(0, 10);
const series = {};

for (const id of SERIES) {
  try {
    const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${start}`, {
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = (await res.text())
      .trim()
      .split('\n')
      .slice(1)
      .map((line) => line.split(','))
      .filter(([date, value]) => date >= start && value && value.trim() !== '.')
      .map(([date, value]) => [date, Number(value)])
      .filter(([, value]) => Number.isFinite(value));
    if (!rows.length) throw new Error('no rows');
    series[id] = rows;
    console.log(`${id}: ${rows.length} rows, latest ${rows.at(-1)[0]}`);
  } catch (error) {
    // A missing series is reported as unavailable in the app; it is never invented.
    console.warn(`${id}: skipped (${error.message})`);
  }
}

if (Object.keys(series).length) {
  await mkdir('public/data', { recursive: true });
  await writeFile('public/data/macro.json', JSON.stringify({ fetchedAt: Date.now(), series }));
  console.log('wrote public/data/macro.json');
} else {
  console.warn('No macro data fetched; the app will show macro as unavailable.');
}
