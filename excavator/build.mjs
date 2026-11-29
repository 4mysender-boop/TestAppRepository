// Bundles src/main.js (with three.js) and inlines it into a single self-contained HTML file.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const res = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  target: 'es2020', write: false, legalComments: 'none',
});
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync('src/index.html', 'utf8');
const [before, after] = html.split('/*__BUNDLE__*/');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', before + js + after);
console.log('dist/index.html', ((before.length + js.length + after.length) / 1024).toFixed(0) + ' KB');
