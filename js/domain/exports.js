// V2.5 P4 export datasets. Pure functions over the repository: each dataset is a table with typed columns and
// relationship columns (plant, block, station, inverter, MPPT, string) so a file is understandable outside the application.
import * as H from './hierarchy.js';
import { outgoing, incoming } from './topology.js';
import { isStation } from './stations.js';
import { partQty, stockByWarehouse } from './inventory.js';
import { woCost, DONE } from './workorders.js';
import { FAULT_OPEN } from './faults.js';
import { OCC_OPEN } from './pm.js';

export const DATASETS = ['equipment', 'stations', 'inverters', 'mppts', 'strings', 'panels', 'hierarchy', 'relations', 'spareParts', 'inventory', 'maintenance', 'workOrders', 'inspections'];
// Which filters each dataset honours (the page greys out the rest).
export const DATASET_FILTERS = {
  equipment: ['site', 'block', 'type', 'status', 'installDate'], stations: ['site', 'block', 'status', 'installDate'], inverters: ['site', 'block', 'status', 'installDate'],
  mppts: ['site', 'block'], strings: ['site', 'block'], panels: ['site', 'block', 'status', 'installDate'], hierarchy: ['site', 'block'], relations: ['site'],
  spareParts: [], inventory: ['site'], maintenance: ['site', 'block', 'maintDate'], workOrders: ['site', 'block', 'status', 'maintDate'], inspections: ['site', 'block', 'maintDate'],
};
export const CATEGORY_OF = { equipment: 'equipment', stations: 'stations', inverters: 'equipment', mppts: 'structure', strings: 'structure', panels: 'equipment', hierarchy: 'structure', relations: 'structure', spareParts: 'supply', inventory: 'supply', maintenance: 'maintenance', workOrders: 'maintenance', inspections: 'maintenance' };
export const ROW_WARN = 100000;

const d10 = (v) => (v ? String(v).slice(0, 10) : '');
const inRange = (v, from, to) => { const x = d10(v); return !!x && (!from || x >= from) && (!to || x <= to); };
const col = (key, type = 'text', width) => ({ key, type, ...(width ? { width } : {}) });

// Position ancestry and links, computed once per export.
export function makeContext(repo) {
  const pos = new Map(repo.all('positions').map((p) => [p.id, p]));
  const anc = new Map();
  const up = (id) => {
    if (anc.has(id)) return anc.get(id);
    const p = pos.get(id);
    const a = p ? { ...(p.parentId ? up(p.parentId) : {}), [p.kind]: p } : {};
    anc.set(id, a);
    return a;
  };
  const station = new Map();
  for (const p of pos.values()) {
    if (p.kind !== 'inverter') continue;
    const c = outgoing(repo, p.id).find((x) => !x.to && x.kind === 'ac' && isStation(repo, pos.get(x.toId)));
    if (c) station.set(p.id, pos.get(c.toId));
  }
  const installs = new Map(repo.all('installations').filter((i) => !i.to).map((i) => [i.equipmentId, i]));
  const models = new Map(repo.all('models').map((m) => [m.id, m]));
  const types = new Map(repo.all('equipmentTypes').map((t) => [t.id, t]));
  const kids = new Map();
  for (const p of pos.values()) { if (!kids.has(p.parentId)) kids.set(p.parentId, []); kids.get(p.parentId).push(p); }
  const eqAt = new Map(repo.all('installations').filter((i) => !i.to).map((i) => [i.positionId, i.equipmentId]));
  const units = new Map(repo.all('equipment').map((e) => [e.id, e]));
  return { repo, pos, anc: up, station, installs, models, types, kids, eqAt, units, users: new Map(repo.all('users').map((u) => [u.id, u])) };
}
const codeOf = (p) => p?.code || '';
const specText = (u, m) => Object.entries({ ...(m?.specs || {}), ...(u?.specs || {}) }).filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => `${k}=${v}`).join('; ');

