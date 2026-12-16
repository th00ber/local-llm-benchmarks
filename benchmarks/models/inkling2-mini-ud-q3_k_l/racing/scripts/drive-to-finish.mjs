// End-to-end verification: auto-drives the car with the real keyboard input path
// (Z/S/Q/D) and verifies the race completes and the overlay/restart flow works.
// Usage: node scripts/drive-to-finish.mjs [serve-url]
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const executablePath = `${process.env.USERPROFILE}/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe`;

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

const errors = [];
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console.${msg.type()}: ${msg.text()}`);
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);

const trackInfo = await page.evaluate(() => {
  const g = window.__game;
  return {
    samples: g.track.samples.map((s) => ({ x: s.x, z: s.z, rx: s.rx, rz: s.rz, tx: s.tx, tz: s.tz })),
    length: g.track.length,
    halfWidth: g.track.halfWidth,
    obstacles: g.obstacles.defs.map((o) => ({ kind: o.kind, x: o.x, z: o.z, radius: o.radius, heading: o.heading })),
  };
});
const samples = trackInfo.samples;
const N = samples.length;
const obstacles = trackInfo.obstacles;
const SOLID = new Set(['barrier']);
console.log(`track length: ${trackInfo.length.toFixed(1)} units, halfWidth: ${trackInfo.halfWidth}, obstacles: ${obstacles.length}`);

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

let heldKeys = new Set();
async function setKey(key, down) {
  if (heldKeys.has(key) === down) return;
  if (down) await page.keyboard.down(key);
  else await page.keyboard.up(key);
  if (down) heldKeys.add(key); else heldKeys.delete(key);
}

async function readState() {
  return await page.evaluate(() => {
    const g = window.__game;
    return {
      x: g.car.x, z: g.car.z, heading: g.car.heading, speed: g.car.speed,
      bestSample: g.bestSample, lap: g.race.state.lap,
      lapsCompleted: g.race.state.lapsCompleted,
      finished: g.race.state.finished, finalTime: g.race.state.finalTime,
      elapsed: g.race.state.elapsed,
    };
  });
}

// ---- unwrapped progress tracking ----
let baseIdx = null;
let unwrapped = 0;
function trackProgress(idx) {
  if (baseIdx == null) { baseIdx = idx; return; }
  let d = (idx - baseIdx + N) % N;
  if (d > N / 2) d -= N;
  unwrapped += d;
  baseIdx = idx;
}

let prevUnwrapped = 0;
const start = Date.now();
const deadline = start + 6 * 60 * 1000;

let recoveryTicks = 0;   // remaining reverse ticks
let stuckStart = null;  // stall timer
let recovered = 0;
let maxRecoveries = 24;

while (Date.now() < deadline) {
  const s = await readState();
  trackProgress(s.bestSample);

  if (s.finished) {
    console.log(`\nRACE FINISHED after ${((Date.now() - start) / 1000).toFixed(1)}s (lap ${s.lap}, lapsCompleted=${s.lapsCompleted})`);
    break;
  }

  // ---- stall / recovery ----
  const progressDelta = unwrapped - prevUnwrapped;
  prevUnwrapped = unwrapped;
  if (progressDelta > 0.3) {
    stuckStart = null;
    recoveryTicks = 0;
  }
  if (recoveryTicks <= 0) {
    if (stuckStart == null) stuckStart = Date.now();
    if (Date.now() - stuckStart > 3000 && recovered < maxRecoveries) {
      recoveryTicks = 26; // ~1.6s straight reverse
      recovered++;
      stuckStart = Date.now();
      console.log(`\n(stall — reversing out, recovery ${recovered})`);
    }
  }

  const idx = ((s.bestSample % N) + N) % N;
  const heading = s.heading;
  const sample = samples[idx];
  const hx = Math.sin(heading), hz = Math.cos(heading);

  // ---- nearest solid obstacle dead ahead ----
  let solidAhead = null;
  let solidDist = Infinity;
  for (const o of obstacles) {
    if (!SOLID.has(o.kind)) continue;
    const dx = o.x - s.x, dz = o.z - s.z;
    const d = Math.hypot(dx, dz);
    const dot = dx * hx + dz * hz;
    if (dot > -4 && d < 34 && d < solidDist) { solidDist = d; solidAhead = o; }
  }

  // ---- corner sharpness ahead (lookahead) ----
  const lookIdx = (idx + 16) % N;
  const look = samples[lookIdx];
  const angleToLook = wrapAngle(Math.atan2(look.x - s.x, look.z - s.z) - heading);
  const sharp = Math.abs(angleToLook) > 0.45;

  // ---- set throttle / brake ----
  let throttle = true;
  let brake = false;
  let lateralTarget = 0;
  let targetSpeed = 42;
  let diff;

  if (recoveryTicks > 0) {
    recoveryTicks--;
    throttle = false;
    brake = true;              // reverse
    diff = 0;                  // straight reverse, no steering
  } else {
    if (solidAhead) {
      // steer toward the side with more free track
      const obsOff = (solidAhead.x - sample.x) * sample.rx + (solidAhead.z - sample.z) * sample.rz;
      const limit = 5.65; // halfWidth - car radius
      const hw = solidAhead.radius ?? 2.3; // approximate span of the obstacle
      const leftRoom = (obsOff - hw) - (-limit);
      const rightRoom = limit - (obsOff + hw);
      lateralTarget = leftRoom > rightRoom ? -4.3 : 4.3;
      targetSpeed = solidDist < 10 ? 9 : solidDist < 18 ? 18 : 30;
    } else if (sharp) {
      targetSpeed = 18;
    }
    throttle = s.speed < targetSpeed - 2;
    brake = s.speed > targetSpeed + 4;

    const target = samples[(idx + 14) % N];
    const tx = target.x + target.rx * lateralTarget;
    const tz = target.z + target.rz * lateralTarget;
    diff = wrapAngle(Math.atan2(tx - s.x, tz - s.z) - heading);
  }

  // ---- apply keys ----
  await setKey('z', throttle);
  await setKey('s', brake);
  if (diff > 0.06) { await setKey('q', true); await setKey('d', false); }
  else if (diff < -0.06) { await setKey('d', true); await setKey('q', false); }
  else { await setKey('q', false); await setKey('d', false); }

  const lapHud = await page.textContent('#hud-lap');
  const timerHud = await page.textContent('#hud-timer');
  process.stdout.write(`\rlap=${s.lap} diff=${diff.toFixed(2)} spd=${s.speed.toFixed(1)} u=${unwrapped.toFixed(0)} rec=${recovered} hud=[${lapHud}] t=${timerHud}`);
  await page.waitForTimeout(50);
}

await setKey('z', false); await setKey('s', false); await setKey('q', false); await setKey('d', false);
await page.waitForTimeout(800);

const after = await readState();
const overlayVisible = await page.evaluate(() => {
  const el = document.getElementById('hud-race-complete');
  return el ? !el.classList.contains('hidden') : 'missing';
});

console.log('\n\n--- result ---');
console.log('finished:', after.finished);
console.log('laps completed:', after.lapsCompleted);
console.log('race finalTime (state):', after.finalTime);
console.log('overlay visible:', overlayVisible);
console.log('final-time HUD text:', await page.textContent('#hud-final-time'));
console.log('lap HUD:', await page.textContent('#hud-lap'));
console.log('timer HUD:', await page.textContent('#hud-timer'));
console.log('recovery count:', recovered);
console.log('errors:', errors.length ? errors.join('\n') : '(none)');

await page.screenshot({ path: 'scripts/shot-race-complete.png' });

const restartBtn = await page.$('#hud-complete-restart');
if (restartBtn) {
  await restartBtn.click();
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    const g = window.__game;
    return { finished: g.race.state.finished, lap: g.race.state.lap, lapsCompleted: g.race.state.lapsCompleted, elapsed: g.race.state.elapsed, speed: g.car.speed };
  });
  console.log('after Restart button click:', JSON.stringify(r));
  console.log('overlay hidden after restart:', await page.evaluate(() => document.getElementById('hud-race-complete').classList.contains('hidden')));
}
await browser.close();
