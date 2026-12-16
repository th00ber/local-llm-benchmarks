/**
 * End-to-end browser test: drives the game with real key events, checks the
 * HUD and game state, and captures screenshots. Run with:
 *   node test/browser-test.mjs
 * (starts the Vite dev server itself)
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 5199;
const PAGE_URL = `http://localhost:${PORT}/`;

const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok, extra });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`);
}

// ---------- Start dev server ----------
const server = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), '--port', String(PORT), '--strictPort'], {
  cwd: ROOT,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOut = '';
server.stdout.on('data', (d) => (serverOut += d));
server.stderr.on('data', (d) => (serverOut += d));

// Wait for the server.
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  await sleep(500);
  try {
    const res = await fetch(PAGE_URL);
    up = res.ok;
  } catch {
    /* not up yet */
  }
}
if (!up) {
  console.error('Dev server did not start:\n' + serverOut);
  server.kill();
  process.exit(1);
}
console.log('Dev server up at ' + PAGE_URL);

// Ensure cleanup even on unexpected failure (avoids stray chrome/vite processes).
let browser = null;
const cleanup = () => {
  if (browser) {
    try {
      browser.process()?.kill();
    } catch {
      /* ignore */
    }
  }
  try {
    server.kill();
  } catch {
    /* ignore */
  }
};
process.on('exit', cleanup);
process.on('uncaughtException', (e) => {
  console.error('UNCAUGHT:', e);
  cleanup();
  process.exit(1);
});
process.on('unhandledRejection', (e) => {
  console.error('UNHANDLED:', e);
  cleanup();
  process.exit(1);
});

// ---------- Browser ----------
browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });

const consoleErrors = [];
const pageErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => pageErrors.push(String(err)));

// 'load' is more reliable than networkidle0 under SwiftShader; retry once.
for (let attempt = 0; attempt < 2; attempt++) {
  try {
    await page.goto(PAGE_URL, { waitUntil: 'load', timeout: 60000 });
    break;
  } catch (e) {
    if (attempt === 1) throw e;
    await sleep(2000);
  }
}
await sleep(1500);

const getState = () => page.evaluate(() => window.__game.debugState());
const getHud = () =>
  page.evaluate(() => ({
    lap: document.querySelector('#lap-display').textContent,
    time: document.querySelector('#time-display').textContent,
    speed: document.querySelector('#speed-value').textContent,
    message: document.querySelector('#event-message').textContent,
    countdown: document.querySelector('#countdown').textContent,
  }));

// ---------- 1. Initial state ----------
let s = await getState();
check('game boots with intro phase', s.phase === 'intro', `phase=${s.phase}`);
let hud = await getHud();
check('HUD shows Lap 1 / 3', hud.lap === 'Lap 1 / 3', hud.lap);
check('HUD shows zero time', hud.time === '0:00.0', hud.time);

// Wait for the intro camera animation to finish, then the countdown.
// (Under slow software rendering in-game time advances slower than real
// time, so poll with a generous budget: intro 3 s + countdown 3 s.)
for (let i = 0; i < 45; i++) {
  await sleep(400);
  s = await getState();
  if (s.phase === 'countdown') break;
}
check('intro ends with countdown', s.phase === 'countdown', `phase=${s.phase}`);
hud = await getHud();
check('countdown visible', ['3', '2', '1'].includes(hud.countdown), `countdown=${hud.countdown}`);

// Wait for GO.
for (let i = 0; i < 45; i++) {
  await sleep(400);
  s = await getState();
  if (s.phase === 'racing') break;
}
check('countdown ends and race starts', s.phase === 'racing', `phase=${s.phase}`);

await page.screenshot({ path: 'test/shots/01-start.png' });

// ---------- 2. Acceleration ----------
// Poll instead of a fixed sleep: under slow software rendering in-game time
// advances slower than real time, so a fixed wait can be too short.
const p0 = await getState();
await page.keyboard.down('ArrowUp');
let p1 = p0;
for (let i = 0; i < 60; i++) {
  await sleep(300);
  p1 = await getState();
  // Break once the movement requirement is met (speed alone is not enough:
  // at low fps speed builds before distance does).
  if (Math.hypot(p1.x - p0.x, p1.z - p0.z) > 6 || p1.speed > 25) break;
}
await page.keyboard.up('ArrowUp');
check('car accelerates with throttle', p1.speed > 5, `speed=${p1.speed.toFixed(1)}`);
check('car moves forward', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 5, `moved=${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1)}`);
hud = await getHud();
check('HUD speed reflects car speed', parseInt(hud.speed, 10) > 10, `hud=${hud.speed}`);
check('race timer running', parseFloat(hud.time.replace('.', '')) > 0 || hud.time !== '0:00.0', hud.time);

// ---------- 3. Steering ----------
const h0 = (await getState()).heading;
await page.keyboard.down('ArrowUp');
await sleep(800);
await page.keyboard.down('ArrowLeft');
await sleep(900);
await page.keyboard.up('ArrowLeft');
await page.keyboard.up('ArrowUp');
const h1 = (await getState()).heading;
check('steering changes heading', Math.abs(h1 - h0) > 0.05, `dHeading=${(h1 - h0).toFixed(3)}`);
await page.screenshot({ path: 'test/shots/02-driving.png' });

// ---------- 4. Braking / reversing ----------
await page.keyboard.down('ArrowUp');
await sleep(1200);
await page.keyboard.up('ArrowUp');
await page.keyboard.down('ArrowDown');
await sleep(2500);
await page.keyboard.up('ArrowDown');
const sBrake = await getState();
check('brake/reverse works (speed reduced or reversed)', sBrake.speed < 12, `speed=${sBrake.speed.toFixed(1)}`);