function passPlace(ctx, posId, f) {
  const a = posId ? ctx.anc(posId) : {};
  if (f.site && a.site?.id !== f.site) return false;
  if (f.block && a.block?.id !== f.block) return false;
  return true;
}
const sameDate = (iso, f) => (!f.installFrom && !f.installTo) || inRange(iso, f.installFrom, f.installTo);

function unitRow(ctx, u, extra = {}) {
  const ins = ctx.installs.get(u.id);
  const p = ins && ctx.pos.get(ins.positionId);
  const a = p ? ctx.anc(p.id) : {};
  const m = ctx.models.get(u.modelId);
  const type = ctx.types.get(m?.typeId);
  return { u, ins, p, a, m, type, ...extra };
}

// ---- builders: return { columns:[{key,type}], rows:[object] } with label keys resolved by the caller ----
const B = {};

B.equipment = (ctx, f) => {
  const rows = [];
  for (const u of ctx.repo.all('equipment')) {
    const r = unitRow(ctx, u);
    if (f.type && r.type?.id !== f.type) continue;
    if (f.status && u.status !== f.status) continue;
    if ((f.site || f.block) && !passPlace(ctx, r.p?.id, f)) continue;
    if (!sameDate(r.ins?.from, f)) continue;
    rows.push({ asset: u.assetCode || '', serial: u.serial, type: r.type?.nameEn || r.type?.name || '', category: r.type?.category || '', manufacturer: r.m?.manufacturer || '', model: r.m?.model || '',
      status: u.status, lifecycle: u.lifecycle || '', plant: codeOf(r.a.site), block: codeOf(r.a.block), station: r.a.inverter ? codeOf(ctx.station.get(r.a.inverter.id)) : (r.p && isStation(ctx.repo, r.p) ? r.p.code : ''),
      inverter: codeOf(r.a.inverter) || (r.p?.kind === 'inverter' ? r.p.code : ''), mppt: codeOf(r.a.mppt), string: codeOf(r.a.string), position: codeOf(r.p), kind: r.p?.kind || '',
      installed: d10(r.ins?.from), commissioned: d10(u.commissionedAt), purchased: d10(u.purchaseDate), cost: u.purchaseCost ?? '', warrantyEnd: d10(u.warrantyEnd),
      replaces: ctx.units.get(u.replacesId)?.assetCode || '', replacedBy: ctx.units.get(u.replacedById)?.assetCode || '', specs: specText(u, r.m) });
  }
  return { columns: [col('asset', 'text', 14), col('serial', 'text', 18), col('type'), col('category'), col('manufacturer'), col('model', 'text', 30), col('status'), col('lifecycle'), col('plant'), col('block'), col('station'), col('inverter'), col('mppt'), col('string'),
    col('position', 'text', 20), col('kind'), col('installed', 'date'), col('commissioned', 'date'), col('purchased', 'date'), col('cost', 'number'), col('warrantyEnd', 'date'), col('replaces'), col('replacedBy'), col('specs', 'text', 40)], rows };
};

