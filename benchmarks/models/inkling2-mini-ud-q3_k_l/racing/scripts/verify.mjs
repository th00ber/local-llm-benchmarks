// Headless browser smoke test for the Neon Circuit game.
// Usage: node scripts/verify.mjs [serve-url]
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:5173/';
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
  if (msg.type() === 'error' || msg.type() === 'warning') errors.push(`console.${msg.type()}: ${msg.text()}`);
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);

// HUD sanity
const title = await page.textContent('#hud-title');
console.log('title:', title);
console.log('lap:', await page.textContent('#hud-lap'));
console.log('timer:', await page.textContent('#hud-timer'));
console.log('speed:', await page.textContent('#hud-speed'));

// take a screenshot of the start scene
await page.screenshot({ path: 'scripts/shot-start.png' });

// simulate driving forward with steering
await page.keyboard.down('z');
await page.waitForTimeout(4000);
console.log('speed after 4s drive:', await page.textContent('#hud-speed'));
console.log('timer after 4s drive:', await page.textContent('#hud-timer'));
await page.screenshot({ path: 'scripts/shot-drive.png' });

// keep driving ~6s more with slight steering
await page.keyboard.down('d');
await page.waitForTimeout(1500);
await page.keyboard.up('d');
await page.waitForTimeout(5000);
await page.keyboard.up('z');
console.log('speed:', await page.textContent('#hud-speed'), '| lap:', await page.textContent('#hud-lap'), '| timer:', await page.textContent('#hud-timer'));
await page.screenshot({ path: 'scripts/shot-drive2.png' });

const overlayVisible = await page.evaluate(() => {
  const el = document.getElementById('hud-race-complete');
  return el ? !el.classList.contains('hidden') : 'missing';
});
console.log('race complete overlay:', overlayVisible);

console.log('--- errors ---');
console.log(errors.length ? errors.join('\n') : '(none)');

await browser.close();
