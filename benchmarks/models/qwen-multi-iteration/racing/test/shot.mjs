// Quick visual check: boot the game, let the car drive a bit, screenshot.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5203;
const PAGE_URL = `http://localhost:${PORT}/`;
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

mkdirSync(new URL('./shots', import.meta.url), { recursive: true });

const server = spawn(
  process.execPath,
  [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), '--port', String(PORT), '--strictPort'],
  { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
);
let serverUp = false;
server.stdout.on('data', (d) => {
  if (String(d).includes('ready in') || String(d).includes('Local:')) serverUp = true;
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 100 && !serverUp; i++) await sleep(100);

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=swiftshader', '--window-size=1280,800'],
  defaultViewport: { width: 1280, height: 800 },
});
try {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERR:', m.text()); });
  page.on('pageerror', (e) => console.log('PAGE ERR:', e.message));
  // 'load' is more reliable than networkidle under SwiftShader; retry once.
  try {
    await page.goto(PAGE_URL, { waitUntil: 'load', timeout: 60000 });
  } catch {
    await page.goto(PAGE_URL, { waitUntil: 'load', timeout: 60000 });
  }
  await sleep(1500);
  await page.screenshot({ path: 'test/shots/visual-countdown.png' });

  // Wait for countdown to end, then drive with the bot hints.
  await sleep(3500);
  const held = { w: false, a: false, d: false };
  const setKey = async (code, down) => {
    if (down) await page.keyboard.down(code);
    else await page.keyboard.up(code);
  };
  const drive = async (ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const { steer, speed, target } = await page.evaluate(() => ({
        steer: window.__steerHint(),
        speed: window.__game.debugState().speed,
        target: window.__speedHint(),
      }));
      const wantW = speed < target - 1;
      const wantA = steer > 0.15;
      const wantD = steer < -0.15;
      if (wantW !== held.w) { await setKey('KeyW', wantW); held.w = wantW; }
      if (wantA !== held.a) { await setKey('KeyA', wantA); held.a = wantA; }
      if (wantD !== held.d) { await setKey('KeyD', wantD); held.d = wantD; }
      await sleep(200);
    }
  };
  await drive(5000);
  await page.screenshot({ path: 'test/shots/visual-driving.png' });
  await drive(10000);
  await page.screenshot({ path: 'test/shots/visual-corner.png' });
  for (const k of ['KeyW', 'KeyA', 'KeyD']) await page.keyboard.up(k).catch(() => {});

  console.log('Screenshots saved to test/shots/visual-*.png');
} finally {
  await browser.close();
  server.kill();
}
