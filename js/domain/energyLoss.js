// V5.2 lost-energy estimate in kWh and денари. Always an estimate: no metered production is available in the prototype.
//
// Model: when a unit (or a whole plant) is stopped, the energy it would have produced is
//   stopped kWp × expected yield over the stopped time.
// Expected yield per day is the monthly North Macedonia figure (kWh/kWp/day, editable by the Owner), spread over daylight
// with a sine profile around solar noon in Skopje, so a night-time stop loses nothing and a midday stop loses most.
// Stopped time comes from recorded data only:
//   1. downtime records (incidents), equipment- or plant-wide;
//   2. periods a unit's status was "not working" (status-change history; for a unit already not working when the history
//      starts, the earliest open fault or work order on it).
// Intervals are merged per position, and a position's time is not counted again while a parent (or the whole plant) is down.
import { DAILY_YIELD } from './priority.js';
import * as H from './hierarchy.js';

const DAY = 86400000;
const HOUR = 3600000;
// Daylight hours mid-month for Skopje (Jan..Dec) and solar noon in UTC (12:00 − 21.4° E longitude ≈ 10:35 UTC).
export const DAYLIGHT_H = [9.4, 10.6, 11.9, 13.3, 14.5, 15.1, 14.8, 13.7, 12.3, 10.9, 9.7, 9.1];
const SOLAR_NOON_UTC_H = 10.58;
const ms = (iso) => Date.parse(iso);

export const yieldTable = (settings) => (Array.isArray(settings?.yieldTable) && settings.yieldTable.length === 12 ? settings.yieldTable : DAILY_YIELD);
export const tariffOf = (settings) => (Number.isFinite(settings?.tariff) ? settings.tariff : 5500); // MKD per MWh

// Expected kWh per kWp between two instants (epoch ms).
export function yieldBetween(a, b, settings) {
  if (!(b > a)) return 0;
  const table = yieldTable(settings);
  let total = 0;
  for (let d = Math.floor(a / DAY) * DAY; d < b; d += DAY) {
    const m = new Date(d).getUTCMonth();
    const L = DAYLIGHT_H[m] * HOUR;
    const rise = d + SOLAR_NOON_UTC_H * HOUR - L / 2;
    const lo = Math.max(a, rise); const hi = Math.min(b, rise + L);
    if (hi <= lo) continue;
    // ∫ sin(πt/L) dt over [lo, hi], normalised so a full day gives 1.
    const frac = (Math.cos((Math.PI * (lo - rise)) / L) - Math.cos((Math.PI * (hi - rise)) / L)) / 2;
    total += table[m] * frac;
  }
  return total;
}

function merge(list) {
  const s = list.filter(([x, y]) => y > x).sort((p, q) => p[0] - q[0]); const out = [];
  for (const [x, y] of s) { if (out.length && x <= out.at(-1)[1]) out.at(-1)[1] = Math.max(out.at(-1)[1], y); else out.push([x, y]); }
  return out;
}
function subtract(list, cut) {
  let cur = list;
  for (const [c0, c1] of cut) cur = cur.flatMap(([x, y]) => (c1 <= x || c0 >= y ? [[x, y]] : [[x, Math.min(y, c0)], [Math.max(x, c1), y]].filter(([p, q]) => q > p)));
  return cur;
}
const clip = (list, lo, hi) => list.map(([x, y]) => [Math.max(x, lo), Math.min(y, hi)]).filter(([x, y]) => y > x);

// Periods each unit spent "not working", keyed by position (equipment history follows the unit's position at the time).
function notWorkingIntervals(repo, nowMs) {
  const byEq = new Map();
  for (const a of repo.all('audit')) {
    if (a.action !== 'equipment.setStatus' || !a.entityId) continue;
    if (!byEq.has(a.entityId)) byEq.set(a.entityId, []);
    byEq.get(a.entityId).push(a);
  }
  const out = [];
  for (const e of repo.all('equipment')) {
    const pos = H.currentPosition(repo, e.id)?.id || null;
    const evs = (byEq.get(e.id) || []).sort((p, q) => p.at.localeCompare(q.at));
    let start = null;
    // Already stopped before the first recorded change: start at the earliest open fault or work order, if any.
    if (evs.length && evs[0].before?.status === 'not_working') start = recordedStart(repo, pos, evs[0].at);
    for (const ev of evs) {
      if (ev.after?.status === 'not_working' && start == null) start = ms(ev.at);
      else if (ev.after?.status !== 'not_working' && start != null) { if (pos) out.push({ positionId: pos, iv: [start, ms(ev.at)] }); start = null; }
    }
    if (start == null && !evs.length && e.status === 'not_working') start = recordedStart(repo, pos, null);
    if (start != null && e.status === 'not_working' && pos) out.push({ positionId: pos, iv: [start, nowMs] });
  }
  return out;
}
// A stop with no status history starts at the earliest open fault or work order on the unit. Without either, the start is
// unknown and no loss is counted for the past (the unit still shows as stopped now, with its loss per day).
function recordedStart(repo, positionId, beforeIso) {
  const t = [
    ...repo.where('faults', (f) => f.positionId === positionId && !f.resolvedAt && f.status !== 'dismissed').map((f) => f.createdAt),
    ...repo.where('workOrders', (w) => w.positionId === positionId && !['closed', 'cancelled', 'completed'].includes(w.status)).map((w) => w.reportedAt),
  ].filter(Boolean).filter((x) => !beforeIso || x <= beforeIso).map(ms);
  return t.length ? Math.min(...t) : null;
}

