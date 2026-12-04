// Minimal TrueType reader for PDF embedding (V2.5 P4): metrics, character map and descriptor values. No dependencies.
const u16 = (v, o) => v.getUint16(o), i16 = (v, o) => v.getInt16(o), u32 = (v, o) => v.getUint32(o);

export function parseTtf(buffer) {
  const view = new DataView(buffer instanceof ArrayBuffer ? buffer : buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  const tag0 = u32(view, 0);
  if (tag0 !== 0x00010000 && tag0 !== 0x74727565) throw Object.assign(new Error('not_truetype'), { code: 'not_truetype' });
  const n = u16(view, 4);
  const t = {};
  for (let i = 0; i < n; i++) {
    const o = 12 + i * 16;
    t[String.fromCharCode(view.getUint8(o), view.getUint8(o + 1), view.getUint8(o + 2), view.getUint8(o + 3))] = { offset: u32(view, o + 8), length: u32(view, o + 12) };
  }
  for (const k of ['head', 'hhea', 'hmtx', 'cmap', 'maxp']) if (!t[k]) throw Object.assign(new Error('not_truetype'), { code: 'not_truetype' });
  const head = t.head.offset, hhea = t.hhea.offset;
  const unitsPerEm = u16(view, head + 18);
  const bbox = [i16(view, head + 36), i16(view, head + 38), i16(view, head + 40), i16(view, head + 42)];
  const ascent = i16(view, hhea + 4), descent = i16(view, hhea + 6);
  const nMetrics = u16(view, hhea + 34);
  const numGlyphs = u16(view, t.maxp.offset + 4);
  const advance = (gid) => u16(view, t.hmtx.offset + Math.min(gid, nMetrics - 1) * 4);
  let capHeight = Math.round(ascent * 0.7);
  if (t['OS/2'] && t['OS/2'].length >= 90 && u16(view, t['OS/2'].offset) >= 2) capHeight = i16(view, t['OS/2'].offset + 88) || capHeight;

  // Character map: prefer a full-Unicode subtable (3,10), then BMP (3,1), then Unicode platform.
  const cm = t.cmap.offset;
  const subs = [];
  for (let i = 0; i < u16(view, cm + 2); i++) subs.push({ plat: u16(view, cm + 4 + i * 8), enc: u16(view, cm + 6 + i * 8), off: cm + u32(view, cm + 8 + i * 8) });
  const pick = subs.find((s) => s.plat === 3 && s.enc === 10) || subs.find((s) => s.plat === 3 && s.enc === 1) || subs.find((s) => s.plat === 0);
  if (!pick) throw Object.assign(new Error('no_cmap'), { code: 'no_cmap' });
  const format = u16(view, pick.off);
  let lookup;
  if (format === 4) {
    const segX2 = u16(view, pick.off + 6), seg = segX2 / 2;
    const end = pick.off + 14, start = end + segX2 + 2, delta = start + segX2, range = delta + segX2;
    lookup = (cp) => {
      if (cp > 0xffff) return 0;
      for (let i = 0; i < seg; i++) {
        if (cp > u16(view, end + i * 2)) continue;
        const s = u16(view, start + i * 2);
        if (cp < s) return 0;
        const ro = u16(view, range + i * 2), d = i16(view, delta + i * 2);
        if (ro === 0) return (cp + d) & 0xffff;
        const g = u16(view, range + i * 2 + ro + (cp - s) * 2);
        return g === 0 ? 0 : (g + d) & 0xffff;
      }
      return 0;
    };
  } else if (format === 12) {
    const groups = u32(view, pick.off + 12);
    lookup = (cp) => {
      let lo = 0, hi = groups - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1, o = pick.off + 16 + mid * 12;
        const s = u32(view, o), e = u32(view, o + 4);
        if (cp < s) hi = mid - 1; else if (cp > e) lo = mid + 1; else return u32(view, o + 8) + (cp - s);
      }
      return 0;
    };
  } else throw Object.assign(new Error('cmap_format'), { code: 'cmap_format' });
  const cache = new Map();
  const gidOf = (cp) => { if (!cache.has(cp)) cache.set(cp, lookup(cp)); return cache.get(cp); };
  return { unitsPerEm, bbox, ascent, descent, capHeight, numGlyphs, advance, gidOf, raw: new Uint8Array(view.buffer), hasGlyph: (cp) => gidOf(cp) !== 0 };
}
