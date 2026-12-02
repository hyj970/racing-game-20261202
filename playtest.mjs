// Interactive play-test for Sunset Circuit GP: title -> Enter -> countdown ->
// racing, confirm the car moves and the speed changes, autodrive a full lap
// and confirm the lap counter increments, then teleport to lap 3 and confirm
// the finish screen. Zero console errors / failed requests expected.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, 'game');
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
    res.writeHead(404); res.end('nf'); return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const errors = [];
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('requestfailed', (req) => errors.push('reqfail: ' + req.url()));
page.on('response', (res) => { if (res.status() >= 400) errors.push(`http ${res.status()}: ${res.url()}`); });

const state = () => page.evaluate(() => ({
  phase: window.__racing.phase,
  lap: window.__racing.lap,
  speedKmh: window.__racing.speedKmh,
  position: window.__racing.position,
  raceTime: Math.round(window.__racing.raceTime * 10) / 10,
  bestLap: window.__racing.bestLap,
  offTrack: window.__racing.offTrack,
  x: Math.round(window.__racing.playerX),
  y: Math.round(window.__racing.playerY),
}));

// 1. Title screen loads.
await page.goto(`http://127.0.0.1:${port}/index.html?seed=7`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__racingReady === true, null, { timeout: 10000 });
console.log('title:', JSON.stringify(await state()));

// 2. Enter starts the countdown, then racing.
await page.keyboard.press('Enter');
await page.waitForTimeout(500);
console.log('countdown:', JSON.stringify(await state()));
await page.waitForFunction(() => window.__racing.phase === 'racing', null, { timeout: 10000 });
console.log('racing:', JSON.stringify(await state()));

// 3. Drive manually for a few seconds: car must move and speed must rise.
const before = await state();
await page.keyboard.down('ArrowUp');
await page.waitForTimeout(2500);
await page.keyboard.up('ArrowUp');
const afterDrive = await state();
console.log('after manual drive:', JSON.stringify(afterDrive),
  'moved:', Math.hypot(afterDrive.x - before.x, afterDrive.y - before.y).toFixed(0), 'px',
  'speed rose:', afterDrive.speedKmh > 20 ? 'YES' : 'NO');

// 4. Autodrive the rest of lap 1 and confirm the lap counter increments.
await page.evaluate(() => window.__racing.setAutodrive(true));
let lapTwo = false;
for (let i = 0; i < 40; i += 1) {
  await page.waitForTimeout(3000);
  const s = await state();
  if (s.lap >= 2) { lapTwo = true; console.log('lap 2 reached after ~' + (i + 1) * 3 + 's autodrive:', JSON.stringify(s)); break; }
}
if (!lapTwo) console.log('WARNING: lap 2 not reached after 120s autodrive:', JSON.stringify(await state()));

// 5. Teleport to lap 3 near the finish and confirm the finish screen fires.
await page.evaluate(() => {
  window.__racing.setAutodrive(true);
  window.__racing.teleportTo(0.97, 3);
});
await page.waitForFunction(() => window.__racing.phase === 'finished', null, { timeout: 30000 });
console.log('finished:', JSON.stringify(await state()));

// 6. Restart with R returns to countdown.
await page.keyboard.press('KeyR');
await page.waitForTimeout(400);
console.log('after R:', JSON.stringify(await state()));

console.log('errors:', errors.length ? errors : 'none');
await browser.close();
server.close();
