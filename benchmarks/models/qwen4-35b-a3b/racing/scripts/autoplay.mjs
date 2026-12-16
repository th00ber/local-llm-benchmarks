/* Autoplay test: drives a bot around 3 full laps and verifies the whole race loop. */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'http://localhost:4174/';

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4174', '--strictPort'], {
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
let ok = true;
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
  await sleep(1500);

  // Install an autopilot bot inside the page: steers toward a look-ahead point
  // on the track and modulates throttle. Simulates real keyboard events.
  await page.evaluate(() => {
    const g = window.__game;
    let holding = { w: false, q: false, d: false };
    const key = (code, down) => {
      window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
    };
    const set = (code, on, name) => {
      if (holding[name] !== on) {
        key(code, on);
        holding[name] = on;
      }
    };
    window.__botStats = { maxLap: 1, checkpoints: 0, finished: false };
    window.__botTimer = setInterval(() => {
      const cs = g.carState;
      const path = g.path;
      const near = path.nearest({ x: cs.x, z: cs.z }, g.lastProgressIndex);
      const look = path.positionAt(near.index + 70);
      const desired = Math.atan2(-(look.x - cs.x), -(look.z - cs.z));
      let err = desired - cs.heading;
      while (err > Math.PI) err -= 2 * Math.PI;
      while (err < -Math.PI) err += 2 * Math.PI;
      set('KeyW', Math.abs(err) < 0.5, 'w');
      set('KeyQ', err > 0.04, 'q');
      set('KeyD', err < -0.04, 'd');
      const stats = window.__botStats;
      if (g.race.lap > stats.maxLap) stats.maxLap = g.race.lap;
      stats.checkpoints = Math.max(stats.checkpoints, g.race.checkpointsPassed);
      if (g.race.finished) stats.finished = true;
    }, 50);
  });

  // Hold W at the start.
  console.log('Bot driving... waiting for race completion (up to 7 min).');
  const start = Date.now();
  let finished = false;
  let lastLap = 1;
  while (Date.now() - start < 7 * 60 * 1000) {
    await sleep(2000);
    const stats = await page.evaluate(() => window.__botStats);
    const hudLap = await page.textContent('#hud-lap');
    const hudTime = await page.textContent('#hud-time');
    const cps = await page.textContent('#hud-checkpoints');
    if (stats.maxLap !== lastLap) {
      console.log(`  progress: lap=${hudLap} checkpoints=${cps} time=${hudTime}`);
      lastLap = stats.maxLap;
    }
    if (stats.finished) {
      finished = true;
      break;
    }
  }

  const overlayVisible = await page.evaluate(
    () => !document.getElementById('finish-overlay').classList.contains('hidden'),
  );
  const totalTime = await page.textContent('#finish-total');
  const bestLap = await page.textContent('#finish-best');
  console.log(`finished=${finished} overlay=${overlayVisible} total=${totalTime} best=${bestLap}`);
  await page.screenshot({ path: 'shot-finish.png' });

  if (!finished || !overlayVisible) {
    console.log('RACE DID NOT COMPLETE');
    ok = false;
  }

  // Restart via button and verify a clean state.
  await page.click('#finish-restart-btn');
  await sleep(500);
  const afterRestart = await page.evaluate(() => ({
    lap: window.__game.race.lap,
    cps: window.__game.race.checkpointsPassed,
    finished: window.__game.race.finished,
    speed: window.__game.carState.speed,
    overlayHidden: document.getElementById('finish-overlay').classList.contains('hidden'),
  }));
  console.log('after restart:', JSON.stringify(afterRestart));
  if (afterRestart.lap !== 1 || afterRestart.finished || !afterRestart.overlayHidden) ok = false;

  await browser.close();
  if (errors.length) {
    console.log('ERRORS:');
    for (const e of errors) console.log('  ' + e);
    ok = false;
  }
  console.log(ok ? 'AUTOPLAY TEST PASSED ✔' : 'AUTOPLAY TEST FAILED ✘');
  if (!ok) process.exitCode = 1;
} catch (e) {
  console.error('AUTOPLAY TEST CRASHED:', e);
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