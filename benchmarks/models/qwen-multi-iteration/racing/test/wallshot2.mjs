// Clean continuous-scrape capture: find a straight section, place the car on
// the barrier line moving along it, hold throttle → steady spark jet.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5207;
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
  for (let i = 0; i < 60; i++) {
    const phase = await page.evaluate(() => window.__game.debugState().phase);
    if (phase === 'racing') break;
    await wait(500);
  }

  // Find the straightest section and teleport onto its barrier, moving along it.
  const info = await page.evaluate(() => {
    const g = window.__game;
    const t = g.track;
    const n = t.samples.length;
    let bestIdx = 0, bestScore = Infinity;
    for (let i = 20; i < n - 20; i += 4) {
      // score = total heading change over a ±15-sample window
      let score = 0;
      for (let k = i - 15; k < i + 15; k++) {
        const a = t.tangents[k], b = t.tangents[(k + 1) % n];
        score += Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z));
      }
      if (score < bestScore) { bestScore = score; bestIdx = i; }
    }
    const idx = bestIdx;
    const p = t.samples[idx];
    const nrm = t.normals[idx];
    const tan = t.tangents[idx];
    // Drive along the barrier at offset +7.1, heading with the tangent.
    // Start just outside the clamp line so contact is triggered immediately
    // and stays pinned on a straight section.
    g.car.x = p.x + nrm.x * 7.12;
    g.car.z = p.z + nrm.z * 7.12;
    g.car.heading = Math.atan2(tan.x, tan.z);
    const v = 26;
    g.car.vx = tan.x * v;
    g.car.vz = tan.z * v;
    return { idx, score: bestScore };
  });
  console.log('straightest section at sample', info.idx, 'score', info.score.toFixed(3));

  await page.keyboard.down('KeyW'); // hold throttle → steady scrape along the barrier
  for (let i = 1; i <= 4; i++) {
    await wait(350);
    const s = await page.evaluate(() => window.__game.debugState());
    console.log(`scrape t=${i}: speed=${s.speed.toFixed(1)} off=${s.offset.toFixed(2)} prog=${s.progress.toFixed(1)}`);
    await page.screenshot({ path: `test/shots/wall-scrapeline${i}.png` });
  }
  await page.keyboard.up('KeyW').catch(() => {});
  console.log('Saved test/shots/wall-scrapeline*.png');
} finally {
  await browser.close();
  server.kill();
}
