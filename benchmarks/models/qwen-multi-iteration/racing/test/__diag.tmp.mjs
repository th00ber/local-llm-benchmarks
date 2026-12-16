// Diagnostic: does in-game time advance under long-drive conditions?
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5213;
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

  // Reproduce long-drive conditions: small viewport + throttle held.
  await page.setViewport({ width: 640, height: 360 });
  await page.keyboard.down('ArrowUp');

  const t0 = Date.now();
  for (let i = 0; i < 15; i++) {
    const s = await page.evaluate(() => {
      const g = window.__game;
      const st = g.debugState();
      return { phase: st.phase, elapsed: st.elapsed, speed: st.speed, x: st.x, z: st.z };
    });
    const rt = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`t_real=${rt}s phase=${s.phase} elapsed=${s.elapsed.toFixed(2)} speed=${s.speed.toFixed(1)} pos=(${s.x.toFixed(1)},${s.z.toFixed(1)})`);
    await wait(2000);
  }
  await page.keyboard.up('ArrowUp');
} finally {
  await browser.close();
  server.kill();
}
