// V5.3 Production: monthly energy per plant (from the monitoring portal or meter readings), compared with expected.
//
// Expected = installed kWp × expected yield per kWp per day for that month (Owner's table, North Macedonia defaults)
//            × days in the month.
// Performance index = actual / expected (what the owner asks: "did the plant produce what it should?").
// Performance ratio (PR, IEC 61724) = actual / (kWp × irradiation in kWh/m² for the month): only when irradiation is entered,
// because without measured sunlight a PR cannot be calculated honestly.
import { yieldTable, tariffOf, lossBetween } from './energyLoss.js';
import * as H from './hierarchy.js';
import { parseNumber } from './imports.js';

export const SOURCES = ['meter', 'portal', 'import', 'demo'];
export const UNDER = 0.9; // below 90 % of expected: flagged
export const monthOk = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ''));
export const daysIn = (month) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
export const prodId = (siteId, month) => `prod_${siteId}_${month}`;

export const sites = (repo) => repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
export const siteKwp = (repo, siteId) => H.kwp(repo, siteId);

export function expectedKwh(repo, settings, siteId, month) {
  return Math.round(siteKwp(repo, siteId) * yieldTable(settings)[Number(month.slice(5, 7)) - 1] * daysIn(month));
}

// One row per month: actual, expected, index, specific yield, PR (if irradiation), revenue, estimated stop loss.
export function monthRow(repo, settings, siteId, month, nowIso) {
  const rec = repo.get('production', prodId(siteId, month));
  const exp = expectedKwh(repo, settings, siteId, month);
  const kwp = siteKwp(repo, siteId);
  const from = `${month}-01`;
  const next = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 10);
  const stop = lossBetween(repo, settings, { from, to: next < nowIso.slice(0, 10) ? `${next}T00:00:00Z` : nowIso, siteId, nowIso });
  const kwh = rec ? rec.kwh : null;
  return {
    month, kwh, expected: exp, kwp, record: rec,
    index: kwh != null && exp ? kwh / exp : null,
    specific: kwh != null && kwp ? kwh / kwp : null,
    pr: kwh != null && rec?.irradiation && kwp ? kwh / (kwp * rec.irradiation) : null,
    revenue: kwh != null ? Math.round((kwh / 1000) * tariffOf(settings)) : null,
    stopLossKwh: stop.kwh,
  };
}

// The last n months up to (and including) the current month.
export function lastMonths(todayIso, n = 12) {
  const y = Number(todayIso.slice(0, 4)); const m = Number(todayIso.slice(5, 7));
  return Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1)); return d.toISOString().slice(0, 7); });
}

// Plant summary over months that have a recorded value (a month without data is not counted as zero).
export function summary(repo, settings, siteId, months, nowIso) {
  const rows = months.map((m) => monthRow(repo, settings, siteId, m, nowIso));
  const done = rows.filter((r) => r.kwh != null);
  const kwh = done.reduce((s, r) => s + r.kwh, 0); const exp = done.reduce((s, r) => s + r.expected, 0);
  return { rows, months: done.length, kwh, expected: exp, index: exp ? kwh / exp : null, revenue: done.reduce((s, r) => s + r.revenue, 0), missing: rows.filter((r) => r.kwh == null && r.month < nowIso.slice(0, 7)).length };
}

// ---- File import (portal monthly report or meter sheet) ----
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKC').replace(/[_\-.:()/]+/g, ' ').replace(/\s+/g, ' ').trim();
export const PROD_FIELDS = [
  { key: 'site', required: true, syn: ['plant', 'plant name', 'station', 'station name', 'pv system', 'site', 'planta', 'anlage', 'централа', 'шифра'] },
  { key: 'month', required: true, syn: ['month', 'period', 'date', 'statistical period', 'time', 'mes', 'monat', 'месец', 'период', 'датум'] },
  { key: 'kwh', required: true, syn: ['yield kwh', 'pv yield kwh', 'energy kwh', 'production kwh', 'generation kwh', 'yield', 'energy', 'production', 'generation', 'kwh', 'producción', 'ertrag', 'производство kwh', 'производство', 'енергија'] },
  { key: 'irradiation', syn: ['irradiation kwh m2', 'irradiation', 'global irradiation', 'insolation', 'irradiación', 'einstrahlung', 'зрачење'] },
];
export function guessProdMapping(headers) {
  const hs = headers.map(norm); const used = new Set(); const out = {};
  for (const fd of PROD_FIELDS) {
    const syn = fd.syn.map(norm);
    let i = hs.findIndex((h, k) => !used.has(k) && syn.includes(h));
    if (i < 0) i = hs.findIndex((h, k) => !used.has(k) && h && syn.some((s) => s.length > 3 && h.includes(s)));
    out[fd.key] = i >= 0 ? i : null;
    if (i >= 0) used.add(i);
  }
  return out;
}
// "2026-11", "2026-11-01", "11.2026", "01.11.2026", "2026/11" → "YYYY-MM"
export function parseMonth(v) {
  const s = String(v ?? '').trim();
  let m = /^(\d{4})[-/.](\d{1,2})(?:[-/.]\d{1,2})?/.exec(s);
  if (m) return monthOk(`${m[1]}-${m[2].padStart(2, '0')}`) ? `${m[1]}-${m[2].padStart(2, '0')}` : null;
  m = /^(?:\d{1,2}[./])?(\d{1,2})[./](\d{4})$/.exec(s);
  if (m) return monthOk(`${m[2]}-${m[1].padStart(2, '0')}`) ? `${m[2]}-${m[1].padStart(2, '0')}` : null;
  return null;
}
export const parseKwh = (v) => { const n = parseNumber(v); return n === '' || n === null || n < 0 ? null : n; };
// Plant by code, then by name.
export function matchSite(repo, v) {
  const k = String(v || '').trim().toLowerCase();
  if (!k) return null;
  return sites(repo).find((s) => s.code.toLowerCase() === k) || sites(repo).find((s) => String(s.name || '').toLowerCase() === k) || null;
}

// ---- Demo production for the synthetic plants: expected × weather variation, minus a little for soiling. ----
export function demoProduction(positions, kwpOf, todayIso, orgId, settings, rand = Math.random) {
  const out = [];
  const months = lastMonths(todayIso, 13).slice(0, 12); // the 12 completed months before the current one
  for (const s of positions.filter((p) => p.kind === 'site')) {
    const kwp = kwpOf(s.id);
    if (!kwp) continue;
    for (const month of months) {
      const exp = kwp * yieldTable(settings)[Number(month.slice(5, 7)) - 1] * daysIn(month);
      const weather = 0.86 + rand() * 0.2; // cloudier or sunnier than typical
      const soiling = s.code === 'KV01' ? 0.9 : 1; // one plant with a visible problem
      const irr = Math.round((yieldTable(settings)[Number(month.slice(5, 7)) - 1] * daysIn(month) / 0.82) * weather * 10) / 10;
      out.push({ id: prodId(s.id, month), orgId, siteId: s.id, month, kwh: Math.round(exp * weather * soiling * 0.98), irradiation: irr, source: 'demo', note: '', createdAt: `${month}-28T12:00:00.000Z`, createdBy: 'system', updatedAt: `${month}-28T12:00:00.000Z` });
    }
  }
  return out;
}
