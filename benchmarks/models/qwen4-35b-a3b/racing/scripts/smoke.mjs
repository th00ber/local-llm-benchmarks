/* Browser smoke test: loads the built game, drives it, checks HUD & errors. */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'http://localhost:4173/';

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4173', '--strictPort'], {
  stdio: 'ignore',
  detached: true,
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await sleep(500);
  }
  throw new Error('server did not start');
}

const errors = [];
try {
  await waitForServer(URL);
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await sleep(2500);

  const title = await page.textContent('#game-title');
  const lap0 = await page.textContent('#hud-lap');
  const speed0 = await page.textContent('#hud-speed');
  console.log(`title=${title} lap=${lap0} speed=${speed0}`);
  await page.screenshot({ path: 'shot-start.png' });

  // Drive forward for 4 seconds.
  await page.keyboard.down('w');
  await sleep(4000);
  const speed1 = await page.textContent('#hud-speed');
  const time1 = await page.textContent('#hud-time');
  console.log(`after 4s accel: speed=${speed1} time=${time1}`);
  await page.screenshot({ path: 'shot-driving.png' });

  // Steer left a bit while driving.
  await page.keyboard.down('q');
  await sleep(1200);
  await page.keyboard.up('q');
  await sleep(800);
  await page.screenshot({ path: 'shot-steer.png' });
  await page.keyboard.up('w');

  // Brake to reverse.
  await page.keyboard.down('s');
  await sleep(2500);
  const speedRev = await page.textContent('#hud-speed');
  await page.keyboard.up('s');
  console.log(`after reverse: speed=${speedRev}`);

  // Restart with R.
  await page.keyboard.press('r');
  await sleep(500);
  const speed2 = await page.textContent('#hud-speed');
  const time2 = await page.textContent('#hud-time');
  const lap2 = await page.textContent('#hud-lap');
  console.log(`after restart: speed=${speed2} time=${time2} lap=${lap2}`);

  // Restart button.
  await page.click('#restart-btn');
  await sleep(300);

  // Narrow viewport check.
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(600);
  await page.screenshot({ path: 'shot-narrow.png' });

  await browser.close();

  if (errors.length) {
    console.log('ERRORS:');
    for (const e of errors) console.log('  ' + e);
    process.exitCode = 1;
  } else {
    console.log('NO PAGE ERRORS ✔');
  }
} catch (e) {
  console.error('SMOKE TEST FAILED:', e.message);
  process.exitCode = 1;
} finally {
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      process.kill(-server.pid);
    }
  } catch {}
}
void writeFileSync;