import en from './en.js';
import mk from './mk.js';
import enM2 from './en-m2.js';
import mkM2 from './mk-m2.js';
import enM4 from './en-m4.js';
import mkM4 from './mk-m4.js';
import enDocs from './en-docs.js';
import mkDocs from './mk-docs.js';

export function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const both = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object';
    out[k] = both ? deepMerge(a[k], v) : v;
  }
  return out;
}

export const dicts = { en: [enM2, enM4, enDocs].reduce(deepMerge, en), mk: [mkM2, mkM4, mkDocs].reduce(deepMerge, mk) };
