// Headless end-to-end test: loads the built game in real Chrome, plays a full
// 3-lap race with an autopilot bot and verifies the whole loop works.
import puppeteer from 'puppeteer-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const GAME_URL = process.env.GAME_URL || 'http://localhost:4173/';
const EXE =
  process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : '/usr/bin/google-chrome';
const SHOTS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'shots');

const errors = [];

const browser = await puppeteer.launch({
  executablePath: EXE,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,720'],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });

  await page.goto(GAME_URL, { waitUntil: 'networkidle0', timeout: 30000 });
  await new Promise((r) => setTimeout(r, 1500));

  const started = await page.evaluate(() => !!window.__game);
  if (!started) {
    const msg = await page.evaluate(() => document.body.innerText.slice(0, 400));
    throw new Error(`Game did not start. Page text: ${msg}`);
  }

  const shot = (name) => page.screenshot({ path: path.join(SHOTS, name) });
  await shot('01-countdown.png');

  // --- Install the autopilot bot -------------------------------------------
  await page.evaluate(() => {
    window.__botState = { stuckT: 0, mode: 'drive', recoverUntil: 0 };
    window.__botTick = () => {
      const g = window.__game;
      if (!g) return 'no-game';
      const keys = g['keys'];
      for (const k of [...keys]) keys.delete(k);

      if (g['phase'] === 'finished') return 'done';
      if (g['phase'] === 'countdown') return 'wait';

      const cs = g['carState'];
      const track = g['track'];
      const st = window.__botState;
      const now = performance.now();

      // Stuck detection: almost stopped for a while -> reverse and re-approach.
      if (Math.abs(cs.speed) < 2 && g['phase'] === 'racing') {
        st.stuckT += 100;
      } else {
        st.stuckT = 0;
      }
      if (st.mode === 'drive' && st.stuckT > 3000) {
        st.mode = 'recover';
        st.recoverUntil = now + 2000;
      }
      if (st.mode === 'recover') {
        keys.add('KeyS'); // reverse
        const idx = g['carIndex'];
        const p = track.pointAt(idx - 10); // aim backwards along the track
        const dh = normAngle(Math.atan2(p.x - cs.x, p.z - cs.z) - cs.heading);
        // steering inverts while reversing
        if (dh > 0.2) keys.add('KeyD');
        else if (dh < -0.2) keys.add('KeyQ');
        if (now > st.recoverUntil) {
          st.mode = 'drive';
          st.stuckT = 0;
        }
        return 'recovering';
      }

      // Drive: aim at a look-ahead point on the centerline.
      const la = Math.round(10 + Math.min(Math.abs(cs.speed) * 0.65, 34));
      const p = track.pointAt(g['carIndex'] + la);
      const dh = normAngle(Math.atan2(p.x - cs.x, p.z - cs.z) - cs.heading);

      if (Math.abs(dh) > 0.9 && Math.abs(cs.speed) > 8) keys.add('KeyS'); // sharp corner: brake
      else if (Math.abs(dh) > 0.5 && Math.abs(cs.speed) > 20) keys.add('KeyS'); // slow into corners
      else if (dh < -0.12) keys.add('KeyD');
      else if (dh > 0.12) keys.add('KeyQ');
      if (!keys.has('KeyS')) keys.add('KeyZ');
      return 'driving';
    };
    function normAngle(a) {
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    }
  });

  // --- Wait for the countdown to finish -------------------------------------
  let phase = await page.evaluate(() => window.__game['phase']);
  const t0 = Date.now();
  while (phase === 'countdown' && Date.now() - t0 < 8000) {
    await new Promise((r) => setTimeout(r, 250));
    phase = await page.evaluate(() => window.__game['phase']);
  }
  if (phase !== 'racing') throw new Error(`Race never started (phase=${phase})`);

  // --- Autopilot the whole race ---------------------------------------------
  let lapShotTaken = false;
  const deadline = Date.now() + 540_000;
  let status = 'driving';
  while (Date.now() < deadline) {
    status = await page.evaluate(() => window.__botTick());
    if (status === 'done') break;
    if (!lapShotTaken) {
      const lap = await page.evaluate(() => window.__game['tracker']['lap']);
      if (lap > 1) {
        lapShotTaken = true;
        await shot('02-mid-race.png');
      }
    }
    await new Promise((r) => setTimeout(r, 80));
  }

  const result = await page.evaluate(() => ({
    phase: window.__game['phase'],
    lap: window.__game['tracker']['lap'],
    finished: window.__game['tracker']['finished'],
    finalTime: window.__game['finalTime'],
    speed: Math.abs(window.__game['carState'].speed),
  }));

  if (result.phase !== 'finished' || !result.finished) {
    throw new Error(`Race did not complete in time. Status: ${JSON.stringify(result)} lastBotStatus=${status}`);
  }

  await shot('03-finish.png');
  console.log(`RACE COMPLETE in ${result.finalTime.toFixed(2)}s`);

  // --- Restart with the R key -------------------------------------------------
  await page.keyboard.press('KeyR');
  await new Promise((r) => setTimeout(r, 400));
  const afterRestart = await page.evaluate(() => ({
    phase: window.__game['phase'],
    lap: window.__game['tracker']['lap'],
    time: window.__game['raceTime'],
    speed: window.__game['carState'].speed,
    finishVisible: !document.querySelector('#finishPanel').classList.contains('hidden'),
  }));
  console.log(`After R restart: ${JSON.stringify(afterRestart)}`);
  if (afterRestart.phase !== 'countdown' || afterRestart.lap !== 1 || afterRestart.finishVisible) {
    throw new Error(`Restart did not reset the race state: ${JSON.stringify(afterRestart)}`);
  }

  // --- Narrow viewport sanity check ------------------------------------------
  await page.setViewport({ width: 390, height: 844 });
  await new Promise((r) => setTimeout(r, 800));
  const hudVisible = await page.evaluate(() => {
    const lap = document.querySelector('#lapVal');
    const btn = document.querySelector('#restartBtn');
    return !!lap && lap.textContent.length > 0 && !!btn;
  });
  if (!hudVisible) throw new Error('HUD not visible at narrow viewport');
  await shot('04-narrow.png');

  // --- Report -------------------------------------------------------------------
  const realErrors = errors.filter(
    (e) => !e.includes('favicon') && !e.includes('404 (Not Found)')
  );
  console.log(`JS errors during run: ${realErrors.length === 0 ? 'none' : JSON.stringify(realErrors)}`);
  if (realErrors.length > 0) throw new Error(`Uncaught JS errors present`);

  console.log('E2E PASS');
} finally {
  await browser.close();
}
