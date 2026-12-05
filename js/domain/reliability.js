import { pmCompliance } from './pm.js';
import { costRows, totals as costTotals } from './costs.js';

// V2.17 reliability indicators, all derived from recorded work orders. Nothing here is measured runtime:
// MTBF uses calendar time since commissioning, downtime is estimated from work-order timestamps.
export const MIN_FAILURES = 2;
export const REPEAT_DAYS = 90;
export const PROVENANCE = { recorded: 'recorded', entered: 'entered', calculated: 'calculated' };
const HOUR = 3_600_000;
const YEAR_HOURS = 8766;
const ms = (s) => Date.parse(String(s).length === 10 ? `${s}T00:00:00Z` : s);
const day = (s) => String(s).slice(0, 10);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// A failure is a corrective work order against a unit (cancelled ones are not failures); its time is reportedAt.
// V4.9: restrict to units of one category, manufacturer, model or a single asset. Empty = no restriction.
export function unitPass(repo, { typeId = '', manufacturer = '', modelId = '', equipmentId = '' } = {}) {
  if (!typeId && !manufacturer && !modelId && !equipmentId) return null;
  return (eid) => {
    const e = repo.get('equipment', eid); const m = e && repo.get('models', e.modelId);
    return !!e && (!equipmentId || e.id === equipmentId) && (!modelId || e.modelId === modelId) && (!manufacturer || m?.manufacturer === manufacturer) && (!typeId || m?.typeId === typeId);
  };
}
export function failures(repo, { site = '', from = '', to = '', ...unitF } = {}) {
  const pass = unitPass(repo, unitF);
  const out = [];
  for (const w of repo.all('workOrders')) {
    if (w.type !== 'corrective' || !w.equipmentId || w.status === 'cancelled') continue;
    if (site && w.siteId !== site) continue;
    if (pass && !pass(w.equipmentId)) continue;
    const d = day(w.reportedAt);
    if ((from && d < from) || (to && d > to)) continue;
    out.push(w);
  }
  return out.sort((a, b) => a.reportedAt.localeCompare(b.reportedAt));
}

// Where each unit sits (latest installation) and until when it is in service.
function unitFacts(repo, today) {
  const last = new Map();
  for (const i of repo.all('installations')) {
    const cur = last.get(i.equipmentId);
    if (!cur || (i.to || '9999') > (cur.to || '9999') || (!i.to && cur.to)) last.set(i.equipmentId, i);
  }
  const typeOfModel = new Map(repo.all('models').map((m) => [m.id, m.typeId]));
  const siteOf = new Map(repo.all('positions').map((p) => [p.id, p.siteId || (p.kind === 'site' ? p.id : null)]));
  const posById = new Map(repo.all('positions').map((p) => [p.id, p]));
  const siteFor = (positionId) => { let p = posById.get(positionId); while (p && p.parentId) p = posById.get(p.parentId); return p?.id || siteOf.get(positionId) || null; };
  const facts = new Map();
  for (const e of repo.all('equipment')) {
    const inst = last.get(e.id);
    const start = e.commissionedAt || inst?.from?.slice(0, 10) || null;
    const ended = e.lifecycle !== 'installed' && inst?.to ? inst.to.slice(0, 10) : null;
    facts.set(e.id, { e, start, end: ended || today, typeId: typeOfModel.get(e.modelId) || null, modelId: e.modelId, siteId: inst ? siteFor(inst.positionId) : null });
  }
  return facts;
}

// Unit-hours inside [from, to], calendar time between commissioning and removal.
function hoursIn(f, from, to) {
  if (!f.start) return 0;
  const a = Math.max(ms(f.start), from ? ms(from) : 0);
  const b = Math.min(ms(f.end), to ? ms(to) : Infinity);
  return b > a ? (b - a) / HOUR : 0;
}

