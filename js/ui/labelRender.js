// Label rendering (V2.13): canvas at 300 dpi → grayscale pages → PDF, or single-label PNGs → ZIP.
import { qrMatrix } from './components/qr.js';
import { paginate, LAYOUTS } from '../domain/labels.js';
import { buildPdf, mmToPt } from '../core/pdf.js';
import { buildZip } from '../core/zip.js';

const DPI = 300;
const px = (mm) => Math.round((mm / 25.4) * DPI);
const FONT = '"IBM Plex Sans", "Segoe UI", Roboto, Arial, sans-serif';

function fit(ctx, text, maxW, size, weight = 400, min = 10) {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (s > min && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = `${weight} ${s}px ${FONT}`; }
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

// One label inside slot (pixel rect). QR on the left, text on the right.
export function drawLabel(ctx, { x, y, w, h }, label, url) {
  const pad = px(2);
  const q = qrMatrix(url);
  const quiet = 2;
  const side = Math.min(h - 2 * pad, Math.floor(w * 0.48));
  const mod = Math.floor(side / (q.n + quiet * 2));
  const qs = mod * (q.n + quiet * 2);
  const qx = x + pad, qy = y + Math.round((h - qs) / 2);
  ctx.fillStyle = '#000';
  for (let r = 0; r < q.n; r++) for (let c = 0; c < q.n; c++) if (q.dark(r, c)) ctx.fillRect(qx + (c + quiet) * mod, qy + (r + quiet) * mod, mod, mod);
  const tx = qx + qs + px(1.5), tw = x + w - pad - tx;
  const lines = [[label.title, 700, 0.2], [label.line1, 400, 0.12], [label.line2, 400, 0.11], [label.line3, 400, 0.11]].filter(([s]) => s);
  let ty = y + pad;
  ctx.textBaseline = 'top';
  for (const [text, weight, rel] of lines) {
    const size = Math.round(h * rel);
    const t = fit(ctx, String(text), tw, size, weight);
    ctx.fillText(t, tx, ty);
    ty += Math.round(size * 1.25);
    if (ty > y + h - pad - Math.round(h * 0.09)) break;
  }
  if (label.company) {
    const size = Math.round(h * 0.08);
    ctx.fillStyle = '#444';
    ctx.fillText(fit(ctx, label.company, tw, size, 400, 8), tx, y + h - pad - size);
    ctx.fillStyle = '#000';
  }
}

function canvas(wPx, hPx) {
  const c = document.createElement('canvas');
  c.width = wPx; c.height = hPx;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, wPx, hPx);
  return { c, ctx };
}

// labels: [{ ...labelFor(), url }]
export async function labelsPdf(labels, layoutId, title) {
  const L = LAYOUTS[layoutId];
  const pages = [];
  for (const page of paginate(labels, layoutId)) {
    const { c, ctx } = canvas(px(L.page[0]), px(L.page[1]));
    for (const s of page) drawLabel(ctx, { x: px(s.x), y: px(s.y), w: px(s.w), h: px(s.h) }, s.item, s.item.url);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    const gray = new Uint8Array(c.width * c.height);
    for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = data[i];
    pages.push({ wPt: mmToPt(L.page[0]), hPt: mmToPt(L.page[1]), width: c.width, height: c.height, gray });
    await new Promise((r) => setTimeout(r, 0)); // keep the UI responsive between pages
  }
  return new Blob([await buildPdf(pages, { title })], { type: 'application/pdf' });
}

export async function labelPng(label) {
  const L = LAYOUTS.single_50x30;
  const { c, ctx } = canvas(px(L.page[0]), px(L.page[1]));
  drawLabel(ctx, { x: 0, y: 0, w: c.width, h: c.height }, label, label.url);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}

export async function labelsZip(labels) {
  const files = [];
  const used = new Set();
  for (const l of labels) {
    const blob = await labelPng(l);
    let name = `${String(l.title).replace(/[^\w.-]+/g, '_')}.png`;
    for (let k = 2; used.has(name); k++) name = `${String(l.title).replace(/[^\w.-]+/g, '_')}-${k}.png`;
    used.add(name);
    files.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
  }
  return new Blob([buildZip(files)], { type: 'application/zip' });
}
