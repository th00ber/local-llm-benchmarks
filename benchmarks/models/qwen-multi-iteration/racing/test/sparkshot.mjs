// Force the car into a barrier to capture the wall-scrape spark jet.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5205;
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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 100 && !serverUp; i++) await wait(100);

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=swiftshader', '--window-size=1280,800'],
  defaultViewport: { width: 1280, height: 800 },
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERR:', e.message));
  try {
    await page.goto(PAGE_URL, { waitUntil: 'load', timeout: 60000 });
  } catch {
    await page.goto(PAGE_URL, { waitUntil: 'load', timeout: 60000 });
  }
  await wait(4000); // let countdown finish

  // Full throttle + hard right steer to wedge into the right barrier.
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyD');
  await wait(4500); // accelerate and swing into the wall
  await page.screenshot({ path: 'test/shots/spark-scrape.png' });
  await wait(700);
  await page.screenshot({ path: 'test/shots/spark-scrape2.png' });
  for (const k of ['KeyW', 'KeyD']) await page.keyboard.up(k).catch(() => {});

  console.log('Spark screenshots saved to test/shots/spark-scrape*.png');
} finally {
  await browser.close();
  server.kill();
}