export function reliability(repo, { site = '', from = '', to = '', today, ...unitF }) {
  const facts = unitFacts(repo, today);
  const upto = to || today;
  const pass = unitPass(repo, unitF);
  const fl = failures(repo, { site, from, to, ...unitF });
  const scoped = [...facts.values()].filter((f) => f.start && f.e.lifecycle !== 'registered' && (!site || f.siteId === site) && (!pass || pass(f.e.id)));
  const perType = new Map();
  const perModel = new Map();
  for (const f of scoped) {
    const h = hoursIn(f, from, upto);
    if (!h) continue;
    for (const [m, k] of [[perType, f.typeId], [perModel, f.modelId]]) {
      const x = m.get(k) || { key: k, units: 0, hours: 0, failures: 0 };
      x.units += 1; x.hours += h;
      m.set(k, x);
    }
  }
  for (const w of fl) {
    const f = facts.get(w.equipmentId);
    if (!f) continue;
    for (const [m, k] of [[perType, f.typeId], [perModel, f.modelId]]) { const x = m.get(k); if (x) x.failures += 1; }
  }
  const fin = (x) => ({ ...x, mtbfHours: x.failures >= MIN_FAILURES ? x.hours / x.failures : null, perUnitYear: x.hours ? (x.failures / x.hours) * YEAR_HOURS : null });
  const types = [...perType.values()].map(fin).filter((x) => x.failures || x.units).sort((a, b) => b.failures - a.failures || b.units - a.units);
  const models = [...perModel.values()].map(fin).filter((x) => x.failures).sort((a, b) => b.perUnitYear - a.perUnitYear);

  // Repair times from recorded timestamps (completed corrective WOs only).
  const done = fl.filter((w) => w.startedAt && w.completedAt);
  const repair = done.map((w) => (ms(w.completedAt) - ms(w.startedAt)) / HOUR).filter((h) => h >= 0);
  const toStart = fl.filter((w) => w.startedAt).map((w) => (ms(w.startedAt) - ms(w.reportedAt)) / HOUR).filter((h) => h >= 0);
  const mttr = { hours: repair.length >= MIN_FAILURES ? mean(repair) : null, n: repair.length, toStartHours: toStart.length >= MIN_FAILURES ? mean(toStart) : null, nStart: toStart.length };

  // Per unit: failures, mean interval between them, repeats within REPEAT_DAYS.
  const byUnit = new Map();
  for (const w of fl) { if (!byUnit.has(w.equipmentId)) byUnit.set(w.equipmentId, []); byUnit.get(w.equipmentId).push(w); }
  const units = [...byUnit].map(([id, ws]) => {
    const gaps = ws.slice(1).map((w, i) => (ms(w.reportedAt) - ms(ws[i].reportedAt)) / HOUR);
    const repeats = gaps.filter((g) => g <= REPEAT_DAYS * 24).length;
    return { equipmentId: id, failures: ws.length, intervalHours: gaps.length ? mean(gaps) : null, repeats, last: ws.at(-1).reportedAt, codes: [...new Set(ws.map((w) => w.problemCode).filter(Boolean))], woIds: ws.map((w) => w.id) };
  }).sort((a, b) => b.failures - a.failures || b.last.localeCompare(a.last));

  // Downtime is estimated: report → completion of corrective WOs. Lost energy is an entered estimate.
  const closed = fl.filter((w) => w.completedAt);
  const downtime = { hours: closed.reduce((s, w) => s + Math.max(0, (ms(w.completedAt) - ms(w.reportedAt)) / HOUR), 0), n: closed.length, lostKWh: fl.reduce((s, w) => s + (w.estLostKWh || 0), 0) };

  // Completion rates and the preventive / corrective mix.
  const inRange = (d) => (!from || d >= from) && d <= upto;
  const wos = repo.all('workOrders').filter((w) => (!site || w.siteId === site) && (!pass || pass(w.equipmentId)) && w.status !== 'cancelled' && inRange(day(w.reportedAt)));
  const finished = wos.filter((w) => ['completed', 'closed'].includes(w.status)).length;
  const pm = pmCompliance(repo, from || '0000-01-01', upto, repo.all('orgs')[0]?.settings?.pmGraceDays ?? 7, (o) => !site || o.siteId === site);
  const rows = costRows(repo).filter((r) => (!site || r.siteId === site) && inRange(r.date));
  const mix = ['preventive', 'corrective'].map((type) => {
    const ws = wos.filter((w) => w.type === type);
    const rs = rows.filter((r) => r.type === type);
    return { type, wos: ws.length, hours: costTotals(rs).hours, cost: costTotals(rs).net };
  });

  return {
    failures: fl.length, types, models, units, mttr, downtime, mix,
    completion: { total: wos.length, finished, rate: wos.length ? finished / wos.length : null },
    pm,
    trend: trend(fl, from, upto),
    unitCount: scoped.length, unitScoped: !!pass,
    failureList: fl,
  };
}

// Months with failures (by report month) and mean repair hours (by completion month).
function trend(fl, from, to) {
  const first = from ? from.slice(0, 7) : (fl[0] ? day(fl[0].reportedAt).slice(0, 7) : to.slice(0, 7));
  const out = [];
  let [y, m] = first.split('-').map(Number);
  const [ey, em] = to.slice(0, 7).split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    const rep = fl.filter((w) => w.startedAt && w.completedAt && w.completedAt.slice(0, 7) === k).map((w) => (ms(w.completedAt) - ms(w.startedAt)) / HOUR).filter((h) => h >= 0);
    out.push({ month: k, failures: fl.filter((w) => day(w.reportedAt).slice(0, 7) === k).length, repairHours: rep.length ? mean(rep) : null, repairN: rep.length });
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

// Plant overview helpers.
export function faultDistribution(repo, siteId) {
  const m = new Map();
  for (const f of repo.all('faults')) {
    if (f.siteId !== siteId || f.status === 'dismissed') continue;
    m.set(f.category || 'other', (m.get(f.category || 'other') || 0) + 1);
  }
  return [...m].map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value);
}

export function maintenanceHistory(repo, siteId, from, to) {
  const out = [];
  let [y, m] = from.slice(0, 7).split('-').map(Number);
  const [ey, em] = to.slice(0, 7).split('-').map(Number);
  const ws = repo.all('workOrders').filter((w) => w.siteId === siteId && w.completedAt && w.status !== 'cancelled');
  while (y < ey || (y === ey && m <= em)) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    const inM = ws.filter((w) => w.completedAt.slice(0, 7) === k);
    out.push({ month: k, preventive: inM.filter((w) => w.type === 'preventive').length, corrective: inM.filter((w) => w.type !== 'preventive').length });
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}
