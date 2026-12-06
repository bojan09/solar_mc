import { layoutDoc } from '../seed/layout.js';
import { normaliseTemplates, faultsFromInspections } from '../seed/faults.js';
import { centralWarehouseRecord } from '../seed/warehouses.js';
import { normalisePlans } from '../seed/plans.js';
import { normaliseDoc } from '../domain/documents.js';
import { normaliseNotification } from '../domain/notifications.js';
import { PROBLEM_CATEGORY } from '../domain/taxonomy.js';
import { withDemoPin } from '../domain/auth.js';
import { DEFAULT_ROLES, RETIRED_ROLES, ALL_CAPS } from '../domain/permissions.js';
import { DEFAULT_DEPARTMENTS, EMPLOYEE_DEFAULTS } from '../domain/org.js';
import { DEFAULT_TYPES, assignAssetCodes } from '../domain/catalog.js';
import { buildTopology } from '../seed/topology.js';
import { kbCategories, kbManuals } from '../seed/knowledge.js';
import { academyRecords } from '../seed/academy.js';
import { newsRecords } from '../seed/news.js';

// Ordered, idempotent upgrades of stored data. Each step runs once and records meta.schemaVersion.
// Production translates the same list into SQL migrations.
export const MIGRATIONS = [
  { version: 2, name: 'user PIN hashes (prototype sign-in)', up(repo) {
    for (const u of repo.all('users')) if (!u.pinHash) repo.put('users', withDemoPin(u));
  } },
  { version: 3, name: 'roles and permission matrix, departments, employee fields', up(repo) {
    for (const org of repo.all('orgs')) {
      if (org.settings?.roles) continue;
      const roles = structuredClone(DEFAULT_ROLES);
      // Keep what the old employee switches granted (V1 employeePerms) on the technician role.
      for (const [cap, on] of Object.entries(org.settings?.employeePerms || {})) if (on && !roles.technician.caps.includes(cap)) roles.technician.caps.push(cap);
      if (org.settings?.employeeDirectEquipment && !roles.technician.caps.includes('directEquipment')) roles.technician.caps.push('directEquipment');
      const { employeePerms, employeeDirectEquipment, ...settings } = org.settings || {};
      repo.put('orgs', { ...org, settings: { ...settings, roles } });
    }
    const orgId = repo.all('orgs')[0]?.id;
    if (!repo.count('departments')) for (const { headKey, ...d } of DEFAULT_DEPARTMENTS) repo.put('departments', { ...d, orgId, headId: repo.get('users', `usr_${headKey}`) ? `usr_${headKey}` : null });
    for (const u of repo.all('users')) {
      const next = { ...u, role: u.role === 'employee' ? 'technician' : u.role };
      for (const [k, v] of Object.entries(EMPLOYEE_DEFAULTS)) if (next[k] === undefined) next[k] = structuredClone(v);
      repo.put('users', next);
    }
  } },
];
MIGRATIONS.push({ version: 4, name: 'plant registry fields', up(repo) {
  const defaults = { status: 'operational', gridPoint: '', voltageLevel: '', mounting: 'ground', exportLimitKw: null, dso: '' };
  for (const p of repo.where('positions', (x) => x.kind === 'site')) {
    const next = { ...p };
    for (const [k, v] of Object.entries(defaults)) if (next[k] === undefined) next[k] = v;
    repo.put('positions', next);
  }
} });
MIGRATIONS.push({ version: 5, name: 'equipment catalogue, asset IDs, commissioning dates', up(repo) {
  const org = repo.all('orgs')[0];
  if (!repo.count('equipmentTypes')) for (const t of DEFAULT_TYPES) repo.put('equipmentTypes', { ...structuredClone(t), orgId: org?.id });
  for (const m of repo.all('models')) if (!m.typeId) repo.put('models', { ...m, typeId: m.type === 'module' ? 'type_module' : 'type_inverter', specs: m.specs || {} });
  const units = repo.all('equipment').map((e) => ({ ...e }));
  const counters = assignAssetCodes(units, new Map(repo.all('models').map((m) => [m.id, m])), new Map(repo.all('equipmentTypes').map((t) => [t.id, t])), org?.counters);
  const first = new Map();
  for (const i of repo.all('installations')) if (!first.has(i.equipmentId) || i.from < first.get(i.equipmentId)) first.set(i.equipmentId, i.from);
  for (const u of units) repo.put('equipment', { ...u, specs: u.specs || {}, commissionedAt: u.commissionedAt || (first.get(u.id) || u.purchaseDate || '').slice(0, 10) || null });
  if (org) {
    const roles = structuredClone(org.settings.roles || {});
    if (roles.maintenance_manager && !roles.maintenance_manager.caps.includes('manageCatalog')) roles.maintenance_manager.caps.push('manageCatalog');
    repo.put('orgs', { ...repo.get('orgs', org.id), counters, settings: { ...org.settings, roles } });
  }
} });
MIGRATIONS.push({ version: 6, name: 'topology: locations, position locations, connections; drop invented layouts', up(repo) {
  if (!repo.count('connections') && !repo.count('locations')) {
    const t = buildTopology(repo.all('positions'), repo.all('orgs')[0]?.id);
    for (const [c, rows] of Object.entries(t)) for (const r of rows) repo.put(c, r);
  }
  for (const p of repo.all('positions')) if ('layout' in p) { const { layout, ...rest } = p; repo.put('positions', rest); }
} });
MIGRATIONS.push({ version: 7, name: 'lifecycle states and warning condition', up(repo) {
  for (const e of repo.all('equipment')) if (e.lifecycle === 'in_stock') repo.put('equipment', { ...e, lifecycle: 'registered' });
  for (const org of repo.all('orgs')) {
    const st = org.settings?.statuses || [];
    if (st.some((s) => s.id === 'warning')) continue;
    const i = Math.max(0, st.findIndex((s) => s.id === 'operational') + 1);
    repo.put('orgs', { ...org, settings: { ...org.settings, statuses: [...st.slice(0, i), { id: 'warning', tone: 'warn' }, ...st.slice(i)] } });
  }
} });
MIGRATIONS.push({ version: 8, name: 'bulk import capability', up(repo) {
  for (const org of repo.all('orgs')) {
    const roles = structuredClone(org.settings?.roles || {});
    for (const id of ['maintenance_manager', 'warehouse_manager']) if (roles[id] && !roles[id].caps.includes('importData')) roles[id].caps.push('importData');
    repo.put('orgs', { ...org, settings: { ...org.settings, roles } });
  }
} });
MIGRATIONS.push({ version: 9, name: 'work order lifecycle: statuses, verification, fault categories, required parts', up(repo) {
  for (const w of repo.all('workOrders')) {
    const next = { ...w, requiredParts: w.requiredParts || [], reworkCount: w.reworkCount || 0 };
    if (w.status === 'on_hold') { next.status = 'waiting_parts'; next.waitReason = w.holdReason || null; }
    if (!('waitReason' in next)) next.waitReason = null;
    delete next.holdReason;
    repo.put('workOrders', next);
  }
  for (const c of repo.where('failureCodes', (x) => x.kind === 'problem' && !x.category)) repo.put('failureCodes', { ...c, category: PROBLEM_CATEGORY[c.code] || 'electrical' });
  for (const org of repo.all('orgs')) {
    const roles = structuredClone(org.settings?.roles || {});
    for (const id of ['maintenance_manager', 'maintenance_coordinator']) if (roles[id] && !roles[id].caps.includes('verifyWO')) roles[id].caps.push('verifyWO');
    repo.put('orgs', { ...org, settings: { ...org.settings, roles } });
  }
} });
MIGRATIONS.push({ version: 10, name: 'warehouses, stock traceability, compatible models', up(repo) {
  const org = repo.all('orgs')[0];
  if (!repo.get('warehouses', 'wh_main')) {
    const at = org?.createdAt || '2026-01-01T00:00:00Z';
    repo.put('warehouses', { ...centralWarehouseRecord(org?.id), createdAt: at, updatedAt: at });
  }
  for (const m of repo.all('stockMovements')) {
    if (m.warehouseId && 'siteId' in m) continue;
    const wo = m.workOrderId ? repo.get('workOrders', m.workOrderId) : null;
    repo.put('stockMovements', { ...m, warehouseId: m.warehouseId || 'wh_main', transferId: m.transferId || null,
      equipmentId: m.equipmentId ?? wo?.equipmentId ?? null, positionId: m.positionId ?? wo?.positionId ?? null, siteId: m.siteId ?? wo?.siteId ?? null });
  }
  for (const p of repo.all('parts')) if (!Array.isArray(p.compatibleModelIds)) repo.put('parts', { ...p, compatibleModelIds: [] });
} });
MIGRATIONS.push({ version: 11, name: 'fault reports, condition reports, inspection kinds', up(repo) {
  for (const t of normaliseTemplates(repo.all('inspectionTemplates'))) repo.put('inspectionTemplates', t);
  const org = repo.all('orgs')[0];
  const unitAt = (pid) => repo.all('installations').find((i) => i.positionId === pid && !i.to)?.equipmentId || null;
  const siteOfId = (pid) => { let p = repo.get('positions', pid); while (p && p.parentId) p = repo.get('positions', p.parentId); return p?.id || null; };
  const inspections = repo.all('inspections').map((x) => ({ ...x }));
  const workOrders = repo.all('workOrders').map((x) => ({ ...x }));
  const r = faultsFromInspections({ inspections, workOrders, unitAt, siteOf: siteOfId, orgId: org?.id, start: org?.counters?.fault || 0 });
  for (const f of r.faults) repo.put('faults', f);
  for (const i of inspections) repo.put('inspections', i);
  for (const w of workOrders) if (w.faultIds?.length) repo.put('workOrders', w);
  if (org) {
    const roles = structuredClone(org.settings?.roles || {});
    for (const [id, role] of Object.entries(roles)) if (id !== 'viewer' && id !== 'admin' && !role.caps.includes('reportFault')) role.caps.push('reportFault');
    repo.put('orgs', { ...repo.get('orgs', org.id), counters: { ...(org.counters || {}), fault: r.count }, settings: { ...org.settings, roles } });
  }
} });
MIGRATIONS.push({ version: 12, name: 'maintenance plan types, intervals, overdue alerts', up(repo) {
  const today = new Date().toISOString().slice(0, 10);
  const sim = repo.get('meta', 'simToday')?.value;
  const r = normalisePlans({ templates: repo.all('pmTemplates'), occurrences: repo.all('pmOccurrences'), today: sim && sim > today ? sim : today, at: new Date().toISOString() });
  for (const t of r.templates) repo.put('pmTemplates', t);
  for (const o of r.occurrences) repo.put('pmOccurrences', o);
} });
MIGRATIONS.push({ version: 13, name: 'field roles (technician workbench)', up(repo) {
  for (const org of repo.all('orgs')) {
    const roles = structuredClone(org.settings?.roles || {});
    if (roles.technician && roles.technician.field === undefined) roles.technician.field = true;
    repo.put('orgs', { ...org, settings: { ...org.settings, roles } });
  }
} });
MIGRATIONS.push({ version: 14, name: 'document library: categories, versions, access, validity', up(repo) {
  for (const d of repo.all('documents')) repo.put('documents', normaliseDoc(d));
} });
MIGRATIONS.push({ version: 15, name: 'notifications: categories and de-duplication keys', up(repo) {
  for (const n of repo.all('notifications')) repo.put('notifications', normaliseNotification(n));
} });
MIGRATIONS.push({ version: 16, name: 'cost report capability', up(repo) {
  for (const org of repo.all('orgs')) {
    const roles = structuredClone(org.settings?.roles || {});
    for (const r of ['management', 'maintenance_manager', 'maintenance_coordinator', 'admin']) if (roles[r] && !roles[r].caps.includes('viewCosts')) roles[r].caps.push('viewCosts');
    repo.put('orgs', { ...org, settings: { ...org.settings, roles } });
  }
} });
MIGRATIONS.push({ version: 17, name: 'three roles: owner, technician, viewer', up(repo) {
  for (const org of repo.all('orgs')) {
    const roles = structuredClone(org.settings?.roles || {});
    for (const r of Object.keys(RETIRED_ROLES)) delete roles[r];
    roles.admin = structuredClone(DEFAULT_ROLES.admin);
    roles.viewer = roles.viewer || structuredClone(DEFAULT_ROLES.viewer);
    const tech = roles.technician || structuredClone(DEFAULT_ROLES.technician);
    for (const c of DEFAULT_ROLES.technician.caps) if (!tech.caps.includes(c)) tech.caps.push(c);
    roles.technician = tech;
    const rules = structuredClone(org.settings?.notificationRules || {});
    for (const r of Object.keys(RETIRED_ROLES)) delete rules[r];
    repo.put('orgs', { ...org, settings: { ...org.settings, roles, notificationRules: rules } });
  }
  for (const u of repo.all('users')) if (RETIRED_ROLES[u.role]) repo.put('users', { ...u, role: RETIRED_ROLES[u.role] });
  // Access lists only ever shrink: removed roles are dropped; an emptied list (which would mean "everyone") becomes owner-only.
  for (const d of repo.all('documents')) {
    if (!(d.roles || []).some((r) => RETIRED_ROLES[r])) continue;
    const kept = d.roles.filter((r) => !RETIRED_ROLES[r]);
    repo.put('documents', { ...d, roles: kept.length ? kept : ['admin'] });
  }
} });
MIGRATIONS.push({ version: 18, name: 'transformer type is a station type', up(repo) {
  for (const t of repo.all('equipmentTypes')) if (t.id === 'type_transformer' && t.station !== true) repo.put('equipmentTypes', { ...t, station: true });
} });
MIGRATIONS.push({ version: 19, name: 'diagram markers: documents get an empty marker list', up(repo) {
  for (const d of repo.all('documents')) if (!Array.isArray(d.hotspots)) repo.put('documents', { ...d, hotspots: [] });
} });
MIGRATIONS.push({ version: 20, name: 'export and history capabilities (owner only by default)', up(repo) {
  for (const org of repo.all('orgs')) {
    const roles = structuredClone(org.settings?.roles || {});
    if (roles.admin) roles.admin.caps = [...ALL_CAPS];
    repo.put('orgs', { ...org, settings: { ...org.settings, roles } });
  }
} });
MIGRATIONS.push({ version: 21, name: 'backup capabilities (owner only; restore cannot be delegated)', up(repo) {
  for (const org of repo.all('orgs')) {
    const roles = structuredClone(org.settings?.roles || {});
    if (roles.admin) roles.admin.caps = [...ALL_CAPS];
    for (const r of Object.values(roles)) r.caps = (r.caps || []).filter((c) => c !== 'restoreBackup' || r === roles.admin);
    repo.put('orgs', { ...org, settings: { ...org.settings, roles } });
  }
} });
MIGRATIONS.push({ version: 22, name: 'technician: no equipment, plan or documentation management', up(repo) {
  const drop = ['editRecords', 'managePlans', 'uploadDocs'];
  for (const org of repo.all('orgs')) {
    const roles = structuredClone(org.settings?.roles || {});
    if (roles.technician) roles.technician.caps = (roles.technician.caps || []).filter((c) => !drop.includes(c));
    repo.put('orgs', { ...org, settings: { ...org.settings, roles } });
  }
} });
MIGRATIONS.push({ version: 23, name: 'documentation: categories and the Owner-only manageKnowledge capability', up(repo) {
  for (const org of repo.all('orgs')) {
    const roles = structuredClone(org.settings?.roles || {});
    if (roles.admin) roles.admin.caps = [...ALL_CAPS];
    for (const r of Object.values(roles)) r.caps = (r.caps || []).filter((c) => c !== 'manageKnowledge' || r === roles.admin);
    repo.put('orgs', { ...org, settings: { ...org.settings, roles } });
    if (!repo.where('kbCategories', (c) => c.orgId === org.id).length) for (const c of kbCategories(org.id, '2026-12-05T00:00:00Z')) repo.put('kbCategories', c);
  }
} });
MIGRATIONS.push({ version: 24, name: 'documentation: starter manuals (employee and Owner)', up(repo) {
  for (const org of repo.all('orgs')) {
    if (repo.where('kbArticles', (a) => a.orgId === org.id).length) continue;
    const m = kbManuals(org.id, '2026-12-05T00:00:00Z');
    for (const a of m.articles) repo.put('kbArticles', a);
    for (const r of m.revisions) repo.put('kbRevisions', r);
  }
} });
MIGRATIONS.push({ version: 25, name: 'training academy: learning paths, modules and lessons', up(repo) {
  for (const org of repo.all('orgs')) {
    if (repo.where('lrnPaths', (p) => p.orgId === org.id).length) continue;
    const a = academyRecords(org.id, '2026-12-05T00:00:00Z');
    for (const [c, list] of [['lrnPaths', a.paths], ['lrnModules', a.modules], ['lrnLessons', a.lessons]]) for (const r of list) repo.put(c, r);
  }
} });
MIGRATIONS.push({ version: 26, name: 'training academy: practice modules (add the records that are missing)', up(repo) {
  for (const org of repo.all('orgs')) {
    const a = academyRecords(org.id, '2026-12-05T00:00:00Z');
    for (const [c, list] of [['lrnPaths', a.paths], ['lrnModules', a.modules], ['lrnLessons', a.lessons]]) for (const r of list) if (!repo.get(c, r.id)) repo.put(c, r);
  }
} });
MIGRATIONS.push({ version: 27, name: 'training academy: assessments and final-assessment modules', up(repo) {
  for (const org of repo.all('orgs')) {
    const a = academyRecords(org.id, '2026-12-05T00:00:00Z');
    for (const [c, list] of [['lrnPaths', a.paths], ['lrnModules', a.modules], ['lrnLessons', a.lessons], ['lrnAssessments', a.assessments]]) for (const r of list) if (!repo.get(c, r.id)) repo.put(c, r);
  }
} });
MIGRATIONS.push({ version: 28, name: 'support, article feedback and release notes', up(repo) {
  for (const org of repo.all('orgs')) for (const r of newsRecords(org.id)) if (!repo.get('announcements', r.id)) repo.put('announcements', r);
} });
MIGRATIONS.push({ version: 29, name: 'parts compatibility: existing model links become unverified records', up(repo) {
  for (const part of repo.all('parts')) for (const modelId of part.compatibleModelIds || []) {
    const id = `pc_${part.id}_${modelId}`;
    if (!repo.get('partCompat', id) && repo.get('models', modelId)) repo.put('partCompat', { id, orgId: part.orgId, partId: part.id, modelId, status: 'unverified', source: '', note: 'Existing link; not yet confirmed from a source', decidedBy: 'system', decidedAt: '2026-12-05T00:00:00Z', history: [] });
  }
} });
MIGRATIONS.push({ version: 30, name: 'V5: site layout drawings generated from the recorded structure', up(repo) {
  const positions = repo.all('positions');
  for (const site of positions.filter((p) => p.kind === 'site')) {
    const d = layoutDoc(positions, site, site.orgId, new Date().toISOString());
    if (!repo.get('documents', d.id)) repo.put('documents', normaliseDoc(d));
  }
} });
// V5.2: QR image downloads are a permission of their own (every role by default, each download recorded);
// label printing moves from "edit records" to its own permission, so the owner can grant it separately.
MIGRATIONS.push({ version: 31, name: 'V5.2: QR download and label-print permissions', up(repo) {
  for (const org of repo.all('orgs')) {
    const roles = org.settings?.roles;
    if (!roles) continue;
    const next = { ...roles };
    for (const r of Object.keys(next)) {
      const caps = [...(next[r].caps || [])];
      if (!caps.includes('downloadQr') && caps.includes('view')) caps.push('downloadQr');
      if (!caps.includes('printQrLabels') && caps.includes('editRecords')) caps.push('printQrLabels');
      next[r] = { ...next[r], caps };
    }
    repo.put('orgs', { ...org, settings: { ...org.settings, roles: next } });
  }
  for (const u of repo.all('users')) {
    const ov = u.permOverrides || {};
    if (ov.editRecords === true && ov.printQrLabels === undefined) repo.put('users', { ...u, permOverrides: { ...ov, printQrLabels: true } });
  }
} });
export const SCHEMA_VERSION = MIGRATIONS.at(-1).version;
// Stores older than this seed version predate migrations and are re-seeded once.
export const MIN_MIGRATABLE_SEED = 5;

export const schemaVersion = (repo) => repo.get('meta', 'schemaVersion')?.value ?? 1;

export function migrate(repo) {
  const applied = [];
  for (const m of MIGRATIONS) {
    if (m.version <= schemaVersion(repo)) continue;
    m.up(repo);
    repo.put('meta', { id: 'schemaVersion', value: m.version });
    applied.push(m.version);
  }
  return applied;
}