B.stations = (ctx, f) => {
  const rows = [];
  const today = f.today || new Date().toISOString().slice(0, 10);
  for (const p of ctx.pos.values()) {
    if (!isStation(ctx.repo, p) || p.decommissioned || !passPlace(ctx, p.id, f)) continue;
    const u = ctx.units.get(ctx.eqAt.get(p.id));
    if (f.status && u?.status !== f.status) continue;
    const ins = ctx.installs.get(u?.id);
    if (!sameDate(ins?.from, f)) continue;
    const m = ctx.models.get(u?.modelId);
    const a = ctx.anc(p.id);
    const invs = incoming(ctx.repo, p.id).filter((c) => !c.to && c.kind === 'ac' && ctx.pos.get(c.fromId)?.kind === 'inverter').map((c) => ctx.pos.get(c.fromId));
    const kw = invs.reduce((s, i) => s + (ctx.models.get(ctx.units.get(ctx.eqAt.get(i.id))?.modelId)?.ratedKw || 0), 0);
    const mine = (r) => r.positionId === p.id || (u && r.equipmentId === u.id);
    const wos = ctx.repo.where('workOrders', (w) => mine(w) && !DONE.includes(w.status) && w.status !== 'cancelled');
    const faults = ctx.repo.where('faults', (x) => mine(x) && FAULT_OPEN.includes(x.status));
    const next = ctx.repo.where('pmOccurrences', (o) => o.positionId === p.id && OCC_OPEN.includes(o.status)).map((o) => o.dueDate).sort()[0] || '';
    rows.push({ code: p.code, name: p.name, plant: codeOf(a.site), block: codeOf(a.block), asset: u?.assetCode || '', serial: u?.serial || '', manufacturer: m?.manufacturer || '', model: m?.model || '', kva: m?.specs?.ratedKva ?? '',
      status: u?.status || '', installed: d10(ins?.from), warrantyEnd: d10(u?.warrantyEnd), inverters: invs.length, acKw: kw, invList: invs.map((i) => i.code).sort().join(', '), openWos: wos.length, openFaults: faults.length, next, today });
  }
  rows.forEach((r) => delete r.today);
  return { columns: [col('code'), col('name', 'text', 28), col('plant'), col('block'), col('asset'), col('serial'), col('manufacturer'), col('model', 'text', 30), col('kva', 'number'), col('status'), col('installed', 'date'), col('warrantyEnd', 'date'),
    col('inverters', 'number'), col('acKw', 'number'), col('invList', 'text', 40), col('openWos', 'number'), col('openFaults', 'number'), col('next', 'date')], rows };
};

const kidsOf = (ctx, id, kind) => (ctx.kids.get(id) || []).filter((p) => p.kind === kind && !p.decommissioned);
const panelsUnder = (ctx, id) => { let n = 0; const walk = (x) => { for (const k of ctx.kids.get(x) || []) { if (k.decommissioned) continue; if (k.kind === 'module') n++; else walk(k.id); } }; walk(id); return n; };

B.inverters = (ctx, f) => {
  const rows = [];
  for (const p of ctx.pos.values()) {
    if (p.kind !== 'inverter' || p.decommissioned || !passPlace(ctx, p.id, f)) continue;
    const u = ctx.units.get(ctx.eqAt.get(p.id));
    if (f.status && u?.status !== f.status) continue;
    const ins = ctx.installs.get(u?.id);
    if (!sameDate(ins?.from, f)) continue;
    const m = ctx.models.get(u?.modelId);
    const a = ctx.anc(p.id);
    const mppts = kidsOf(ctx, p.id, 'mppt');
    const strings = mppts.flatMap((x) => kidsOf(ctx, x.id, 'string'));
    const panels = panelsUnder(ctx, p.id);
    rows.push({ code: p.code, name: p.name, plant: codeOf(a.site), block: codeOf(a.block), station: codeOf(ctx.station.get(p.id)), asset: u?.assetCode || '', serial: u?.serial || '', manufacturer: m?.manufacturer || '', model: m?.model || '',
      ratedKw: m?.ratedKw ?? p.ratedKw ?? '', status: u?.status || '', installed: d10(ins?.from), warrantyEnd: d10(u?.warrantyEnd), mppts: mppts.length, mpptList: mppts.map((x) => x.code).join(', '), strings: strings.length, panels, dcKwp: p.dcKWp ?? '' });
  }
  return { columns: [col('code'), col('name', 'text', 24), col('plant'), col('block'), col('station'), col('asset'), col('serial'), col('manufacturer'), col('model', 'text', 30), col('ratedKw', 'number'), col('status'), col('installed', 'date'), col('warrantyEnd', 'date'),
    col('mppts', 'number'), col('mpptList', 'text', 30), col('strings', 'number'), col('panels', 'number'), col('dcKwp', 'number')], rows };
};

