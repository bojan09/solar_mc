import en from './en.js';
import mk from './mk.js';
import enM2 from './en-m2.js';
import mkM2 from './mk-m2.js';

export function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const both = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object';
    out[k] = both ? deepMerge(a[k], v) : v;
  }
  return out;
}

export const dicts = { en: deepMerge(en, enM2), mk: deepMerge(mk, mkM2) };
