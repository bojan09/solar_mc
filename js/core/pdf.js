// Minimal PDF writer (V2.13): one full-page grayscale image per page, Flate-compressed. No dependencies.
// pages: [{ wPt, hPt, width, height, gray: Uint8Array(width*height) }]
const enc = new TextEncoder();

export async function deflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function buildPdf(pages, { title = 'Labels' } = {}) {
  const chunks = [];
  const offsets = [];
  let pos = 0;
  const push = (b) => { const u = typeof b === 'string' ? enc.encode(b) : b; chunks.push(u); pos += u.length; };
  const obj = (n, body, stream) => {
    offsets[n] = pos;
    push(`${n} 0 obj\n${body}\n`);
    if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
    push('endobj\n');
  };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const n = pages.length;
  // 1 catalog, 2 pages, 3 info; per page i: page 4+3i, content 5+3i, image 6+3i
  const kids = pages.map((_, i) => `${4 + 3 * i} 0 R`).join(' ');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
  obj(3, `<< /Title (${String(title).replace(/[()\\]/g, '\\$&').replace(/[^\x20-\x7e]/g, '?')}) /Producer (SolarOps) >>`);
  for (let i = 0; i < n; i++) {
    const p = pages[i];
    const w = +p.wPt.toFixed(2), h = +p.hPt.toFixed(2);
    obj(4 + 3 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${6 + 3 * i} 0 R >> >> /Contents ${5 + 3 * i} 0 R >>`);
    const content = enc.encode(`q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`);
    obj(5 + 3 * i, `<< /Length ${content.length} >>`, content);
    const data = await deflate(p.gray);
    obj(6 + 3 * i, `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${data.length} >>`, data);
  }
  const total = 4 + 3 * n;
  const xref = pos;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let k = 1; k < total; k++) x += `${String(offsets[k]).padStart(10, '0')} 00000 n \n`;
  push(x);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(pos);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

export const mmToPt = (mm) => (mm * 72) / 25.4;