B.mppts = (ctx, f) => {
  const rows = [];
  for (const p of ctx.pos.values()) {
    if (p.kind !== 'mppt' || p.decommissioned || !passPlace(ctx, p.id, f)) continue;
    const a = ctx.anc(p.id);
    const strings = kidsOf(ctx, p.id, 'string');
    rows.push({ code: p.code, name: p.name, inverter: codeOf(a.inverter), block: codeOf(a.block), plant: codeOf(a.site), station: codeOf(ctx.station.get(a.inverter?.id)), strings: strings.length, panels: panelsUnder(ctx, p.id) });
  }
  return { columns: [col('code'), col('name'), col('inverter'), col('block'), col('plant'), col('station'), col('strings', 'number'), col('panels', 'number')], rows };
};

B.strings = (ctx, f) => {
  const rows = [];
  for (const p of ctx.pos.values()) {
    if (p.kind !== 'string' || p.decommissioned || !passPlace(ctx, p.id, f)) continue;
    const a = ctx.anc(p.id);
    rows.push({ code: p.code, name: p.name, mppt: codeOf(a.mppt), inverter: codeOf(a.inverter), block: codeOf(a.block), plant: codeOf(a.site), station: codeOf(ctx.station.get(a.inverter?.id)), panels: panelsUnder(ctx, p.id) });
  }
  return { columns: [col('code'), col('name'), col('mppt'), col('inverter'), col('block'), col('plant'), col('station'), col('panels', 'number')], rows };
};

B.panels = (ctx, f) => {
  const rows = [];
  for (const p of ctx.pos.values()) {
    if (p.kind !== 'module' || p.decommissioned || !passPlace(ctx, p.id, f)) continue;
    const u = ctx.units.get(ctx.eqAt.get(p.id));
    if (f.status && (u?.status || 'empty') !== f.status) continue;
    const ins = ctx.installs.get(u?.id);
    if (!sameDate(ins?.from, f)) continue;
    const m = ctx.models.get(u?.modelId);
    const a = ctx.anc(p.id);
    rows.push({ code: p.code, asset: u?.assetCode || '', serial: u?.serial || '', manufacturer: m?.manufacturer || '', model: m?.model || '', wp: m?.wp ?? '', flash: u?.flashPmax ?? '', status: u?.status || '', string: codeOf(a.string), mppt: codeOf(a.mppt),
      inverter: codeOf(a.inverter), block: codeOf(a.block), plant: codeOf(a.site), installed: d10(ins?.from), warrantyEnd: d10(u?.warrantyEnd) });
  }
  return { columns: [col('code'), col('asset'), col('serial'), col('manufacturer'), col('model', 'text', 26), col('wp', 'number'), col('flash', 'number'), col('status'), col('string'), col('mppt'), col('inverter'), col('block'), col('plant'), col('installed', 'date'), col('warrantyEnd', 'date')], rows };
};

B.hierarchy = (ctx, f) => {
  const rows = [];
  for (const p of ctx.pos.values()) {
    if (p.decommissioned || !passPlace(ctx, p.id, f)) continue;
    const parent = ctx.pos.get(p.parentId);
    const u = ctx.units.get(ctx.eqAt.get(p.id));
    rows.push({ code: p.code, name: p.name, kind: p.kind, parent: codeOf(parent), parentKind: parent?.kind || '', asset: u?.assetCode || '', serial: u?.serial || '', typeId: p.typeId || '' });
  }
  rows.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  return { columns: [col('code', 'text', 24), col('name', 'text', 24), col('kind'), col('parent', 'text', 24), col('parentKind'), col('asset'), col('serial'), col('typeId')], rows };
};

B.relations = (ctx, f) => {
  const rows = [];
  for (const c of ctx.repo.all('connections')) {
    const a = ctx.pos.get(c.fromId), b = ctx.pos.get(c.toId);
    if (f.site && ctx.anc(c.fromId).site?.id !== f.site) continue;
    rows.push({ from: codeOf(a), fromKind: a?.kind || '', to: codeOf(b), toKind: b?.kind || '', kind: c.kind, fromPort: c.fromPort || '', toPort: c.toPort || '', since: d10(c.from), until: d10(c.to), active: c.to ? 'no' : 'yes', plant: codeOf(ctx.anc(c.fromId).site) });
  }
  return { columns: [col('from', 'text', 22), col('fromKind'), col('to', 'text', 22), col('toKind'), col('kind'), col('fromPort'), col('toPort'), col('since', 'date'), col('until', 'date'), col('active'), col('plant')], rows };
};

