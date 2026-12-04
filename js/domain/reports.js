// V2.5 P4 PDF report content. Each builder returns { title, subtitle, orientation, blocks } with plain strings, so the same
// content can be checked without fonts and rendered by the PDF layout engine.
// blocks: { t: 'heading', text } | { t: 'kv', rows: [[label, value]] } | { t: 'table', columns: [{label, w, align}], rows, empty } | { t: 'text', text }
import * as H from './hierarchy.js';
import { lifecycleEvents } from './lifecycle.js';
import { associated, maintenance, blockOf } from './stations.js';
import { buildDataset, makeContext } from './exports.js';
import { woCost } from './workorders.js';
import { partQty } from './inventory.js';
import { locationLink, locationPath } from './topology.js';

const dash = (v) => (v === '' || v === null || v === undefined ? '—' : v);
const pathOf = (repo, id) => H.positionPath(repo, id).map((p) => p.code).join(' › ');

// `x`: { t, date(iso), money(n), num(n), status(id), user(id) } supplied by the caller.
export function equipmentRegister(repo, filters, x) {
  const ds = buildDataset(repo, 'equipment', filters, (k, key) => x.t(`exp.col.${key}`));
  // Individual panels run into thousands of rows; the printed register lists them only when the equipment type filter asks for them.
  const panels = f_hidePanels(filters) ? ds.rows.filter((r) => r.kind === 'module').length : 0;
  if (panels) ds.rows = ds.rows.filter((r) => r.kind !== 'module');
  const by = {};
  for (const r of ds.rows) by[r.status] = (by[r.status] || 0) + 1;
  const pick = ['asset', 'serial', 'type', 'model', 'status', 'plant', 'block', 'position', 'installed', 'warrantyEnd'];
  const cols = pick.map((k) => ({ label: x.t(`exp.col.${k}`), w: { asset: 1.3, serial: 1.6, type: 1.2, model: 2.2, status: 1.1, plant: 0.8, block: 0.9, position: 2, installed: 1.1, warrantyEnd: 1.1 }[k], align: 'left' }));
  return { title: x.t('rep.equipmentRegister'), subtitle: filtersText(repo, filters, x), orientation: 'landscape', blocks: [
    { t: 'heading', text: x.t('rep.summary') },
    { t: 'kv', rows: [[x.t('rep.units'), x.num(ds.rows.length)], ...(panels ? [[x.t('rep.panelsNotListed'), x.num(panels)]] : []), ...Object.entries(by).map(([s, n]) => [x.status(s), x.num(n)])] },
    { t: 'heading', text: x.t('exp.ds.equipment') },
    { t: 'table', columns: cols, rows: ds.rows.map((r) => pick.map((k) => (k.endsWith('d') && /^\d{4}-/.test(r[k]) ? x.date(r[k]) : k === 'status' ? x.status(r[k]) : r[k]))), empty: x.t('stn.none') },
  ] };
}

const f_hidePanels = (f = {}) => !f.type;

export function filtersText(repo, f = {}, x) {
  const parts = [];
  const site = f.site && repo.get('positions', f.site), block = f.block && repo.get('positions', f.block);
  if (site) parts.push(`${x.t('exp.filter.site')}: ${site.code}`);
  if (block) parts.push(`${x.t('exp.filter.block')}: ${block.code}`);
  if (f.type) parts.push(`${x.t('exp.filter.type')}: ${repo.get('equipmentTypes', f.type)?.name || f.type}`);
  if (f.status) parts.push(`${x.t('exp.filter.status')}: ${x.status(f.status)}`);
  for (const k of ['installFrom', 'installTo', 'maintFrom', 'maintTo']) if (f[k]) parts.push(`${x.t(`exp.filter.${k}`)}: ${x.date(f[k])}`);
  return parts.join(' · ') || x.t('exp.all');
}

const woRows = (repo, list, x) => list.map((w) => [w.number, x.t(`wo.types.${w.type}`), x.t(`wo.status.${w.status}`), w.title, x.date(w.reportedAt), w.completedAt ? x.date(w.completedAt) : '', x.money(woCost(repo, w.id).total)]);
const woCols = (x) => [{ label: x.t('wo.number'), w: 1.2 }, { label: x.t('wo.type'), w: 1.1 }, { label: x.t('common.status'), w: 1.1 }, { label: x.t('rep.title'), w: 3 }, { label: x.t('wo.reported'), w: 1 }, { label: x.t('wo.completedAt'), w: 1 }, { label: x.t('wo.cost'), w: 1.2, align: 'right' }];

