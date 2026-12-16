// Capture the intro camera orbit at several points, plus the hand-off frame.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5211;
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
  defaultViewport: { width: 1280, height: 720 },
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERR:', e.message));
  await page.goto(PAGE_URL, { waitUntil: 'load', timeout: 60000 });

  // The game auto-starts in main.ts and begins in the 'intro' phase (3 s of
  // in-game time; slower in real time under SwiftShader). Grab a shot at
  // several points while the phase is still 'intro'.
  let shots = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    const phase = await page.evaluate(() => window.__game.debugState().phase);
    if (phase !== 'intro') break;
    const p = Math.min(1, (Date.now() - t0) / 9000); // rough progress proxy
    if (p > shots * 0.25 + 0.03) {
      await page.screenshot({ path: `test/shots/intro-${shots}.png` });
      console.log(`intro shot ${shots} (p~${p.toFixed(2)})`);
      shots++;
      if (shots >= 4) break;
    }
    await wait(200);
  }
  // One shot right after the hand-off to the countdown.
  await wait(400);
  const phase = await page.evaluate(() => window.__game.debugState().phase);
  await page.screenshot({ path: 'test/shots/intro-handoff.png' });
  console.log(`handoff shot (phase=${phase})`);
} finally {
  await browser.close();
  server.kill();
}