// ---------- 5. Restart via R ----------
await page.keyboard.press('KeyR');
await sleep(300);
s = await getState();
hud = await getHud();
check('R restarts race (intro)', s.phase === 'intro', `phase=${s.phase}`);
check('R resets lap and time', hud.lap === 'Lap 1 / 3' && hud.time === '0:00.0', `${hud.lap} ${hud.time}`);

// ---------- 6. Restart via button ----------
await sleep(3200); // let countdown finish
await page.click('#restart-btn');
await sleep(300);
s = await getState();
hud = await getHud();
check('button restarts race', s.phase === 'intro' && hud.time === '0:00.0', `phase=${s.phase} time=${hud.time}`);

// ---------- 7. Long drive: checkpoint + lap events ----------
// Bot: hold throttle, steer toward a point ahead on the centerline.
// Wait for the race to actually start (intro + countdown).
for (let i = 0; i < 45; i++) {
  await sleep(400);
  if ((await getState()).phase === 'racing') break;
}
let sawCheckpoint = false;
let sawLap2 = false;
let leftDown = false;
let rightDown = false;
let throttleDown = false;
let brakeDown = false;
// Render at a small viewport while driving: under SwiftShader (software GL)
// raster cost scales with pixel count, and the game clock is clamped to
// dt<=0.05/frame — so low fps makes in-game time advance slower than real
// time. 640x360 roughly doubles the frame rate here, keeping the lap-2 check
// achievable within its wall-clock budget.
await page.setViewport({ width: 640, height: 360 });
const t0 = Date.now();
while (Date.now() - t0 < 240000) {
  // Single round-trip: read state + HUD + bot hints together to minimise
  // per-iteration overhead (each evaluate is expensive under SwiftShader).
  const { st, hudNow, steer, targetSpeed } = await page.evaluate(() => {
    const g = window.__game;
    const s = g.debugState();
    const q = (sel) => (document.querySelector(sel) || { textContent: '' }).textContent;
    return {
      st: s,
      hudNow: {
        lap: q('#lap-display'),
        message: q('#event-message'),
      },
      steer: window.__steerHint(),
      targetSpeed: window.__speedHint(),
    };
  });
  if (st.phase === 'complete') break;
  if (/CHECKPOINT/.test(hudNow.message)) sawCheckpoint = true;
  if (hudNow.lap === 'Lap 2 / 3') sawLap2 = true;
  const wantBrake = st.speed > targetSpeed + 2;
  if (wantBrake && !brakeDown) {
    await page.keyboard.down('ArrowDown');
    brakeDown = true;
  } else if (!wantBrake && brakeDown) {
    await page.keyboard.up('ArrowDown');
    brakeDown = false;
  }
  const wantThrottle = !wantBrake && st.speed < targetSpeed - 1;
  if (wantThrottle && !throttleDown) {
    await page.keyboard.down('ArrowUp');
    throttleDown = true;
  } else if (!wantThrottle && throttleDown) {
    await page.keyboard.up('ArrowUp');
    throttleDown = false;
  }
  const wantLeft = steer > 0.15;
  const wantRight = steer < -0.15;
  if (wantLeft && !leftDown) {
    await page.keyboard.down('ArrowLeft');
    leftDown = true;
  } else if (!wantLeft && leftDown) {
    await page.keyboard.up('ArrowLeft');
    leftDown = false;
  }
  if (wantRight && !rightDown) {
    await page.keyboard.down('ArrowRight');
    rightDown = true;
  } else if (!wantRight && rightDown) {
    await page.keyboard.up('ArrowRight');
    rightDown = false;
  }
  await sleep(250);
}
await page.keyboard.up('ArrowUp');
await page.keyboard.up('ArrowDown');
await page.keyboard.up('ArrowLeft');
await page.keyboard.up('ArrowRight');
s = await getState();
check('checkpoint event observed during drive', sawCheckpoint);
check('reached lap 2 during drive', sawLap2, `phase=${s.phase} lap=${s.lap} elapsed=${s.elapsed.toFixed(1)}`);
// Restore full resolution for the screenshot.
await page.setViewport({ width: 1280, height: 720 });
await sleep(500);
await page.screenshot({ path: 'test/shots/03-midrace.png' });

// ---------- 8. Narrow viewport ----------
await page.setViewport({ width: 390, height: 844 });
await sleep(800);
await page.screenshot({ path: 'test/shots/04-narrow.png' });
const hudBox = await page.evaluate(() => {
  const els = ['#title-panel', '#race-panel', '#restart-btn', '#speed-panel', '#instructions-panel'];
  return els.map((sel) => {
    const el = document.querySelector(sel);
    const r = el.getBoundingClientRect();
    return { sel, x: r.x, y: r.y, w: r.width, h: r.height, inViewport: r.x >= 0 && r.y >= 0 && r.x + r.width <= 390 && r.y + r.height <= 844 };
  });
});
const allIn = hudBox.every((b) => b.inViewport);
check('HUD panels fit 390x844 viewport', allIn, JSON.stringify(hudBox.map((b) => `${b.sel}:${b.inViewport ? 'ok' : 'OUT'}`)));

// ---------- 9. Errors ----------
check('no uncaught page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

await page.screenshot({ path: 'test/shots/05-final.png' });

await browser.close();
server.kill();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
