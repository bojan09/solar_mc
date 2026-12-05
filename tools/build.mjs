// Netlify build: copy only the runtime app into dist/ (docs, tests and tools are not published).
import { rmSync, mkdirSync, cpSync, writeFileSync } from 'node:fs';
import { listShell } from './precache.mjs';

const OUT = 'dist';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
cpSync('index.html', `${OUT}/index.html`);
cpSync('sw.js', `${OUT}/sw.js`);
cpSync('css', `${OUT}/css`, { recursive: true });
cpSync('assets', `${OUT}/assets`, { recursive: true });
cpSync('fonts', `${OUT}/fonts`, { recursive: true });
cpSync('js', `${OUT}/js`, { recursive: true, filter: (src) => !src.endsWith('package.json') });
writeFileSync(`${OUT}/precache.json`, JSON.stringify(listShell(OUT)));
console.log('Built dist/');
