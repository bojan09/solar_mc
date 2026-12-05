import { toCsv } from '../core/csv.js';

// Hands a generated file to the user only after the export has been authorised and logged (action export.record).
const MIME = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv', pdf: 'application/pdf' };

export function bytesToDataUrl(bytes, mime) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}
export function save(name, bytes, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const fileStamp = (app) => app.clock.todayIso();

// Returns the recorded operation or null (when refused; the action has already told the user why).
export function deliver(app, { format, name, bytes, scope = {}, counts = {}, note = '' }) {
  const r = app.run('export.record', { format, generatedName: name, dataUrl: bytesToDataUrl(bytes, MIME[format]), scope, counts, note });
  if (!r.ok) return null;
  save(name, bytes, MIME[format]);
  return r.result;
}
export function deliverCsv(app, name, rows, { datasets = [], sites = [], filters = {} } = {}) {
  const bytes = new TextEncoder().encode(toCsv(rows));
  const res = deliver(app, { format: 'csv', name, bytes, scope: { datasets, sites, filters }, counts: { processed: Math.max(0, rows.length - 1) } });
  if (res) app.toast(app.t('exp.done', { number: res.number }));
  return res;
}

export const dataUrlToBytes = (u) => Uint8Array.from(atob(String(u).slice(String(u).indexOf(',') + 1)), (c) => c.charCodeAt(0));
export const humanSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
