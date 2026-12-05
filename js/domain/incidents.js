import * as H from './hierarchy.js';

// V4.6 incidents and downtime. Downtime is always calculated from recorded start and end timestamps; overlapping records for the
// same scope are merged so the same hour is never counted twice.
export const CLASSES = ['equipment_failure', 'maintenance_interruption', 'grid', 'weather', 'safety', 'other'];
export const SEVERITIES = ['minor', 'major', 'critical'];
export const INC_STATUSES = ['open', 'investigating', 'resolved', 'closed'];
export const SCOPES = ['plant', 'equipment'];
export const incNumber = (repo) => `INC-${String(1 + Math.max(0, ...repo.all('incidents').map((i) => Number(String(i.number).replace(/\D/g, '')) || 0))).padStart(6, '0')}`;
export const isoOk = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z?)?$/.test(s) && !Number.isNaN(Date.parse(s));
const ms = (s) => Date.parse(String(s).length === 10 ? `${s}T00:00:00Z` : s);
export const needsRootCause = (inc) => inc.severity !== 'minor';
export const downtimesOf = (repo, incidentId) => repo.where('downtimes', (d) => d.incidentId === incidentId).sort((a, b) => a.startAt.localeCompare(b.startAt));

export const minutesBetween = (a, b) => Math.max(0, Math.round((ms(b) - ms(a)) / 60000));
export function mergeIntervals(list) {
  const s = [...list].sort((a, b) => a[0] - b[0]); const out = [];
  for (const [a, b] of s) { if (out.length && a <= out.at(-1)[1]) out.at(-1)[1] = Math.max(out.at(-1)[1], b); else out.push([a, b]); }
  return out;
}
// Minutes of downtime inside [from, to] (ISO date or time); an open record runs until `nowIso`.
export function clippedMinutes(list, from, to, nowIso) {
  const lo = from ? ms(from) : -Infinity, hi = to ? (String(to).length === 10 ? ms(to) + 86400000 : ms(to)) : Infinity;
  const iv = list.map((d) => [Math.max(ms(d.startAt), lo), Math.min(d.endAt ? ms(d.endAt) : ms(nowIso), hi)]).filter(([a, b]) => b > a);
  return Math.round(mergeIntervals(iv).reduce((n, [a, b]) => n + (b - a), 0) / 60000);
}

export function downtimeReport(repo, { from = '', to = '', siteId = '', nowIso }) {
  const all = repo.all('downtimes').filter((d) => !siteId || d.siteId === siteId);
  const key = (d) => (d.scope === 'plant' ? `p:${d.siteId}` : `e:${d.equipmentId || d.positionId}`);
  const groups = new Map();
  for (const d of all) { const k = key(d); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(d); }
  const rows = [];
  for (const [k, list] of groups) {
    const minutes = clippedMinutes(list, from, to, nowIso);
    if (!minutes) continue;
    const d0 = list[0];
    rows.push({ key: k, scope: d0.scope, siteId: d0.siteId, equipmentId: d0.equipmentId || null, positionId: d0.positionId || null, events: list.length, minutes, open: list.some((d) => !d.endAt), causes: [...new Set(list.map((d) => d.cause).filter(Boolean))] });
  }
  rows.sort((a, b) => b.minutes - a.minutes);
  const plantMin = rows.filter((r) => r.scope === 'plant').reduce((n, r) => n + r.minutes, 0);
  return { rows, plantMinutes: plantMin, equipmentMinutes: rows.filter((r) => r.scope === 'equipment').reduce((n, r) => n + r.minutes, 0), events: rows.reduce((n, r) => n + r.events, 0) };
}
export const siteIdOf = (repo, positionId) => H.siteOf(repo, positionId)?.id || null;
