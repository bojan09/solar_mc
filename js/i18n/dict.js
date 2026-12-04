import en from './en.js';
import mk from './mk.js';
import enM2 from './en-m2.js';
import mkM2 from './mk-m2.js';
import enM4 from './en-m4.js';
import mkM4 from './mk-m4.js';
import enDocs from './en-docs.js';
import mkDocs from './mk-docs.js';
import enM3 from './en-m3.js';
import mkM3 from './mk-m3.js';
import enV21 from './en-v21.js';
import mkV21 from './mk-v21.js';
import enV22 from './en-v22.js';
import mkV22 from './mk-v22.js';
import enV23 from './en-v23.js';
import mkV23 from './mk-v23.js';
import enV25 from './en-v25.js';
import mkV25 from './mk-v25.js';
import enV24 from './en-v24.js';
import mkV24 from './mk-v24.js';
import enV27 from './en-v27.js';
import mkV27 from './mk-v27.js';
import enV26 from './en-v26.js';
import mkV26 from './mk-v26.js';
import enV213 from './en-v213.js';
import mkV213 from './mk-v213.js';
import enV29 from './en-v29.js';
import mkV29 from './mk-v29.js';
import enV212 from './en-v212.js';
import mkV212 from './mk-v212.js';
import enV210 from './en-v210.js';
import mkV210 from './mk-v210.js';
import enV28 from './en-v28.js';
import enV211 from './en-v211.js';
import enV214 from './en-v214.js';
import mkV214 from './mk-v214.js';
import enV215 from './en-v215.js';
import mkV215 from './mk-v215.js';
import enV216 from './en-v216.js';
import mkV216 from './mk-v216.js';
import enV217 from './en-v217.js';
import mkV217 from './mk-v217.js';
import enV218 from './en-v218.js';
import mkV218 from './mk-v218.js';
import mkV211 from './mk-v211.js';
import mkV28 from './mk-v28.js';
import enS2 from './en-s2.js';
import enS3 from './en-s3.js';
import enS4 from './en-s4.js';
import enS5 from './en-s5.js';
import enS6 from './en-s6.js';
import enS7 from './en-s7.js';
import mkS2 from './mk-s2.js';
import mkS3 from './mk-s3.js';
import mkS4 from './mk-s4.js';
import mkS5 from './mk-s5.js';
import mkS6 from './mk-s6.js';
import mkS7 from './mk-s7.js';

export function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const both = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object';
    out[k] = both ? deepMerge(a[k], v) : v;
  }
  return out;
}

export const dicts = { en: [enM2, enM4, enDocs, enM3, enV21, enV22, enV23, enV24, enV25, enV27, enV26, enV213, enV29, enV212, enV210, enV28, enV211, enV214, enV215, enV216, enV217, enV218, enS2, enS3, enS4, enS5, enS6, enS7].reduce(deepMerge, en), mk: [mkM2, mkM4, mkDocs, mkM3, mkV21, mkV22, mkV23, mkV24, mkV25, mkV27, mkV26, mkV213, mkV29, mkV212, mkV210, mkV28, mkV211, mkV214, mkV215, mkV216, mkV217, mkV218, mkS2, mkS3, mkS4, mkS5, mkS6, mkS7].reduce(deepMerge, mk) };
