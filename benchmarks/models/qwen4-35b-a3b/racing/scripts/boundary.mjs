/* Verify the car can never leave the barrier corridor, even driving straight into a wall. */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'http://localhost:4175/';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4175', '--strictPort'], { stdio: 'ignore', detached: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(URL)).ok) break; } catch {}
    await sleep(500);
  }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await sleep(1000);

  // Track max lateral deviation while holding W with random steering wiggles.
  await page.evaluate(() => {
    window.__maxLat = 0;
    const g = window.__game;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.__probe = setInterval(() => {
      const cs = g.carState;
      const near = g.path.nearest({ x: cs.x, z: cs.z }, g.lastProgressIndex);
      if (Math.abs(near.lateral) > window.__maxLat) window.__maxLat = Math.abs(near.lateral);
    }, 30);
    let flip = true;
    window.__wiggle = setInterval(() => {
      window.dispatchEvent(new KeyboardEvent(flip ? 'keydown' : 'keyup', { code: 'KeyA' }));
      window.dispatchEvent(new KeyboardEvent(flip ? 'keyup' : 'keydown', { code: 'KeyD' }));
      flip = !flip;
    }, 350);
  });
  await sleep(20000);
  const maxLat = await page.evaluate(() => window.__maxLat);
  console.log(`max |lateral| observed: ${maxLat.toFixed(2)} (barrier at 8.6, car clamp limit 7.25)`);
  console.log(maxLat <= 7.4 ? 'BOUNDARY OK ✔' : 'CAR ESCAPED THE TRACK ✘');
  if (maxLat > 7.4) process.exitCode = 1;
  await browser.close();
} finally {
  try { spawn('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
}