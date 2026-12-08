// Minimal .xlsx reader (first sheet → string[][]). No dependencies: zip central directory + DecompressionStream.
// Guards against oversized and zip-bomb inputs. Legacy .xls (OLE) and encrypted workbooks are rejected.
export const LIMITS = { fileBytes: 10 * 1024 * 1024, totalUncompressed: 60 * 1024 * 1024, rows: 20000 };

const fail = (code) => Object.assign(new Error(code), { code });
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000;
const utf8 = new TextDecoder('utf-8');

function entries(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) throw fail('xls_legacy');
  if (b[0] !== 0x50 || b[1] !== 0x4b) throw fail('not_xlsx');
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw fail('not_xlsx');
  const count = u16(b, eocd + 10);
  let p = u32(b, eocd + 16);
  const out = new Map();
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > b.length || u32(b, p) !== 0x02014b50) throw fail('not_xlsx');
    const method = u16(b, p + 10), csize = u32(b, p + 20), usize = u32(b, p + 24);
    const nlen = u16(b, p + 28), xlen = u16(b, p + 30), clen = u16(b, p + 32), local = u32(b, p + 42);
    const name = utf8.decode(b.subarray(p + 46, p + 46 + nlen));
    total += usize;
    if (total > LIMITS.totalUncompressed) throw fail('file_too_large');
    out.set(name, { method, csize, usize, local });
    p += 46 + nlen + xlen + clen;
  }
  return { b, out };
}

async function inflateRaw(data, max) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { await reader.cancel(); throw fail('file_too_large'); }
    parts.push(value);
  }
  const all = new Uint8Array(n);
  let o = 0;
  for (const x of parts) { all.set(x, o); o += x.length; }
  return all;
}

async function read(zip, name) {
  const e = zip.out.get(name);
  if (!e) return null;
  const { b } = zip;
  const start = e.local + 30 + u16(b, e.local + 26) + u16(b, e.local + 28);
  const data = b.subarray(start, start + e.csize);
  if (e.method === 0) return utf8.decode(data);
  if (e.method !== 8) throw fail('not_xlsx');
  return utf8.decode(await inflateRaw(data, Math.min(LIMITS.totalUncompressed, e.usize + 1024)));
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unxml = (s) => String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e]);
const attr = (s, name) => { const m = new RegExp(`\\b${name}="([^"]*)"`).exec(s); return m ? unxml(m[1]) : null; };
const texts = (s) => { let out = ''; for (const m of s.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)) out += unxml(m[1]); return out; };

// Column letters → 0-based index.
const colIndex = (ref) => { let n = 0; for (const ch of ref) { const c = ch.charCodeAt(0); if (c < 65 || c > 90) break; n = n * 26 + (c - 64); } return n - 1; };

const BUILTIN_DATE = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
const isDateFormat = (code) => /[dmyhs]/i.test(String(code).replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''));

// keepTime (V5.2, alarm exports): a date with a time of day becomes "YYYY-MM-DD HH:MM:SS" (the sheet's own clock, no zone).
export function serialToIso(v, date1904 = false, keepTime = false) {
  const ms = Math.round((Number(v) - (date1904 ? -1462 : 0) - 25569) * 86400000);
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return String(v);
  const iso = d.toISOString();
  return keepTime && Number(v) % 1 !== 0 ? `${iso.slice(0, 10)} ${iso.slice(11, 19)}` : iso.slice(0, 10);
}

export async function readXlsx(buffer, { sheet: sheetNo = 0, keepTime = false } = {}) {
  if (buffer.byteLength > LIMITS.fileBytes) throw fail('file_too_large');
  const zip = entries(buffer);
  if (zip.out.has('EncryptedPackage')) throw fail('xlsx_encrypted');
  const wb = await read(zip, 'xl/workbook.xml');
  if (!wb) throw fail('not_xlsx');
  const date1904 = /<workbookPr\b[^>]*\bdate1904="(1|true)"/.test(wb);
  const firstSheet = [...wb.matchAll(/<sheet\b([^>]*)\/?>/g)][sheetNo];
  const rid = firstSheet ? attr(firstSheet[1], 'r:id') : null;
  const rels = (await read(zip, 'xl/_rels/workbook.xml.rels')) || '';
  let target = 'worksheets/sheet1.xml';
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) if (attr(m[1], 'Id') === rid) target = attr(m[1], 'Target');
  const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
  const sheet = await read(zip, path);
  if (!sheet) throw fail('not_xlsx');

  const shared = [];
  const ss = await read(zip, 'xl/sharedStrings.xml');
  if (ss) for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(texts(m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')));

  const dateStyles = new Set();
  const styles = await read(zip, 'xl/styles.xml');
  if (styles) {
    const custom = new Map();
    for (const m of styles.matchAll(/<numFmt\b([^>]*)\/?>/g)) custom.set(Number(attr(m[1], 'numFmtId')), attr(m[1], 'formatCode'));
    const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles);
    if (xfs) [...xfs[1].matchAll(/<xf\b([^>]*?)\/?>/g)].forEach((m, i) => {
      const id = Number(attr(m[1], 'numFmtId') || 0);
      if (BUILTIN_DATE.has(id) || (custom.has(id) && isDateFormat(custom.get(id)))) dateStyles.add(i);
    });
  }

  const rows = [];
  for (const rm of sheet.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = Number(attr(rm[1], 'r')) || rows.length + 1;
    if (r > LIMITS.rows + 1) throw fail('too_many_rows');
    const cells = [];
    for (const cm of (rm[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const a = cm[1], body = cm[2] || '';
      const ref = attr(a, 'r');
      const ci = ref ? colIndex(ref) : cells.length;
      const t = attr(a, 't');
      const vm = /<v>([^<]*)<\/v>/.exec(body);
      const v = vm ? unxml(vm[1]) : '';
      let val;
      if (t === 's') val = shared[Number(v)] ?? '';
      else if (t === 'inlineStr') val = texts(body);
      else if (t === 'b') val = v === '1' ? 'TRUE' : v === '' ? '' : 'FALSE';
      else if (t === 'str' || t === 'e') val = v;
      else if (v !== '' && dateStyles.has(Number(attr(a, 's')))) val = serialToIso(v, date1904, keepTime);
      else val = v;
      if (ci >= 0 && ci < 16384) cells[ci] = val;
    }
    const full = Array.from({ length: cells.length }, (_, i) => cells[i] ?? '');
    while (rows.length < r - 1) rows.push([]);
    rows.push(full);
  }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}