B.spareParts = (ctx) => {
  const sup = new Map(ctx.repo.all('suppliers').map((s) => [s.id, s.name]));
  const rows = ctx.repo.all('parts').sort((a, b) => a.partNumber.localeCompare(b.partNumber)).map((p) => ({ partNumber: p.partNumber, name: p.name, category: p.category || '', manufacturer: p.manufacturer || '', supplier: sup.get(p.supplierId) || '',
    unitCost: p.unitCost ?? '', minQty: p.minQty ?? '', onHand: partQty(ctx.repo, p.id), location: p.location || '', leadDays: p.leadTimeDays ?? '', criticality: p.criticality || '', compatible: (p.compatibleModelIds || []).map((id) => ctx.models.get(id)?.model).filter(Boolean).join(', ') }));
  return { columns: [col('partNumber'), col('name', 'text', 28), col('category'), col('manufacturer'), col('supplier', 'text', 22), col('unitCost', 'number'), col('minQty', 'number'), col('onHand', 'number'), col('location'), col('leadDays', 'number'), col('criticality'), col('compatible', 'text', 30)], rows };
};

B.inventory = (ctx, f) => {
  const rows = [];
  const whs = new Map(ctx.repo.all('warehouses').map((w) => [w.id, w]));
  for (const p of ctx.repo.all('parts').sort((a, b) => a.partNumber.localeCompare(b.partNumber))) {
    for (const [whId, qty] of stockByWarehouse(ctx.repo, p.id)) {
      const w = whs.get(whId);
      if (f.site && w?.siteId !== f.site) continue;
      rows.push({ warehouse: w?.code || whId, warehouseName: w?.name || '', partNumber: p.partNumber, name: p.name, qty, minQty: p.minQty ?? '', unitCost: p.unitCost ?? '', value: Math.round((qty * (p.unitCost || 0)) * 100) / 100, low: qty <= (p.minQty || 0) ? 'yes' : 'no' });
    }
  }
  return { columns: [col('warehouse'), col('warehouseName', 'text', 24), col('partNumber'), col('name', 'text', 28), col('qty', 'number'), col('minQty', 'number'), col('unitCost', 'number'), col('value', 'number'), col('low')], rows };
};

B.maintenance = (ctx, f) => {
  const rows = [];
  const tpl = new Map(ctx.repo.all('pmTemplates').map((t) => [t.id, t]));
  const wos = new Map(ctx.repo.all('workOrders').map((w) => [w.id, w]));
  for (const o of ctx.repo.all('pmOccurrences')) {
    if (!passPlace(ctx, o.positionId, f)) continue;
    if ((f.maintFrom || f.maintTo) && !inRange(o.dueDate, f.maintFrom, f.maintTo)) continue;
    const a = ctx.anc(o.positionId);
    const t = tpl.get(o.templateId);
    const w = wos.get(o.workOrderId);
    rows.push({ plan: t?.name || '', position: codeOf(ctx.pos.get(o.positionId)), kind: ctx.pos.get(o.positionId)?.kind || '', block: codeOf(a.block), plant: codeOf(a.site), due: d10(o.dueDate), status: o.status, done: d10(o.doneAt), workOrder: w?.number || '', skipReason: o.skipReason || '' });
  }
  rows.sort((a, b) => a.due.localeCompare(b.due));
  return { columns: [col('plan', 'text', 28), col('position', 'text', 22), col('kind'), col('block'), col('plant'), col('due', 'date'), col('status'), col('done', 'date'), col('workOrder'), col('skipReason', 'text', 24)], rows };
};