export function equipmentProfile(repo, equipmentId, x) {
  const e = repo.get('equipment', equipmentId);
  const m = repo.get('models', e.modelId);
  const type = repo.get('equipmentTypes', m?.typeId);
  const ins = repo.all('installations').filter((i) => i.equipmentId === e.id).sort((a, b) => a.from.localeCompare(b.from));
  const cur = ins.find((i) => !i.to);
  const pos = cur && repo.get('positions', cur.positionId);
  const wos = repo.where('workOrders', (w) => w.equipmentId === e.id).sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
  const faults = repo.where('faults', (f) => f.equipmentId === e.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const docs = repo.where('documents', (d) => d.current !== false && ((d.ownerType === 'equipment' && d.ownerId === e.id) || (d.links || []).some((l) => l.type === 'equipment' && l.id === e.id)));
  const ev = lifecycleEvents(repo, e.id);
  const specs = Object.entries({ ...(m?.specs || {}), ...(e.specs || {}) }).filter(([, v]) => v !== '' && v !== null && v !== undefined);
  return { title: `${x.t('rep.equipmentProfile')}: ${e.assetCode || e.serial}`, subtitle: `${m?.manufacturer || ''} ${m?.model || ''}`.trim(), orientation: 'portrait', blocks: [
    { t: 'heading', text: x.t('stn.identification') },
    { t: 'kv', rows: [[x.t('catalog.assetId'), e.assetCode], [x.t('common.serial'), e.serial], [x.t('common.type'), type?.name || ''], [x.t('common.manufacturer'), m?.manufacturer], [x.t('common.model'), m?.model], [x.t('common.status'), x.status(e.status)],
      [x.t('common.lifecycle'), dash(e.lifecycle)], [x.t('common.position'), pos ? pathOf(repo, pos.id) : '—'], [x.t('common.installed'), cur ? x.date(cur.from) : '—'], [x.t('common.warrantyUntil'), e.warrantyEnd ? x.date(e.warrantyEnd) : '—'], [x.t('common.purchaseCost'), e.purchaseCost !== undefined ? x.money(e.purchaseCost) : '—']] },
    ...(specs.length ? [{ t: 'heading', text: x.t('catalog.specs') }, { t: 'kv', rows: specs.map(([k, v]) => [k, String(v)]) }] : []),
    { t: 'heading', text: x.t('profile.installHistory') },
    { t: 'table', columns: [{ label: x.t('common.position'), w: 3 }, { label: x.t('common.from'), w: 1.2 }, { label: x.t('common.to'), w: 1.2 }, { label: x.t('rep.reason'), w: 2 }], rows: ins.map((i) => [pathOf(repo, i.positionId), x.date(i.from), i.to ? x.date(i.to) : '—', dash(i.endReason || i.reason)]), empty: x.t('stn.noneLinked') },
    { t: 'heading', text: x.t('rep.lifecycle') },
    { t: 'table', columns: [{ label: x.t('common.date'), w: 1.2 }, { label: x.t('rep.event'), w: 4 }], rows: ev.map((v) => [x.date(v.at), x.t(`lifecycle.ev.${v.kind}`, { code: v.code || '', disposition: v.disposition || '', from: v.from || '', to: v.to || '', status: v.status || '' })]), empty: x.t('stn.noneLinked') },
    { t: 'heading', text: `${x.t('wo.workOrders')} (${wos.length})` },
    { t: 'table', columns: woCols(x), rows: woRows(repo, wos, x), empty: x.t('wo.none') },
    { t: 'heading', text: `${x.t('flt.historyTab')} (${faults.length})` },
    { t: 'table', columns: [{ label: x.t('wo.number'), w: 1.2 }, { label: x.t('rep.title'), w: 3 }, { label: x.t('flt.severity'), w: 1 }, { label: x.t('common.status'), w: 1 }], rows: faults.map((f) => [f.number, f.title, f.severity, f.status]), empty: x.t('flt.noHistory') },
    { t: 'heading', text: `${x.t('docs.title')} (${docs.length})` },
    { t: 'table', columns: [{ label: x.t('docs.docTitle'), w: 3 }, { label: x.t('docs.kind'), w: 1.5 }, { label: x.t('docs.revision'), w: 1 }], rows: docs.map((d) => [d.title, x.t(`docs.kinds.${d.kind}`), d.revision || '—']), empty: x.t('docs.none') },
  ] };
}

export function stationProfile(repo, positionId, x) {
  const p = repo.get('positions', positionId);
  const eq = H.currentEquipment(repo, p.id);
  const m = eq && repo.get('models', eq.modelId);
  const site = H.siteOf(repo, p.id), block = blockOf(repo, p.id);
  const link = locationLink(repo, p.id);
  const a = associated(repo, p.id);
  const mt = maintenance(repo, p.id, x.today);
  const ins = repo.all('installations').filter((i) => i.positionId === p.id).sort((a2, b2) => a2.from.localeCompare(b2.from));
  const eqRows = (rows) => rows.map((r) => [r.pos.code, r.unit ? `${repo.get('models', r.unit.modelId)?.manufacturer || ''} ${repo.get('models', r.unit.modelId)?.model || ''}`.trim() : '—', r.unit?.serial || '—', r.unit ? x.status(r.unit.status) : '—']);
  const eqCols = [{ label: x.t('common.code'), w: 1.4 }, { label: x.t('common.model'), w: 3 }, { label: x.t('common.serial'), w: 1.6 }, { label: x.t('common.status'), w: 1.2 }];
  const acKw = a.inverters.reduce((s, r) => s + (repo.get('models', r.unit?.modelId)?.ratedKw || 0), 0);
  return { title: `${x.t('rep.stationProfile')}: ${p.code}`, subtitle: p.name, orientation: 'portrait', blocks: [
    { t: 'heading', text: x.t('stn.identification') },
    { t: 'kv', rows: [[x.t('stn.designation'), p.name], [x.t('common.code'), p.code], [x.t('common.site'), `${site?.code || ''} ${site?.name || ''}`.trim()], [x.t('kind.block'), block?.code || '—'],
      [x.t('stn.location'), link ? locationPath(repo, link.locationId).map((l) => l.name || l.code).join(' › ') : '—'], [x.t('common.status'), eq ? x.status(eq.status) : '—'],
      [x.t('catalog.assetId'), eq?.assetCode || '—'], [x.t('common.serial'), eq?.serial || '—'], [x.t('common.manufacturer'), m?.manufacturer || '—'], [x.t('common.model'), m?.model || '—'],
      [x.t('stn.rating'), m?.specs?.ratedKva ? `${x.num(m.specs.ratedKva)} kVA` : '—'], [x.t('stn.connectedAc'), `${x.num(acKw)} kW`], [x.t('stn.installDate'), ins.at(-1) ? x.date(ins.at(-1).from) : '—'], [x.t('common.warrantyUntil'), eq?.warrantyEnd ? x.date(eq.warrantyEnd) : '—']] },
    { t: 'heading', text: `${x.t('stn.inverters')} (${a.inverters.length})` }, { t: 'table', columns: eqCols, rows: eqRows(a.inverters), empty: x.t('stn.noneLinked') },
    { t: 'heading', text: `${x.t('stn.protection')} (${a.protection.length})` }, { t: 'table', columns: eqCols, rows: eqRows(a.protection), empty: x.t('stn.noneLinked') },
    ...(a.other.length ? [{ t: 'heading', text: `${x.t('stn.otherEquipment')} (${a.other.length})` }, { t: 'table', columns: eqCols, rows: eqRows(a.other) }] : []),
    { t: 'heading', text: x.t('stn.upcoming') },
    { t: 'table', columns: [{ label: x.t('wo.due'), w: 1.4 }, { label: x.t('common.status'), w: 1.4 }], rows: mt.occurrences.slice(0, 15).map((o) => [x.date(o.dueDate), o.dueDate < x.today ? x.t('pm.status.overdue') : x.t(`pm.status.${o.status}`)]), empty: x.t('stn.noPlanned') },
    { t: 'heading', text: `${x.t('stn.openWos')} (${mt.open.length})` }, { t: 'table', columns: woCols(x), rows: woRows(repo, mt.open, x), empty: x.t('wo.none') },
    { t: 'heading', text: `${x.t('stn.completedWos')} (${mt.completed.length})` }, { t: 'table', columns: woCols(x), rows: woRows(repo, mt.completed.slice(0, 40), x), empty: x.t('wo.none') },
    { t: 'heading', text: `${x.t('nav.inspections')} (${mt.inspections.length})` },
    { t: 'table', columns: [{ label: x.t('wo.number'), w: 1.2 }, { label: x.t('ins.template'), w: 3 }, { label: x.t('wo.due'), w: 1.2 }, { label: x.t('common.status'), w: 1.2 }], rows: mt.inspections.map((i) => [i.number, i.templateName, x.date(i.dueDate), x.t(`ins.status.${i.status}`)]), empty: x.t('ins.none') },
    { t: 'heading', text: `${x.t('flt.historyTab')} (${mt.faults.length})` },
    { t: 'table', columns: [{ label: x.t('wo.number'), w: 1.2 }, { label: x.t('rep.title'), w: 3 }, { label: x.t('flt.severity'), w: 1 }, { label: x.t('common.status'), w: 1 }], rows: mt.faults.map((f) => [f.number, f.title, f.severity, f.status]), empty: x.t('flt.noHistory') },
    { t: 'heading', text: x.t('profile.installHistory') },
    { t: 'table', columns: [{ label: x.t('catalog.assetId'), w: 1.4 }, { label: x.t('common.serial'), w: 1.8 }, { label: x.t('common.from'), w: 1.2 }, { label: x.t('common.to'), w: 1.2 }], rows: ins.map((i) => { const u = repo.get('equipment', i.equipmentId); return [u?.assetCode || '—', u?.serial || '—', x.date(i.from), i.to ? x.date(i.to) : '—']; }), empty: x.t('stn.noneLinked') },
  ] };
}

export function workOrderReport(repo, woId, x) {
  const w = repo.get('workOrders', woId);
  const pos = repo.get('positions', w.positionId), eq = repo.get('equipment', w.equipmentId);
  const lines = repo.where('costLines', (c) => c.workOrderId === w.id).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const cost = woCost(repo, w.id);
  const comments = [...(w.comments || [])].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return { title: `${x.t('rep.workOrder')} ${w.number}`, subtitle: w.title, orientation: 'portrait', blocks: [
    { t: 'heading', text: x.t('wo.details') },
    { t: 'kv', rows: [[x.t('wo.number'), w.number], [x.t('wo.type'), x.t(`wo.types.${w.type}`)], [x.t('common.status'), x.t(`wo.status.${w.status}`)], [x.t('wo.priority'), dash(w.priority)], [x.t('common.position'), pos ? pathOf(repo, pos.id) : '—'], [x.t('wo.asset'), eq?.assetCode || '—'],
      [x.t('wo.assignee'), w.assigneeId ? x.user(w.assigneeId) : '—'], [x.t('wo.reported'), `${x.date(w.reportedAt)} · ${w.reportedBy ? x.user(w.reportedBy) : ''}`], [x.t('wo.due'), w.dueDate ? x.date(w.dueDate) : '—'], [x.t('wo.startedAt'), w.startedAt ? x.date(w.startedAt) : '—'], [x.t('wo.completedAt'), w.completedAt ? x.date(w.completedAt) : '—'], [x.t('wo.verifiedBy'), w.verifiedBy ? x.user(w.verifiedBy) : '—']], cols: 2 },
    { t: 'heading', text: x.t('wo.description') }, { t: 'text', text: w.description || '—' },
    { t: 'heading', text: x.t('wo.diagnosis') },
    { t: 'kv', rows: [[x.t('wo.problem'), dash(w.problemCode)], [x.t('wo.cause'), dash(w.causeCode)], [x.t('wo.remedy'), dash(w.remedyCode)], [x.t('wo.findings'), dash(w.findings)], [x.t('wo.completionNote'), dash(w.completionNote)]], cols: 1 },
    { t: 'heading', text: x.t('wo.tasks') }, { t: 'table', columns: [{ label: x.t('rep.task'), w: 5 }, { label: x.t('rep.done'), w: 1 }], rows: (w.tasks || []).map((tk) => [tk.text, tk.done ? x.t('common.yes') : x.t('common.no')]), empty: '—' },
    { t: 'heading', text: x.t('wo.costs') },
    { t: 'table', columns: [{ label: x.t('common.date'), w: 1.2 }, { label: x.t('rep.kind'), w: 1.4 }, { label: x.t('common.description'), w: 3 }, { label: x.t('wo.hours'), w: 0.8, align: 'right' }, { label: x.t('common.amount'), w: 1.3, align: 'right' }],
      rows: [...lines.map((c) => [x.date(c.date), x.t(`costs.kinds.${c.kind === 'warranty_credit' ? 'credit' : c.kind}`), c.kind === 'labour' ? (c.userId ? x.user(c.userId) : '') : (repo.get('parts', c.partId)?.name || c.note || ''), c.hours || '', x.money(c.amount)]), ['', '', x.t('common.total'), '', x.money(cost.total)]], empty: x.t('wo.noCosts') },
    { t: 'heading', text: `${x.t('wo.comments')} (${comments.length})` },
    { t: 'table', columns: [{ label: x.t('common.date'), w: 1.4 }, { label: x.t('common.user'), w: 1.6 }, { label: x.t('rep.comment'), w: 5 }], rows: comments.map((c) => [x.date(c.at), c.userId ? x.user(c.userId) : '', c.text]), empty: x.t('wo.noComments') },
  ] };
}

export function inspectionReport(repo, id, x) {
  const i = repo.get('inspections', id);
  const pos = repo.get('positions', i.positionId);
  const rows = (i.items || []).map((it) => { const a = i.answers?.[it.id] || {}; return [it.text, a.result ? x.t(`ins.results.${a.result}`) : '—', a.comment || a.note || '']; });
  const faults = repo.where('faults', (f) => (i.faultIds || []).includes(f.id));
  return { title: `${x.t('rep.inspection')} ${i.number}`, subtitle: i.templateName, orientation: 'portrait', blocks: [
    { t: 'heading', text: x.t('wo.details') },
    { t: 'kv', rows: [[x.t('wo.number'), i.number], [x.t('ins.template'), i.templateName], [x.t('common.position'), pos ? pathOf(repo, pos.id) : '—'], [x.t('common.status'), x.t(`ins.status.${i.status}`)], [x.t('wo.assignee'), i.assigneeId ? x.user(i.assigneeId) : '—'], [x.t('wo.due'), x.date(i.dueDate)],
      [x.t('ins.submitted'), i.submittedAt ? `${x.date(i.submittedAt)} · ${i.submittedBy ? x.user(i.submittedBy) : ''}` : '—'], [x.t('ins.reviewed'), i.reviewedAt ? `${x.date(i.reviewedAt)} · ${i.reviewedBy ? x.user(i.reviewedBy) : ''}` : '—']] },
    { t: 'heading', text: x.t('ins.checklist') }, { t: 'table', columns: [{ label: x.t('ins.item'), w: 5 }, { label: x.t('ins.result'), w: 1.2 }, { label: x.t('rep.comment'), w: 3 }], rows, empty: x.t('ins.noItems') },
    ...(i.reviewNote ? [{ t: 'heading', text: x.t('ins.reviewNote') }, { t: 'text', text: i.reviewNote }] : []),
    { t: 'heading', text: `${x.t('ins.failedItems')} → ${x.t('flt.historyTab')}` }, { t: 'table', columns: [{ label: x.t('wo.number'), w: 1.2 }, { label: x.t('rep.title'), w: 3 }, { label: x.t('flt.severity'), w: 1 }, { label: x.t('common.status'), w: 1 }], rows: faults.map((f) => [f.number, f.title, f.severity, f.status]), empty: '—' },
  ] };
}

export function maintenanceReport(repo, f, x) {
  const ctx = makeContext(repo);
  const wos = buildDataset(repo, 'workOrders', f, (k, key) => key, ctx).rows;
  const byType = {}, byStatus = {};
  let hours = 0, cost = 0;
  for (const r of wos) { byType[r.type] = (byType[r.type] || 0) + 1; byStatus[r.status] = (byStatus[r.status] || 0) + 1; hours += r.hours || 0; cost += r.cost || 0; }
  const pm = buildDataset(repo, 'maintenance', f, (k, key) => key, ctx).rows;
  const done = pm.filter((r) => r.status === 'done').length;
  return { title: x.t('rep.maintenanceReport'), subtitle: filtersText(repo, f, x), orientation: 'landscape', blocks: [
    { t: 'heading', text: x.t('rep.summary') },
    { t: 'kv', rows: [[x.t('wo.workOrders'), x.num(wos.length)], ...Object.entries(byType).map(([k, n]) => [x.t(`wo.types.${k}`), x.num(n)]), ...Object.entries(byStatus).map(([k, n]) => [x.t(`wo.status.${k}`), x.num(n)]), [x.t('rep.hours'), x.num(Math.round(hours * 10) / 10)], [x.t('wo.cost'), x.money(cost)], [x.t('rep.pmDone'), `${x.num(done)} / ${x.num(pm.length)}`]], cols: 3 },
    { t: 'heading', text: x.t('wo.workOrders') },
    { t: 'table', columns: [{ label: x.t('wo.number'), w: 1.2 }, { label: x.t('wo.type'), w: 1.1 }, { label: x.t('common.status'), w: 1.1 }, { label: x.t('rep.title'), w: 3 }, { label: x.t('common.position'), w: 1.8 }, { label: x.t('wo.reported'), w: 1 }, { label: x.t('wo.completedAt'), w: 1 }, { label: x.t('wo.hours'), w: 0.7, align: 'right' }, { label: x.t('wo.cost'), w: 1.2, align: 'right' }],
      rows: wos.map((r) => [r.number, x.t(`wo.types.${r.type}`), x.t(`wo.status.${r.status}`), r.title, r.position, r.reported ? x.date(r.reported) : '', r.completed ? x.date(r.completed) : '', r.hours || '', x.money(r.cost)]), empty: x.t('wo.none') },
    { t: 'heading', text: x.t('exp.ds.maintenance') },
    { t: 'table', columns: [{ label: x.t('exp.col.plan'), w: 3 }, { label: x.t('common.position'), w: 2 }, { label: x.t('wo.due'), w: 1.2 }, { label: x.t('common.status'), w: 1.2 }, { label: x.t('wo.completedAt'), w: 1.2 }, { label: x.t('exp.col.workOrder'), w: 1.2 }],
      rows: pm.map((r) => [r.plan, r.position, r.due ? x.date(r.due) : '', x.t(`pm.status.${r.status}`), r.done ? x.date(r.done) : '', r.workOrder]), empty: x.t('stn.noPlanned') },
  ] };
}

export function inventoryReport(repo, f, x) {
  const ctx = makeContext(repo);
  const rows = buildDataset(repo, 'inventory', f, (k, key) => key, ctx).rows;
  const value = rows.reduce((s, r) => s + r.value, 0);
  const low = repo.all('parts').filter((p) => partQty(repo, p.id) <= (p.minQty || 0)).sort((a, b) => a.partNumber.localeCompare(b.partNumber));
  return { title: x.t('rep.inventoryReport'), subtitle: filtersText(repo, f, x), orientation: 'portrait', blocks: [
    { t: 'heading', text: x.t('rep.summary') },
    { t: 'kv', rows: [[x.t('inv.parts'), x.num(repo.count('parts'))], [x.t('inv.stockValue'), x.money(value)], [x.t('inv.lowStock'), x.num(low.length)]] },
    { t: 'heading', text: x.t('inv.lowStock') },
    { t: 'table', columns: [{ label: x.t('inv.partNumber'), w: 1.6 }, { label: x.t('common.name'), w: 3 }, { label: x.t('inv.qty'), w: 0.8, align: 'right' }, { label: x.t('inv.minQty'), w: 0.8, align: 'right' }], rows: low.map((p) => [p.partNumber, p.name, x.num(partQty(repo, p.id)), x.num(p.minQty || 0)]), empty: '—' },
    { t: 'heading', text: x.t('exp.ds.inventory') },
    { t: 'table', columns: [{ label: x.t('exp.col.warehouse'), w: 1.2 }, { label: x.t('inv.partNumber'), w: 1.5 }, { label: x.t('common.name'), w: 3 }, { label: x.t('inv.qty'), w: 0.8, align: 'right' }, { label: x.t('inv.unitCost'), w: 1.1, align: 'right' }, { label: x.t('inv.value'), w: 1.2, align: 'right' }],
      rows: rows.map((r) => [r.warehouse, r.partNumber, r.name, x.num(r.qty), x.money(r.unitCost), x.money(r.value)]), empty: '—' },
  ] };
}
