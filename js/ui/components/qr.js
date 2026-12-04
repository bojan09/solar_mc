import { raw, esc } from '../html.js';

// Renders with the vendored qrcode-generator (global `qrcode`), ECC level Q (25% recovery for dirty field labels).
export function qrMatrix(text) {
  const q = globalThis.qrcode(0, 'Q');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  return { n, dark: (r, c) => q.isDark(r, c) };
}

export function qrSvgString(text, { size = 200, margin = 4, label = '' } = {}) {
  const { n, dark } = qrMatrix(text);
  const total = n + margin * 2;
  const extra = label ? 5 : 0;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dark(r, c)) d += `M${c + margin},${r + margin}h1v1h-1z`;
  const h = Math.round((size * (total + extra)) / total);
  const text_ = label ? `<text x="${total / 2}" y="${total + 2.5}" font-size="3" text-anchor="middle" font-family="monospace" fill="#000">${esc(label)}</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total + extra}" width="${size}" height="${h}" shape-rendering="crispEdges" role="img" aria-label="QR ${esc(label)}"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/>${text_}</svg>`;
}

export const qrSvg = (text, opts) => raw(qrSvgString(text, opts));

export function download(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function downloadSvg(name, text, label) {
  download(`${name}.svg`, new Blob([qrSvgString(text, { size: 512, label })], { type: 'image/svg+xml' }));
}

export async function downloadPng(name, text, label) {
  const url = URL.createObjectURL(new Blob([qrSvgString(text, { size: 1024, label })], { type: 'image/svg+xml' }));
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 1024;
  c.height = img.naturalHeight || 1024;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  download(`${name}.png`, blob);
}
