// Takes Sunset Circuit GP's screenshots with headless Chromium (Playwright).
// Serves game/ on localhost, opens each staged scene (?shot=...), lets the
// world settle, and saves a JPEG per scene.
// Run: node shots.mjs  (from this directory)
// Output: screenshots/1-start.jpg ... 4-finish.jpg

import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, 'game');
const outDir = join(here, 'screenshots');
mkdirSync(outDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  const file = join(gameDir, path === '/' ? 'index.html' : path);
  if (!file.startsWith(gameDir) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found: ' + path);
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
console.log('serving game/ on port', port);

const SHOTS = [
  { mode: 'start', seed: 7, file: '1-start.jpg', waitMs: 2600 },
  { mode: 'race', seed: 7, file: '2-race.jpg', waitMs: 2500 },
  { mode: 'battle', seed: 3, file: '3-battle.jpg', waitMs: 2500 },
  { mode: 'finish', seed: 7, file: '4-finish.jpg', waitMs: 3000 },
];

const failedRequests = [];
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (msg) => {
  if (msg.type() === 'error') console.log('[console.error]', msg.text());
});
page.on('pageerror', (err) => console.log('[pageerror]', String(err).slice(0, 500)));
page.on('requestfailed', (req) => failedRequests.push(req.url()));
page.on('response', (res) => {
  if (res.status() >= 400) failedRequests.push(`${res.status()} ${res.url()}`);
});

for (const shot of SHOTS) {
  const url = `http://127.0.0.1:${port}/index.html?shot=${shot.mode}&seed=${shot.seed}`;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__racingReady === true, null, { timeout: 10000 });
  await page.waitForTimeout(shot.waitMs);
  const state = await page.evaluate(() => ({
    phase: window.__racing.phase,
    lap: window.__racing.lap,
    speedKmh: window.__racing.speedKmh,
    position: window.__racing.position,
    raceTime: Math.round(window.__racing.raceTime * 10) / 10,
  }));
  console.log(shot.mode, shot.seed, JSON.stringify(state));
  const dest = join(outDir, shot.file);
  await page.screenshot({ path: dest, type: 'jpeg', quality: 82 });
  const size = statSync(dest).size;
  console.log(' ', shot.file, size, 'bytes', size <= 262144 ? 'OK' : 'TOO BIG');
}

console.log('failed requests:', failedRequests.length ? failedRequests : 'none');
await browser.close();
server.close();
console.log('done');
