// Text PDF writer with embedded TrueType fonts and a small layout engine (V2.5 P4). No dependencies.
// Output: selectable, searchable text (Type0 / Identity-H with a ToUnicode map), tables with repeated headers, page header and footer.
import { deflate } from './pdf.js';
import { parseTtf } from './ttf.js';

const enc = new TextEncoder();
const MM = 72 / 25.4;
export const PAGE = { A4: [595.28, 841.89] };
const f2 = (n) => (Math.round(n * 100) / 100).toString();
const hex4 = (n) => n.toString(16).padStart(4, '0');
const hexColor = (c) => c.map((v) => f2(v)).join(' ');
const COLORS = { text: [0.09, 0.09, 0.11], muted: [0.38, 0.4, 0.45], head: [0.12, 0.23, 0.37], headText: [1, 1, 1], zebra: [0.95, 0.96, 0.98], line: [0.8, 0.82, 0.86] };

// A loaded font tracks which glyphs a document used (for widths and the ToUnicode map).
export function loadFont(bytes, name) {
  const ttf = parseTtf(bytes);
  const used = new Map(); // gid -> code point
  const width = (text, size) => { let w = 0; for (const ch of String(text)) w += ttf.advance(ttf.gidOf(ch.codePointAt(0))); return (w * size) / ttf.unitsPerEm; };
  const encode = (text) => { let h = ''; for (const ch of String(text)) { const cp = ch.codePointAt(0); const g = ttf.gidOf(cp); used.set(g, g ? cp : 0xfffd); h += hex4(g); } return h; };
  return { name, ttf, used, width, encode };
}

function wrap(font, text, size, maxW) {
  const out = [];
  for (const para of String(text ?? '').split(/\r?\n/)) {
    let line = '';
    const push = () => { out.push(line); line = ''; };
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const cand = line ? `${line} ${word}` : word;
      if (font.width(cand, size) <= maxW) { line = cand; continue; }
      if (line) push();
      if (font.width(word, size) <= maxW) { line = word; continue; }
      let chunk = '';
      for (const ch of word) { if (font.width(chunk + ch, size) > maxW && chunk) { out.push(chunk); chunk = ch; } else chunk += ch; }
      line = chunk;
    }
    out.push(line);
  }
  return out.length ? out : [''];
}

