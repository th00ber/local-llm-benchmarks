import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 5201;
const PAGE_URL = `http://localhost:${PORT}/`;
const ROOT = fileURLToPath(new URL('..', import.meta.url));

const server = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), '--port', String(PORT), '--strictPort'], {
  cwd: ROOT,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  await sleep(500);
  try {
    up = (await fetch(PAGE_URL)).ok;
  } catch {}
}
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
await page.goto(PAGE_URL, { waitUntil: 'load', timeout: 60000 });
await sleep(4500); // countdown

const t0 = Date.now();
let leftDown = false, rightDown = false, brakeDown = false, throttleDown = false;
let lastProg = -1;
while (Date.now() - t0 < 175000) {
  const st = await page.evaluate(() => {
    const g = window.__game;
    const s = g.debugState();
    return { ...s, hint: window.__steerHint() };
  });
  const prog = st.progress / st.trackLength;
  const targetSpeed = await page.evaluate(() => window.__speedHint());
  const wantBrake = st.speed > targetSpeed + 2;
  const wantThrottle = !wantBrake && st.speed < targetSpeed - 1;
  if (wantThrottle && !throttleDown) { await page.keyboard.down('ArrowUp'); throttleDown = true; }
  else if (!wantThrottle && throttleDown) { await page.keyboard.up('ArrowUp'); throttleDown = false; }
  const wantLeft = st.hint > 0.15;
  const wantRight = st.hint < -0.15;
  if (wantLeft && !leftDown) { await page.keyboard.down('ArrowLeft'); leftDown = true; }
  else if (!wantLeft && leftDown) { await page.keyboard.up('ArrowLeft'); leftDown = false; }
  if (wantRight && !rightDown) { await page.keyboard.down('ArrowRight'); rightDown = true; }
  else if (!wantRight && rightDown) { await page.keyboard.up('ArrowRight'); rightDown = false; }
  if (wantBrake && !brakeDown) { await page.keyboard.down('ArrowDown'); brakeDown = true; }
  else if (!wantBrake && brakeDown) { await page.keyboard.up('ArrowDown'); brakeDown = false; }
  if (lastProg >= 0 && st.progress < lastProg - 5 && prog > 0.05 && prog < 0.95) {
    console.log(`  !! backward jump: ${lastProg.toFixed(0)} -> ${st.progress.toFixed(0)} (prog ${prog.toFixed(3)})`);
  }
  lastProg = st.progress;
  if (Math.floor((Date.now() - t0) / 5000) !== Math.floor((Date.now() - t0 - 250) / 5000)) {
    console.log(
      `t=${((Date.now() - t0) / 1000).toFixed(0)}s prog=${prog.toFixed(2)} x=${st.x.toFixed(0)} z=${st.z.toFixed(0)} v=${st.speed.toFixed(1)} tgt=${targetSpeed.toFixed(0)} off=${st.offset.toFixed(1)} hint=${st.hint.toFixed(2)} lap=${st.lap} nc=${st.nextCheckpoint} el=${st.elapsed.toFixed(1)}`,
    );
  }
  await sleep(250);
}
await page.keyboard.up('ArrowUp');
await browser.close();
server.kill();