B.workOrders = (ctx, f) => {
  const rows = [];
  for (const w of ctx.repo.all('workOrders')) {
    if (f.status && w.status !== f.status) continue;
    if (!passPlace(ctx, w.positionId, f)) continue;
    if ((f.maintFrom || f.maintTo) && !inRange(w.reportedAt, f.maintFrom, f.maintTo)) continue;
    const a = w.positionId ? ctx.anc(w.positionId) : {};
    const eq = ctx.units.get(w.equipmentId);
    const cost = woCost(ctx.repo, w.id);
    const hours = ctx.repo.where('costLines', (c) => c.workOrderId === w.id && c.kind === 'labour').reduce((s, c) => s + (c.hours || 0), 0);
    rows.push({ number: w.number, type: w.type, status: w.status, priority: w.priority, title: w.title, plant: codeOf(a.site), block: codeOf(a.block), station: a.inverter ? codeOf(ctx.station.get(a.inverter.id)) : '', position: codeOf(ctx.pos.get(w.positionId)),
      asset: eq?.assetCode || '', assignee: ctx.users.get(w.assigneeId)?.name || '', reported: d10(w.reportedAt), started: d10(w.startedAt), completed: d10(w.completedAt), due: d10(w.dueDate), hours: Math.round(hours * 100) / 100, cost: cost.total,
      problem: w.problemCode || '', cause: w.causeCode || '', remedy: w.remedyCode || '' });
  }
  rows.sort((a, b) => a.number.localeCompare(b.number));
  return { columns: [col('number'), col('type'), col('status'), col('priority'), col('title', 'text', 34), col('plant'), col('block'), col('station'), col('position', 'text', 22), col('asset'), col('assignee', 'text', 20), col('reported', 'date'), col('started', 'date'),
    col('completed', 'date'), col('due', 'date'), col('hours', 'number'), col('cost', 'number'), col('problem'), col('cause'), col('remedy')], rows };
};

B.inspections = (ctx, f) => {
  const rows = [];
  for (const i of ctx.repo.all('inspections')) {
    if (!passPlace(ctx, i.positionId, f)) continue;
    if ((f.maintFrom || f.maintTo) && !inRange(i.dueDate, f.maintFrom, f.maintTo)) continue;
    const a = ctx.anc(i.positionId);
    const failed = (i.items || []).filter((it) => i.answers?.[it.id]?.result === 'fail').length;
    rows.push({ number: i.number, template: i.templateName || '', position: codeOf(ctx.pos.get(i.positionId)), block: codeOf(a.block), plant: codeOf(a.site), assignee: ctx.users.get(i.assigneeId)?.name || '', due: d10(i.dueDate), status: i.status,
      items: (i.items || []).length, failed, submitted: d10(i.submittedAt), reviewed: d10(i.reviewedAt) });
  }
  rows.sort((a, b) => a.number.localeCompare(b.number));
  return { columns: [col('number'), col('template', 'text', 26), col('position', 'text', 22), col('block'), col('plant'), col('assignee', 'text', 20), col('due', 'date'), col('status'), col('items', 'number'), col('failed', 'number'), col('submitted', 'date'), col('reviewed', 'date')], rows };
};

export function normaliseFilters(f = {}) {
  const out = {};
  for (const k of ['site', 'block', 'type', 'status', 'installFrom', 'installTo', 'maintFrom', 'maintTo']) if (f[k]) out[k] = String(f[k]);
  return out;
}

// Builds one dataset: { key, columns (with labels from `label(key)`), rows (objects), count }.
export function buildDataset(repo, key, filters = {}, label = (k) => k, ctx = null) {
  if (!B[key]) throw Object.assign(new Error('unknown_dataset'), { code: 'unknown_dataset' });
  const f = normaliseFilters(filters);
  const raw = B[key](ctx || makeContext(repo), f);
  return { key, columns: raw.columns.map((c) => ({ ...c, label: label(`${key}.${c.key}`, c.key) })), rows: raw.rows, count: raw.rows.length };
}

export const scopeOf = (repo, filters = {}, datasets = []) => {
  const f = normaliseFilters(filters);
  const site = f.site && repo.get('positions', f.site), block = f.block && repo.get('positions', f.block);
  return { sites: site ? [site.code] : [], blocks: block ? [block.code] : [], categories: [...new Set(datasets.map((d) => CATEGORY_OF[d]))], datasets, filters: f };
};
