// V5 PDF text reader (no dependencies). Reads the text a PDF actually contains: content streams (uncompressed or
// FlateDecode), literal "(…) Tj/TJ" strings and hex "<…>" strings mapped through the fonts' ToUnicode tables.
// Scanned drawings (images) contain no text: the result then says so and nothing is guessed.
export const LIMITS = { bytes: 25 * 1024 * 1024, streams: 4000, inflated: 60 * 1024 * 1024 };

const latin1 = (u8, a = 0, b = u8.length) => { let s = ''; for (let i = a; i < b; i += 1) s += String.fromCharCode(u8[i]); return s; };

async function inflate(u8, budget) {
  for (const fmt of ['deflate', 'deflate-raw']) {
    try {
      const out = [];
      let n = 0;
      const reader = new Blob([u8]).stream().pipeThrough(new DecompressionStream(fmt)).getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        n += value.length;
        if (n > budget) { reader.cancel(); break; }
        out.push(value);
      }
      const all = new Uint8Array(n); let o = 0; for (const c of out) { all.set(c.subarray(0, Math.min(c.length, n - o)), o); o += c.length; }
      return all;
    } catch { /* try the next format */ }
  }
  return null;
}

// All streams with their dictionaries, decoded where possible.
async function streams(u8) {
  const text = latin1(u8);
  const out = [];
  let used = 0;
  const re = /(?<!end)stream\r?\n/g;
  let m;
  while ((m = re.exec(text)) && out.length < LIMITS.streams) {
    const start = m.index + m[0].length;
    const end = text.indexOf('endstream', start);
    if (end < 0) break;
    const dictStart = text.lastIndexOf('<<', m.index);
    const dict = dictStart >= 0 ? text.slice(dictStart, m.index) : '';
    // exact length when the dictionary states it directly; otherwise drop the end-of-line before "endstream"
    const len = dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/);
    let stop = end;
    if (len && start + Number(len[1]) <= end) stop = start + Number(len[1]);
    else { while (stop > start && (u8[stop - 1] === 10 || u8[stop - 1] === 13)) stop -= 1; }
    let data = u8.subarray(start, stop);
    if (/\/FlateDecode/.test(dict)) {
      data = await inflate(data, LIMITS.inflated - used);
      if (!data) { re.lastIndex = end + 9; continue; }
    } else if (/\/(DCTDecode|JPXDecode|CCITTFaxDecode|JBIG2Decode)/.test(dict)) { re.lastIndex = end + 9; continue; } // images
    used += data.length;
    out.push({ dict, data: latin1(data) });
    re.lastIndex = end + 9;
  }
  return out;
}

// ToUnicode CMaps: bfchar and bfrange entries merged into one table (enough for searching codes and serials).
function cmapTable(cmaps) {
  const map = new Map();
  const hex = (h) => parseInt(h, 16);
  const uni = (h) => { let s = ''; for (let i = 0; i + 4 <= h.length; i += 4) s += String.fromCharCode(hex(h.slice(i, i + 4))); return s || String.fromCharCode(hex(h)); };
  for (const c of cmaps) {
    for (const b of c.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const p of b[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) map.set(p[1].toUpperCase(), uni(p[2]));
    for (const b of c.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
      for (const p of b[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
        const lo = hex(p[1]), hi = hex(p[2]), w = p[1].length;
        let u = hex(p[3]);
        for (let k = lo; k <= hi && k - lo < 65536; k += 1, u += 1) map.set(k.toString(16).toUpperCase().padStart(w, '0'), String.fromCharCode(u));
      }
    }
  }
  return map;
}

function literal(s) {
  return s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (m, e) => ({ n: '\n', r: '\r', t: '\t', b: '', f: '', '(': '(', ')': ')', '\\': '\\' }[e] ?? String.fromCharCode(parseInt(e, 8))));
}

function decodeHex(h, map) {
  h = h.replace(/\s+/g, '').toUpperCase();
  if (map.size) {
    let s = '';
    for (let i = 0; i < h.length;) {
      const four = h.slice(i, i + 4), two = h.slice(i, i + 2);
      if (map.has(four)) { s += map.get(four); i += 4; } else if (map.has(two)) { s += map.get(two); i += 2; } else { i += 2; }
    }
    if (s) return s;
  }
  let s = ''; for (let i = 0; i + 2 <= h.length; i += 2) s += String.fromCharCode(parseInt(h.slice(i, i + 2), 16));
  return s;
}

function contentText(data, map) {
  const lines = [];
  let line = '';
  const tokens = data.matchAll(/\[((?:\\.|[^\]])*)\]\s*TJ|\(((?:\\.|[^\\)])*)\)\s*(?:Tj|'|")|<([0-9a-fA-F\s]+)>\s*Tj|(T\*|Td|TD|Tm|ET)\b/g);
  for (const t of tokens) {
    if (t[4]) { if (line.trim()) lines.push(line.trim()); line = ''; continue; }
    if (t[2] !== undefined) line += literal(t[2]);
    else if (t[3] !== undefined) line += decodeHex(t[3], map);
    else if (t[1] !== undefined) for (const p of t[1].matchAll(/\(((?:\\.|[^\\)])*)\)|<([0-9a-fA-F\s]+)>|(-?\d+(?:\.\d+)?)/g)) {
      if (p[1] !== undefined) line += literal(p[1]);
      else if (p[2] !== undefined) line += decodeHex(p[2], map);
      else if (Number(p[3]) < -200) line += ' ';
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

// → { ok, text, lines, pages, images, reason }
export async function pdfText(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8.length > LIMITS.bytes) return { ok: false, reason: 'file_too_large', text: '', lines: [] };
  if (latin1(u8, 0, 5) !== '%PDF-') return { ok: false, reason: 'not_pdf', text: '', lines: [] };
  if (/\/Encrypt\b/.test(latin1(u8, Math.max(0, u8.length - 4096)))) return { ok: false, reason: 'encrypted', text: '', lines: [] };
  const all = await streams(u8);
  const map = cmapTable(all.filter((s) => /begincmap/.test(s.data)).map((s) => s.data));
  const lines = all.filter((s) => !/begincmap/.test(s.data) && /\b(BT|Tj|TJ)\b/.test(s.data)).flatMap((s) => contentText(s.data, map));
  const pages = (latin1(u8).match(/\/Type\s*\/Page\b/g) || []).length;
  const images = (latin1(u8).match(/\/Subtype\s*\/Image\b/g) || []).length;
  const text = lines.join('\n');
  return { ok: true, text, lines, pages, images, reason: text.trim() ? '' : images ? 'scanned' : 'no_text' };
}
