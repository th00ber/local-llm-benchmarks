// ============================================================
// Build script:
//   1. Bundle src/main.ts (TypeScript) into a single IIFE with esbuild.
//   2. Inline that bundle into src/index.template.html, replacing the
//      <script id="app-bundle"> placeholder.
//   3. Emit the fully self-contained public/index.html.
// ============================================================
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// --- 1. Bundle the TypeScript entry point -------------------------
await build({
  entryPoints: [path.join(root, 'src', 'main.ts')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  sourcemap: false,
  minify: false, // keep the inlined code readable inside index.html
  outfile: path.join(root, 'dist', 'bundle.js'),
});

const bundleJs = await readFile(path.join(root, 'dist', 'bundle.js'), 'utf8');

// --- 2. Inline the bundle into the HTML template ------------------
let html = await readFile(path.join(root, 'src', 'index.template.html'), 'utf8');
if (!html.includes('<script id="app-bundle">')) {
  throw new Error('Template is missing the <script id="app-bundle"> placeholder.');
}

// Use a function replacer so `$` sequences in the JS are not interpreted.
html = html.replace(
  /<script id="app-bundle">[\s\S]*?<\/script>/,
  () => `<script id="app-bundle">\n${bundleJs}\n</script>`,
);

// --- 3. Emit the self-contained page ------------------------------
await mkdir(path.join(root, 'public'), { recursive: true });
await writeFile(path.join(root, 'public', 'index.html'), html);
console.log('Built public/index.html (self-contained).');
