import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { generateSeed } from '../js/seed/generate.js';

const out = generateSeed();
const json = JSON.stringify(out);
mkdirSync('data', { recursive: true });
writeFileSync('data/seed.json', json);
const counts = Object.fromEntries(Object.entries(out.collections).map(([k, v]) => [k, v.length]));
console.log(counts);
console.log('sha256:', createHash('sha256').update(json).digest('hex').slice(0, 16));
