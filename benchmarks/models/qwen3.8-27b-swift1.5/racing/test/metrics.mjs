// Performance & scene sanity check in headless Chrome.
import puppeteer from 'puppeteer-core';

const EXE = process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome';

const browser = await puppeteer.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:4173/', { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 1200));

  // Wait for racing phase.
  const t0 = Date.now();
  let phase;
  while (Date.now() - t0 < 8000) {
    phase = await page.evaluate(() => window.__game['phase']);
    if (phase === 'racing') break;
    await new Promise((r) => setTimeout(r, 250));
  }

  // Drive with throttle for ~6s while measuring.
  const stats = await page.evaluate(async () => {
    const g = window.__game;
    g['keys'].add('KeyZ');
    let frames = 0;
    let maxLat = 0;
    let minFps = Infinity;
    const start = performance.now();
    return new Promise((resolve) => {
      function sample() {
        const cs = g['carState'];
        const idx = g['track'].nearestIndex(cs.x, cs.z);
        maxLat = Math.max(maxLat, Math.abs(g['track'].lateralSigned(cs.x, cs.z, idx)));
        frames++;
        if (performance.now() - start < 6000) requestAnimationFrame(sample);
        else {
          const elapsed = performance.now() - start;
          resolve({
            fps: frames / (elapsed / 1000),
            drawCalls: g['renderer']['info']['render']['calls'],
            triangles: g['renderer']['info']['render']['triangles'],
            maxLat,
            speed: Math.abs(cs.speed),
            camDist: (() => {
              const c = g['camera']['position'];
              return Math.hypot(c.x - cs.x, c.y, c.z - cs.z);
            })(),
          });
        }
      }
      requestAnimationFrame(sample);
    });
  });

  console.log(JSON.stringify({ stats, errors }, null, 1));
  if (errors.length) throw new Error('JS errors: ' + errors.join('; '));
  console.log('METRICS OK');
} finally {
  await browser.close();
}