// Stopped intervals per position (merged; parent and plant-wide time removed from children), with the kWp at stake.
export function stoppages(repo, nowIso) {
  const nowMs = ms(nowIso);
  const raw = new Map();
  const add = (positionId, iv) => { if (!positionId) return; if (!raw.has(positionId)) raw.set(positionId, []); raw.get(positionId).push(iv); };
  for (const d of repo.all('downtimes')) add(d.scope === 'plant' ? d.siteId : d.positionId, [ms(d.startAt), d.endAt ? ms(d.endAt) : nowMs]);
  for (const x of notWorkingIntervals(repo, nowMs)) add(x.positionId, x.iv);
  const merged = new Map([...raw].map(([k, v]) => [k, merge(v.map(([a, b]) => [a, Math.min(b, nowMs)]))]));
  const result = [];
  for (const [positionId, list] of merged) {
    const anc = H.ancestors(repo, positionId).map((p) => p.id);
    const cut = merge(anc.flatMap((id) => merged.get(id) || []));
    const own = subtract(list, cut);
    if (own.length) result.push({ positionId, kwp: H.kwp(repo, positionId), intervals: own });
  }
  return result;
}

const value = (kwh, settings) => Math.round((kwh / 1000) * tariffOf(settings));
const sum = (rows, settings, lo, hi) => {
  let kwh = 0; let hours = 0;
  for (const r of rows) for (const [a, b] of clip(r.intervals, lo, hi)) { kwh += r.kwp * yieldBetween(a, b, settings); hours += (b - a) / HOUR; }
  return { kwh: Math.round(kwh), value: value(kwh, settings), hours: Math.round(hours) };
};

// Loss inside [from, to] (ISO; to defaults to now) for the whole portfolio or one site.
export function lossBetween(repo, settings, { from, to, siteId = '', nowIso }) {
  const rows = stoppages(repo, nowIso).filter((r) => !siteId || r.positionId === siteId || H.siteOf(repo, r.positionId)?.id === siteId);
  return sum(rows, settings, from ? ms(from) : -Infinity, to ? ms(to) : ms(nowIso));
}

// Loss attributable to one position (its own stops and its parents') inside a window: used for faults and work orders.
export function lossAt(repo, settings, positionId, { from, to, nowIso }) {
  const ids = new Set([positionId, ...H.ancestors(repo, positionId).map((p) => p.id)]);
  const kw = H.kwp(repo, positionId);
  const ivs = merge(stoppages(repo, nowIso).filter((r) => ids.has(r.positionId)).flatMap((r) => r.intervals));
  const lo = from ? ms(from) : -Infinity; const hi = to ? ms(to) : ms(nowIso);
  return sum([{ kwp: kw, intervals: ivs }], settings, lo, hi);
}

// Stopped right now (current unit status and open downtime records, a unit inside a stopped parent counted once):
// kWp out of production and the expected loss per day at this time of year.
export function stoppedNow(repo, settings, { siteId = '', nowIso }) {
  const t = ms(nowIso);
  const ids = new Set();
  for (const d of repo.all('downtimes')) if (ms(d.startAt) <= t && (!d.endAt || ms(d.endAt) >= t)) ids.add(d.scope === 'plant' ? d.siteId : d.positionId);
  for (const e of repo.all('equipment')) if (e.status === 'not_working') { const p = H.currentPosition(repo, e.id); if (p) ids.add(p.id); }
  ids.delete(null); ids.delete(undefined);
  const top = [...ids].filter((id) => !H.ancestors(repo, id).some((a) => ids.has(a.id)))
    .filter((id) => !siteId || id === siteId || H.siteOf(repo, id)?.id === siteId);
  const kw = top.reduce((s, id) => s + H.kwp(repo, id), 0);
  const perDay = kw * yieldTable(settings)[new Date(t).getUTCMonth()];
  return { kwp: Math.round(kw * 10) / 10, units: top.length, kwhPerDay: Math.round(perDay), valuePerDay: value(perDay, settings) };
}

// Loss of an incident: the sum over its downtime records.
export function incidentLoss(repo, settings, incidentId, nowIso) {
  const nowMs = ms(nowIso);
  let kwh = 0;
  for (const d of repo.where('downtimes', (x) => x.incidentId === incidentId)) {
    const kw = d.scope === 'plant' ? H.kwp(repo, d.siteId) : H.kwp(repo, d.positionId);
    kwh += kw * yieldBetween(ms(d.startAt), d.endAt ? ms(d.endAt) : nowMs, settings);
  }
  return { kwh: Math.round(kwh), value: value(kwh, settings) };
}
