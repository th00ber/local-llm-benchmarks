// Capture wall-collision FX: head-on impact burst + continuous scrape sparks,
// and verify the car slides along the barrier instead of stopping dead.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5206;
const PAGE_URL = `http://localhost:${PORT}/`;
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn(
  process.execPath,
  [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), '--port', String(PORT), '--strictPort'],
  { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
);
let serverUp = false;
server.stdout.on('data', (d) => {
  if (String(d).includes('ready in') || String(d).includes('Local:')) serverUp = true;
});
for (let i = 0; i < 100 && !serverUp; i++) await wait(100);

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=swiftshader'],
  defaultViewport: { width: 1280, height: 800 },
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERR:', e.message));
  try {
    await page.goto(PAGE_URL, { waitUntil: 'load', timeout: 60000 });
  } catch {
    await page.goto(PAGE_URL, { waitUntil: 'load', timeout: 60000 });
  }
  // Wait for the race to start.
  for (let i = 0; i < 60; i++) {
    const phase = await page.evaluate(() => window.__game.debugState().phase);
    if (phase === 'racing') break;
    await wait(500);
  }

  // Teleport: near the right barrier on a straight, heading straight into it at speed.
  await page.evaluate(() => {
    const g = window.__game;
    const t = g.track;
    const idx = t.indexAt(120);
    const p = t.samples[idx];
    const nrm = t.normals[idx]; // points left of travel
    const off = -6.3; // right side, close to the barrier (clamp at 7.1)
    g.car.x = p.x + nrm.x * off;
    g.car.z = p.z + nrm.z * off;
    const hx = -nrm.x, hz = -nrm.z; // straight into the right wall
    g.car.heading = Math.atan2(hx, hz);
    const v = 30;
    g.car.vx = hx * v;
    g.car.vz = hz * v;
  });

  await page.keyboard.down('KeyW'); // hold throttle: should slide along the wall after impact

  // Impact happens within a frame or two — grab a quick series for the burst.
  for (let i = 1; i <= 3; i++) {
    await wait(250);
    const s = await page.evaluate(() => window.__game.debugState());
    console.log(`impact t=${i}: speed=${s.speed.toFixed(1)} off=${s.offset.toFixed(2)}`);
    await page.screenshot({ path: `test/shots/wall-impact${i}.png` });
  }

  // Keep holding throttle: the car should be sliding along the barrier now.
  for (let i = 1; i <= 3; i++) {
    await wait(400);
    const s = await page.evaluate(() => window.__game.debugState());
    console.log(`scrape t=${i}: speed=${s.speed.toFixed(1)} off=${s.offset.toFixed(2)}`);
    await page.screenshot({ path: `test/shots/wall-scrape${i}.png` });
  }

  await page.keyboard.up('KeyW').catch(() => {});
  console.log('Wall screenshots saved to test/shots/wall-impact*.png / wall-scrape*.png');
} finally {
  await browser.close();
  server.kill();
}
