// Minimal ZIP reader (V2.5 P5): stored and deflated entries, CRC and size checks, zip-bomb limits. No dependencies.
import { crc32 } from './zip.js';

export const ZIP_LIMITS = { entries: 600, totalUncompressed: 600 * 1024 * 1024 };
const fail = (code) => Object.assign(new Error(code), { code });
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000;
const utf8 = new TextDecoder('utf-8', { fatal: false });

export function listZip(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw fail('not_zip');
  const n = u16(b, eocd + 10), cdSize = u32(b, eocd + 12), cdOff = u32(b, eocd + 16);
  if (n > ZIP_LIMITS.entries || cdOff + cdSize > b.length) throw fail('zip_corrupt');
  const out = new Map();
  let p = cdOff, total = 0;
  for (let i = 0; i < n; i++) {
    if (u32(b, p) !== 0x02014b50) throw fail('zip_corrupt');
    const method = u16(b, p + 10), crc = u32(b, p + 16), csize = u32(b, p + 20), usize = u32(b, p + 24), nl = u16(b, p + 28), el = u16(b, p + 30), cl = u16(b, p + 32), off = u32(b, p + 42);
    const name = utf8.decode(b.subarray(p + 46, p + 46 + nl));
    total += usize;
    if (total > ZIP_LIMITS.totalUncompressed) throw fail('zip_too_large');
    out.set(name, { name, method, crc, csize, usize, off });
    p += 46 + nl + el + cl;
  }
  return { bytes: b, entries: out };
}

async function inflateRaw(data, limit) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) throw fail('zip_too_large');
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

export async function extract(zip, name) {
  const e = zip.entries.get(name);
  if (!e) return null;
  const b = zip.bytes;
  if (u32(b, e.off) !== 0x04034b50) throw fail('zip_corrupt');
  const start = e.off + 30 + u16(b, e.off + 26) + u16(b, e.off + 28);
  const raw = b.subarray(start, start + e.csize);
  if (raw.length !== e.csize) throw fail('zip_corrupt');
  let data;
  if (e.method === 0) data = raw;
  else if (e.method === 8) data = await inflateRaw(raw, e.usize + 1024);
  else throw fail('zip_method');
  if (data.length !== e.usize || crc32(data) !== e.crc) throw fail('zip_crc');
  return data;
}