export class PdfDoc {
  constructor({ regular, bold, orientation = 'portrait', title = '', company = '', subtitle = '', footerLeft = '', pageLabel = (n, t) => `${n} / ${t}`, margin = 14 }) {
    this.f = { regular, bold };
    const [w, h] = PAGE.A4;
    this.W = orientation === 'landscape' ? h : w; this.H = orientation === 'landscape' ? w : h;
    this.m = margin * MM;
    this.meta = { title, company, subtitle, footerLeft, pageLabel };
    this.pages = [];
    this.newPage();
  }
  get cw() { return this.W - this.m * 2; }
  get top() { return this.H - this.m - 30; }   // below the running header
  get bottom() { return this.m + 16; }         // above the footer
  newPage() {
    this.cur = { ops: [] };
    this.pages.push(this.cur);
    this.y = this.top;
    const { company, title } = this.meta;
    this.text(company, this.m, this.H - this.m - 8, { font: 'bold', size: 10 });
    this.text(title, this.W - this.m - this.f.regular.width(title, 9), this.H - this.m - 8, { size: 9, color: COLORS.muted });
    this.line(this.m, this.H - this.m - 14, this.W - this.m, this.H - this.m - 14);
  }
  ensure(h) { if (this.y - h < this.bottom) this.newPage(); }
  // ---- primitives ----
  text(str, x, y, { font = 'regular', size = 9, color = COLORS.text } = {}) {
    if (str === '' || str === null || str === undefined) return;
    const F = this.f[font];
    this.cur.ops.push(`${hexColor(color)} rg BT /${font === 'bold' ? 'F2' : 'F1'} ${f2(size)} Tf 1 0 0 1 ${f2(x)} ${f2(y)} Tm <${F.encode(str)}> Tj ET`);
  }
  rect(x, y, w, h, color) { this.cur.ops.push(`${hexColor(color)} rg ${f2(x)} ${f2(y)} ${f2(w)} ${f2(h)} re f`); }
  line(x1, y1, x2, y2, color = COLORS.line, w = 0.5) { this.cur.ops.push(`${hexColor(color)} RG ${w} w ${f2(x1)} ${f2(y1)} m ${f2(x2)} ${f2(y2)} l S`); }
  // ---- blocks ----
  spacer(h = 6) { this.y -= h; }
  title(str, sub = '') {
    this.ensure(40);
    for (const l of wrap(this.f.bold, str, 17, this.cw)) { this.y -= 17; this.text(l, this.m, this.y, { font: 'bold', size: 17, color: COLORS.head }); this.y -= 3; }
    if (sub) for (const l of wrap(this.f.regular, sub, 9, this.cw)) { this.y -= 11; this.text(l, this.m, this.y, { size: 9, color: COLORS.muted }); }
    this.y -= 8;
  }
  heading(str) {
    this.ensure(70); // keeps a heading together with the start of what follows
    this.y -= 18;
    this.text(str, this.m, this.y, { font: 'bold', size: 11, color: COLORS.head });
    this.line(this.m, this.y - 4, this.W - this.m, this.y - 4, COLORS.head, 0.8);
    this.y -= 8;
  }
  paragraph(str, { size = 9, color = COLORS.text } = {}) {
    for (const l of wrap(this.f.regular, str, size, this.cw)) { this.ensure(size + 4); this.y -= size + 3; this.text(l, this.m, this.y, { size, color }); }
    this.y -= 4;
  }
  // rows: [[label, value]]; laid out in `cols` columns of label/value pairs.
  kv(rows, { cols = 2 } = {}) {
    const colW = this.cw / cols, lw = colW * 0.38, vw = colW * 0.62 - 6, size = 9;
    for (let i = 0; i < rows.length; i += cols) {
      const cells = rows.slice(i, i + cols).map(([k, v]) => ({ k, lines: wrap(this.f.regular, v === '' || v === null || v === undefined ? '—' : String(v), size, vw), kl: wrap(this.f.regular, k, size, lw - 4) }));
      const h = Math.max(...cells.map((c) => Math.max(c.lines.length, c.kl.length))) * (size + 2.5) + 3;
      this.ensure(h);
      cells.forEach((c, j) => {
        const x = this.m + j * colW;
        c.kl.forEach((l, n) => this.text(l, x, this.y - (n + 1) * (size + 2.5) + 2, { size, color: COLORS.muted }));
        c.lines.forEach((l, n) => this.text(l, x + lw, this.y - (n + 1) * (size + 2.5) + 2, { size }));
      });
      this.y -= h;
    }
    this.y -= 4;
  }
  // columns: [{ label, w (relative), align: 'left'|'right' }]; rows: arrays of display strings.
  table(columns, rows, { size = 8, empty = '' } = {}) {
    const total = columns.reduce((s, c) => s + (c.w || 1), 0);
    const widths = columns.map((c) => ((c.w || 1) / total) * this.cw);
    const pad = 3, lh = size + 2;
    const header = () => {
      const lines = columns.map((c, i) => wrap(this.f.bold, c.label, size, widths[i] - pad * 2));
      const h = Math.max(...lines.map((l) => l.length)) * lh + pad * 2;
      this.ensure(h + lh + pad * 2);
      this.rect(this.m, this.y - h, this.cw, h, COLORS.head);
      let x = this.m;
      columns.forEach((c, i) => { lines[i].forEach((l, n) => this.text(l, c.align === 'right' ? x + widths[i] - pad - this.f.bold.width(l, size) : x + pad, this.y - pad - (n + 1) * lh + 3, { font: 'bold', size, color: COLORS.headText })); x += widths[i]; });
      this.y -= h;
    };
    header();
    if (!rows.length && empty) { this.paragraph(empty, { color: COLORS.muted }); return; }
    rows.forEach((row, ri) => {
      const cells = columns.map((c, i) => wrap(this.f.regular, row[i] === '' || row[i] === null || row[i] === undefined ? '' : String(row[i]), size, widths[i] - pad * 2));
      const h = Math.max(...cells.map((l) => l.length)) * lh + pad * 2 - 1;
      if (this.y - h < this.bottom) { this.newPage(); header(); }
      if (ri % 2) this.rect(this.m, this.y - h, this.cw, h, COLORS.zebra);
      let x = this.m;
      columns.forEach((c, i) => { cells[i].forEach((l, n) => this.text(l, c.align === 'right' ? x + widths[i] - pad - this.f.regular.width(l, size) : x + pad, this.y - pad - (n + 1) * lh + 3, { size })); x += widths[i]; });
      this.y -= h;
    });
    this.line(this.m, this.y, this.W - this.m, this.y);
    this.y -= 6;
  }

