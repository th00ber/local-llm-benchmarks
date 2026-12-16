// Analyze screenshot pixels: mean luminance + bright-pixel fraction (neon check).
import puppeteer from 'puppeteer-core';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EXE = process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'shots');

const browser = await puppeteer.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  for (const name of ['01-countdown.png', '02-mid-race.png', '03-finish.png', '04-narrow.png']) {
    const buf = await readFile(path.join(dir, name));
    const dataUrl = `data:image/png;base64,${buf.toString('base64')}`;
    const stats = await page.evaluate(
      (d) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            c.width = img.naturalWidth / 4;
            c.height = img.naturalHeight / 4;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, c.width, c.height);
            const d2 = ctx.getImageData(0, 0, c.width, c.height).data;
            let sum = 0;
            let bright = 0;
            for (let i = 0; i < d2.length; i += 4) {
              const lum = 0.2126 * d2[i] + 0.7152 * d2[i + 1] + 0.0722 * d2[i + 2];
              sum += lum;
              if (lum > 200) bright++;
            }
            const n = d2.length / 4;
            resolve({ meanLum: Math.round(sum / n), brightFrac: +(bright / n).toFixed(3) });
          };
          img.src = d;
        }),
      dataUrl
    );
    console.log(name, JSON.stringify(stats));
  }
} finally {
  await browser.close();
}
