// V5.3 Deadlines: one list of everything that expires or falls due, gathered from where it already lives.
//  - deadlines the Owner records (insurance, grid connection contract, permits, licences, inspections by authorities…)
//  - documents with a "valid until" date (contracts, certificates…)
//  - equipment warranties (grouped: one row per plant, model and end date, not one per panel; ended >30 days ago left out)
//  - equipment date fields that fall due (meter calibration, transformer oil test…: date fields named …Due)
import { canSee, isCurrent } from './documents.js';
import * as H from './hierarchy.js';

export const DEADLINE_KINDS = ['insurance', 'gridContract', 'permit', 'licence', 'authorityInspection', 'lease', 'other'];
export const WINDOWS = ['overdue', 'd30', 'd90', 'later'];
export const SOON_DAYS = 30;
export const WARRANTY_GRACE = 30;
export const daysLeft = (date, today) => Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
export const bucket = (date, today) => { const d = daysLeft(date, today); return d < 0 ? 'overdue' : d <= 30 ? 'd30' : d <= 90 ? 'd90' : 'later'; };

const siteOfPos = (repo, positionId) => (positionId ? H.siteOf(repo, positionId) : null);

export function collect(repo, user, today) {
  const out = [];
  // 1. Recorded deadlines.
  for (const d of repo.all('deadlines')) {
    if (d.archived) continue;
    const site = d.siteId ? repo.get('positions', d.siteId) : null;
    out.push({ key: `dl|${d.id}`, source: 'deadline', kind: d.kind, title: d.title, date: d.dueDate, site, link: site ? `#/sites/${site.id}` : '#/deadlines', record: d });
  }
  // 2. Documents with an expiry date (only what this person may see).
  for (const doc of repo.all('documents')) {
    if (!doc.validUntil || !isCurrent(doc) || !canSee(doc, user)) continue;
    const pos = doc.ownerType === 'position' ? repo.get('positions', doc.ownerId) : doc.ownerType === 'equipment' ? H.currentPosition(repo, doc.ownerId) : null;
    const site = pos ? (pos.kind === 'site' ? pos : siteOfPos(repo, pos.id)) : null;
    out.push({ key: `doc|${doc.id}`, source: 'document', kind: doc.kind, title: doc.title || doc.name, date: doc.validUntil, site, link: site ? `#/sites/${site.id}?tab=documents` : '#/documents', record: doc });
  }
  // 3. Warranties, grouped per plant + model + end date.
  const groups = new Map();
  for (const e of repo.all('equipment')) {
    if (!e.warrantyEnd || e.lifecycle !== 'installed') continue;
    const pos = H.currentPosition(repo, e.id);
    const site = pos ? siteOfPos(repo, pos.id) : null;
    const k = `${site?.id || ''}|${e.modelId}|${e.warrantyEnd}`;
    if (!groups.has(k)) groups.set(k, { site, model: repo.get('models', e.modelId), date: e.warrantyEnd, units: [] });
    groups.get(k).units.push(e);
  }
  for (const [k, g] of groups) {
    // A warranty that ended over 30 days ago is history (warranty report), not something to act on.
    if (daysLeft(g.date, today) < -WARRANTY_GRACE) continue;
    const one = g.units.length === 1 ? g.units[0] : null;
    out.push({ key: `war|${k}`, source: 'warranty', kind: 'warranty', title: g.model ? `${g.model.manufacturer} ${g.model.model}` : '—', count: g.units.length, date: g.date, site: g.site,
      link: one ? `#/units/${one.id}` : `#/equipment?tab=register&warranty=expiring${g.site ? `&site=${g.site.id}` : ''}` });
  }
  // 4. Equipment date fields that fall due (…Due).
  const types = new Map(repo.all('equipmentTypes').map((t) => [t.id, t]));
  for (const e of repo.all('equipment')) {
    if (!e.specs || e.lifecycle === 'disposed') continue;
    const type = types.get(repo.get('models', e.modelId)?.typeId);
    for (const fd of type?.fields || []) {
      if (fd.type !== 'date' || !/Due$/.test(fd.key) || !e.specs[fd.key]) continue;
      const pos = H.currentPosition(repo, e.id);
      out.push({ key: `due|${e.id}|${fd.key}`, source: 'equipment', kind: fd.key, fieldLabel: { mk: fd.label, en: fd.labelEn || fd.label }, title: `${pos?.code || e.assetCode || e.serial}`, date: e.specs[fd.key], site: pos ? siteOfPos(repo, pos.id) : null, link: `#/units/${e.id}` });
    }
  }
  return out.filter((x) => /^\d{4}-\d{2}-\d{2}/.test(String(x.date || ''))).map((x) => ({ ...x, date: x.date.slice(0, 10), days: daysLeft(x.date.slice(0, 10), today), bucket: bucket(x.date.slice(0, 10), today) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export const dueSoonCount = (repo, user, today, siteId = '') => collect(repo, user, today).filter((x) => (x.bucket === 'overdue' || x.bucket === 'd30') && (!siteId || x.site?.id === siteId)).length;

// Demo deadlines for the synthetic plants (fictitious).
export function demoDeadlines(positions, orgId, todayIso, nowIso) {
  const sites = positions.filter((p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const add = (d, n) => { const x = new Date(Date.parse(`${todayIso}T00:00:00Z`) + n * 86400000); return x.toISOString().slice(0, 10); };
  const out = [];
  sites.forEach((s, i) => {
    const base = (k, x) => ({ id: `dl_demo_${k}_${s.code}`, orgId, siteId: s.id, note: 'Демо податоци.', archived: false, createdAt: nowIso, createdBy: 'system', updatedAt: nowIso, ...x });
    out.push(base('ins', { kind: 'insurance', title: `Обнова на полисата за осигурување – ${s.name}`, dueDate: add(todayIso, [-4, 21, 75, 160, 300][i % 5]) }));
    out.push(base('grid', { kind: 'gridContract', title: `Договор за приклучок и откуп на енергија – ${s.name}`, dueDate: add(todayIso, [400, 55, 700, 25, 900][i % 5]) }));
    if (i % 2 === 0) out.push(base('perm', { kind: 'permit', title: `Еколошка дозвола – ${s.name}`, dueDate: add(todayIso, [12, 0, 130][i % 3]) }));
  });
  return out;
}