  // ---- output ----
  async build() {
    const total = this.pages.length;
    this.pages.forEach((p, i) => {
      this.cur = p;
      this.line(this.m, this.m + 8, this.W - this.m, this.m + 8);
      this.text(this.meta.footerLeft, this.m, this.m - 2, { size: 8, color: COLORS.muted });
      const label = this.meta.pageLabel(i + 1, total);
      this.text(label, this.W - this.m - this.f.regular.width(label, 8), this.m - 2, { size: 8, color: COLORS.muted });
    });
    const chunks = [];
    const offsets = [];
    let pos = 0;
    const push = (b) => { const u = typeof b === 'string' ? enc.encode(b) : b; chunks.push(u); pos += u.length; };
    const obj = (n, body, stream) => { offsets[n] = pos; push(`${n} 0 obj\n${body}\n`); if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); } push('endobj\n'); };
    const fonts = [['regular', 'F1'], ['bold', 'F2']];
    const base = 4;                                  // 1 catalog, 2 pages, 3 info, then 5 objects per font
    const fontNo = (i) => base + i * 5;
    const pageBase = base + fonts.length * 5;
    const kids = this.pages.map((_, i) => `${pageBase + i * 2} 0 R`).join(' ');
    push('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${total} >>`);
    const info = (s) => `<FEFF${[...String(s)].map((ch) => { const c = ch.codePointAt(0); return c > 0xffff ? hex4(0xd800 + ((c - 0x10000) >> 10)) + hex4(0xdc00 + ((c - 0x10000) & 0x3ff)) : hex4(c); }).join('')}>`; // UTF-16BE text string
    obj(3, `<< /Title ${info(this.meta.title)} /Producer (SolarOps) >>`);
    for (let i = 0; i < fonts.length; i++) {
      const F = this.f[fonts[i][0]];
      const n = fontNo(i), ttf = F.ttf, s = 1000 / ttf.unitsPerEm;
      const gids = [...F.used.keys()].sort((a, b) => a - b);
      const w = gids.map((g) => `${g} [${Math.round(ttf.advance(g) * s)}]`).join(' ');
      const font = await deflate(ttf.raw);
      const cmap = ['/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange'];
      for (let k = 0; k < gids.length; k += 100) {
        const part = gids.slice(k, k + 100);
        cmap.push(`${part.length} beginbfchar ${part.map((g) => { const cp = F.used.get(g); const u = cp > 0xffff ? hex4(0xd800 + ((cp - 0x10000) >> 10)) + hex4(0xdc00 + ((cp - 0x10000) & 0x3ff)) : hex4(cp); return `<${hex4(g)}> <${u}>`; }).join(' ')} endbfchar`);
      }
      cmap.push('endcmap CMapName currentdict /CMap defineresource pop end end');
      const tu = await deflate(enc.encode(cmap.join('\n')));
      const psName = `SolarOps-${F.name}`;
      obj(n, `<< /Type /Font /Subtype /Type0 /BaseFont /${psName} /Encoding /Identity-H /DescendantFonts [${n + 1} 0 R] /ToUnicode ${n + 4} 0 R >>`);
      obj(n + 1, `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${psName} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${n + 2} 0 R /CIDToGIDMap /Identity /DW 1000 /W [${w}] >>`);
      obj(n + 2, `<< /Type /FontDescriptor /FontName /${psName} /Flags 32 /FontBBox [${ttf.bbox.map((v) => Math.round(v * s)).join(' ')}] /ItalicAngle 0 /Ascent ${Math.round(ttf.ascent * s)} /Descent ${Math.round(ttf.descent * s)} /CapHeight ${Math.round(ttf.capHeight * s)} /StemV 80 /FontFile2 ${n + 3} 0 R >>`);
      obj(n + 3, `<< /Length ${font.length} /Length1 ${ttf.raw.length} /Filter /FlateDecode >>`, font);
      obj(n + 4, `<< /Length ${tu.length} /Filter /FlateDecode >>`, tu);
    }
    const res = `<< /Font << /F1 ${fontNo(0)} 0 R /F2 ${fontNo(1)} 0 R >> >>`;
    for (let i = 0; i < total; i++) {
      const content = await deflate(enc.encode(this.pages[i].ops.join('\n')));
      obj(pageBase + i * 2, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f2(this.W)} ${f2(this.H)}] /Resources ${res} /Contents ${pageBase + i * 2 + 1} 0 R >>`);
      obj(pageBase + i * 2 + 1, `<< /Length ${content.length} /Filter /FlateDecode >>`, content);
    }
    const count = pageBase + total * 2;
    const xref = pos;
    push(`xref\n0 ${count}\n0000000000 65535 f \n`);
    for (let n = 1; n < count; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
    push(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }
}
