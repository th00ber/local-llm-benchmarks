/* Visual check v2: sun visibility, shadow strength, oil decal close-up. */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'http://localhost:4179/';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4179', '--strictPort'], { stdio: 'ignore', detached: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(URL)).ok) break; } catch {}
    await sleep(500);
  }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL, { waitUntil: 'networkidle' });
  await sleep(1500);

  // Sun view: camera at start looking toward the sun azimuth.
  await page.evaluate(() => {
    const g = window.__game;
    g.updateCamera = () => {};
    const p = g.path.positionAt(0);
    g.camera.position.set(p.x - 60, 5, p.z + 40);
    g.camera.lookAt(p.x + 0.575 * 1000, 0.19 * 1000 + 5, p.z - 0.805 * 1000);
    g.camera.updateProjectionMatrix();
  });
  await sleep(400);
  await page.screenshot({ path: 'fx2-sun.png' });

  // Car + shadows: side view of the car near the start line.
  await page.evaluate(() => {
    const g = window.__game;
    const idx = g.path.count - 40;
    const p = g.path.positionAt(idx);
    const t = g.path.tangentAt(idx);
    // Camera off to the side and slightly behind to see the cast shadow.
    g.camera.position.set(p.x - 14, 7, p.z - 12);
    g.camera.lookAt(p.x, 1, p.z);
    g.camera.updateProjectionMatrix();
  });
  await sleep(400);
  await page.screenshot({ path: 'fx2-car.png' });

  // Oil slick close-up + top-down view to check flatness.
  await page.evaluate(() => {
    const g = window.__game;
    const idx = g.path.indexAtFraction(0.30);
    const p = g.path.positionAt(idx);
    g.camera.position.set(p.x, 40, p.z + 6);
    g.camera.lookAt(p.x, 0, p.z);
    g.camera.updateProjectionMatrix();
  });
  await sleep(400);
  await page.screenshot({ path: 'fx2-oil-top.png' });

  await page.evaluate(() => {
    const g = window.__game;
    const idx = g.path.indexAtFraction(0.30) - 45;
    const p = g.path.positionAt(idx);
    const t = g.path.tangentAt(idx);
    g.camera.position.set(p.x - t.x * 16 + 8, 6, p.z - t.z * 16 + 8);
    g.camera.lookAt(p.x + t.x * 25, 0, p.z + t.z * 25);
    g.camera.updateProjectionMatrix();
  });
  await sleep(400);
  await page.screenshot({ path: 'fx2-oil.png' });

  await browser.close();
  console.log('errors:', errors.length ? errors : 'none');
} finally {
  try { spawn('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
}