import { addFaults, faultsFromInspections, normaliseTemplates } from './faults.js';
import { addWarehouses } from './warehouses.js';
import { addPlans } from './plans.js';
import { addWorkbenchDemo } from './workbench.js';
import { makeRng } from '../core/prng.js';
import { ulid } from '../core/ids.js';
import { DEFAULT_SETTINGS } from '../domain/settings.js';
import { failureCodeRecords } from '../domain/taxonomy.js';
import { addHistory } from './history.js';
import { addDocuments, addCertificates } from './documents.js';
import { addNotifications } from './notifications.js';
import { addDevices } from './devices.js';
import { buildTopology } from './topology.js';
import { addSpares } from './spares.js';
import { assignAssetCodes } from '../domain/catalog.js';
import { withDemoPin } from '../domain/auth.js';
import { SCHEMA_VERSION } from '../store/migrations.js';
import { kbCategories, kbManuals } from './knowledge.js';
import { academyRecords } from './academy.js';
import { newsRecords } from './news.js';
import { CONTENT_VERSION } from './content.js';
import { DEFAULT_DEPARTMENTS } from '../domain/org.js';

// SYNTHETIC DEMO DATA. Parameters are realistic for North Macedonian C&I / small-utility PV,
// but no record represents a real asset. Replace with ingestion of real exports later (see docs/gaps.md).
export const SEED_VERSION = 19;
export const ORG_ID = 'org_sonce';
const ADMIN = 'usr_admin';
const STRING_LEN = 22;
const DC_AC_RATIO = 1.2;

const MODELS = [
  { key: 'hua100', type: 'inverter', manufacturer: 'Huawei', model: 'SUN2000-100KTL-M2', ratedKw: 100, mppts: 10, warrantyYears: 10, price: 330000, serialPrefix: 'HV21' },
  { key: 'sma110', type: 'inverter', manufacturer: 'SMA', model: 'Sunny Tripower CORE2 STP 110-60', ratedKw: 110, mppts: 12, warrantyYears: 5, price: 420000, serialPrefix: '3010' },
  { key: 'sun110', type: 'inverter', manufacturer: 'Sungrow', model: 'SG110CX', ratedKw: 110, mppts: 9, warrantyYears: 5, price: 300000, serialPrefix: 'A2290' },
  { key: 'ja550', type: 'module', manufacturer: 'JA Solar', model: 'JAM72S30-550/MR', wp: 550, warrantyYears: 12, price: 6800, serialPrefix: 'JA2105' },
];

const SITES = [
  { code: 'SK01', gridPoint: 'ТС Илинден 2, ќелија 4', voltageLevel: 'СН 10 kV', mounting: 'ground', exportLimitKw: 2000, name: 'Скопје – Илинден', city: 'Скопје', address: 'Индустриска зона Илинден бб, 1041 Илинден', lat: 41.994, lng: 21.566, kwp: 2400, blocks: 4, models: ['hua100'], commissioned: '2021-06-15', detailed: true },
  { code: 'BT01', gridPoint: 'ТС Жабени, ќелија 2', voltageLevel: 'СН 35 kV', mounting: 'ground', exportLimitKw: 4000, name: 'Битола – Жабени', city: 'Битола', address: 'Жабени бб, 7000 Битола', lat: 41.064, lng: 21.39, kwp: 4800, blocks: 6, models: ['sma110', 'sun110'], commissioned: '2022-04-20' },
  { code: 'ST01', gridPoint: 'ТС Ново Село', voltageLevel: 'СН 10 kV', mounting: 'ground', exportLimitKw: 1000, name: 'Штип – Ново Село', city: 'Штип', address: 'Ново Село бб, 2000 Штип', lat: 41.741, lng: 22.203, kwp: 1200, blocks: 3, models: ['hua100'], commissioned: '2020-09-01' },
  { code: 'KV01', gridPoint: 'ТС Возарци', voltageLevel: 'СН 10 kV', mounting: 'ground', exportLimitKw: 500, name: 'Кавадарци – Возарци', city: 'Кавадарци', address: 'Возарци бб, 1430 Кавадарци', lat: 41.46, lng: 22.0, kwp: 600, blocks: 3, models: ['sun110'], commissioned: '2023-05-10' },
  { code: 'SR01', gridPoint: 'ТС Муртино 1', voltageLevel: 'СН 35 kV', mounting: 'ground', exportLimitKw: 2500, name: 'Струмица – Муртино', city: 'Струмица', address: 'Муртино бб, 2400 Струмица', lat: 41.42, lng: 22.69, kwp: 3000, blocks: 5, models: ['sma110'], commissioned: '2022-10-05' },
];

const USERS = [
  { key: 'admin', name: 'Александар Петровски', role: 'admin', email: 'a.petrovski@sonce.example', phone: '+389 70 100 200', active: true, employeeNo: 'E-001', jobTitle: 'Управител', departmentId: 'dep_mgmt', sites: [] },
  { key: 'e1', name: 'Марија Трајковска', role: 'technician', email: 'm.trajkovska@sonce.example', phone: '+389 70 100 201', active: true, employeeNo: 'E-011', jobTitle: 'Техничар за одржување', departmentId: 'dep_om', sites: ['SK01'] },
  { key: 'e2', name: 'Горан Николовски', role: 'technician', email: 'g.nikolovski@sonce.example', phone: '+389 70 100 202', active: true, employeeNo: 'E-012', jobTitle: 'Техничар за одржување', departmentId: 'dep_om', sites: ['SR01', 'BT01'] },
  { key: 'e3', name: 'Елена Димитрова', role: 'technician', email: 'e.dimitrova@sonce.example', phone: '+389 70 100 203', active: true, employeeNo: 'E-013', jobTitle: 'Електротехничар', departmentId: 'dep_om', sites: ['ST01', 'KV01'] },
  { key: 'e4', name: 'Стефан Илиевски', role: 'technician', email: 's.ilievski@sonce.example', phone: '+389 70 100 204', active: false, employeeNo: 'E-014', jobTitle: 'Техничар за одржување', departmentId: 'dep_om', sites: [], deactivatedReason: 'Заминат од компанијата' },
  { key: 'mm1', name: 'Дејан Ристовски', role: 'technician', email: 'd.ristovski@sonce.example', phone: '+389 70 100 210', active: true, employeeNo: 'E-005', jobTitle: 'Раководител на одржување', departmentId: 'dep_om', sites: ['SK01', 'BT01', 'ST01', 'KV01', 'SR01'] },
  { key: 'mc1', name: 'Ана Стојановска', role: 'technician', email: 'a.stojanovska@sonce.example', phone: '+389 70 100 211', active: true, employeeNo: 'E-006', jobTitle: 'Координатор на одржување', departmentId: 'dep_om', sites: ['SK01', 'BT01', 'ST01', 'KV01', 'SR01'] },
  { key: 'wh1', name: 'Бојан Митревски', role: 'technician', email: 'b.mitrevski@sonce.example', phone: '+389 70 100 220', active: true, employeeNo: 'E-021', jobTitle: 'Магационер', departmentId: 'dep_wh', sites: [] },
  { key: 'mg1', name: 'Ивана Ангеловска', role: 'viewer', email: 'i.angelovska@sonce.example', phone: '+389 70 100 230', active: true, employeeNo: 'E-002', jobTitle: 'Финансиски директор', departmentId: 'dep_mgmt', sites: [] },
  { key: 'v1', name: 'Никола Јовановски', role: 'viewer', email: 'n.jovanovski@sonce.example', phone: '+389 70 100 240', active: true, employeeNo: 'E-031', jobTitle: 'Надворешен ревизор', departmentId: 'dep_mgmt', sites: [] },
];

const pad = (n, w = 2) => String(n).padStart(w, '0');
function addYears(iso, n) {
  const d = new Date(iso);
  d.setUTCFullYear(d.getUTCFullYear() + n);
  return d.toISOString().slice(0, 10);
}

export function generateSeed({ seed = 20261203, today = '2026-12-03' } = {}) {
  const rng = makeRng(seed);
  const t0 = Date.parse('2020-01-01T00:00:00Z');
  let tick = 0;
  const newId = (prefix) => `${prefix}_${ulid(t0 + (tick++) * 1000, rng.next)}`;
  const stamp = (at) => ({ orgId: ORG_ID, createdAt: at, createdBy: ADMIN, updatedAt: at, updatedBy: ADMIN });
  const C = { orgs: [], users: [], departments: [], models: [], positions: [], equipment: [], installations: [], audit: [], notifications: [], meta: [] };

  const T = '2020-01-01T08:00:00Z';
  C.orgs.push({ id: ORG_ID, name: 'Сонце Енергија ДООЕЛ', currency: 'MKD', secondaryCurrency: 'EUR', settings: structuredClone(DEFAULT_SETTINGS), counters: { wo: 0 }, ...stamp(T) });
  for (const u of USERS) {
    const { key, sites, ...rest } = u;
    C.users.push(withDemoPin({ id: `usr_${key}`, deactivatedReason: null, ...rest, siteIds: [], _sites: sites, permOverrides: {}, notificationPrefs: {}, ...stamp(T) }));
  }
  C.departments = DEFAULT_DEPARTMENTS.map(({ headKey, ...d }) => ({ ...d, headId: `usr_${headKey}`, ...stamp(T) }));
  const model = {};
  for (const m of MODELS) {
    const { key, ...rest } = m;
    model[key] = { id: `mdl_${key}`, ...rest, ...stamp(T) };
    C.models.push(model[key]);
  }

  const addPosition = (at, p) => {
    const rec = { id: newId('pos'), decommissioned: false, notes: '', ...p, ...stamp(at) };
    C.positions.push(rec);
    return rec;
  };
  const install = (m, pos, at, status, extra = {}) => {
    const eq = {
      id: newId('eq'), modelId: m.id, serial: `${m.serialPrefix}${rng.int(100000000, 999999999)}`,
      status, lifecycle: 'installed', purchaseDate: at.slice(0, 10), purchaseCost: m.price,
      warrantyEnd: addYears(at, m.warrantyYears), replacesId: null, replacedById: null, ...extra, ...stamp(at),
    };
    C.equipment.push(eq);
    C.installations.push({ id: newId('ins'), equipmentId: eq.id, positionId: pos.id, from: at, to: null, reason: 'initial', endReason: null, ...stamp(at) });
    return eq;
  };
  const inverterStatus = () => {
    const r = rng.next();
    if (r < 0.85) return 'operational';
    if (r < 0.92) return 'in_maintenance';
    if (r < 0.97) return 'not_working';
    return 'out_of_service';
  };

  function addStrings(inv, m, at) {
    const mod = model.ja550;
    const nStr = Math.round((inv.dcKWp * 1000) / mod.wp / STRING_LEN);
    const mppts = new Map();
    for (let k = 0; k < nStr; k++) {
      const mi = k % m.mppts;
      if (!mppts.has(mi)) mppts.set(mi, addPosition(at, { kind: 'mppt', parentId: inv.id, code: `${inv.code}-M${pad(mi + 1)}`, name: `MPPT ${mi + 1}` }));
      const str = addPosition(at, { kind: 'string', parentId: mppts.get(mi).id, code: `${inv.code}-S${pad(k + 1)}`, name: `Стринг ${k + 1}`, moduleCount: STRING_LEN });
      for (let j = 0; j < STRING_LEN; j++) {
        const pos = addPosition(at, { kind: 'module', parentId: str.id, code: `${str.code}-${pad(j + 1)}`, name: `Модул ${j + 1}` });
        install(mod, pos, at, rng.chance(0.004) ? 'not_working' : 'operational', { flashPmax: Math.round((mod.wp + rng.float(0, 5)) * 10) / 10 });
      }
    }
  }

  for (const s of SITES) {
    const at = `${s.commissioned}T09:00:00Z`;
    const site = addPosition(at, {
      kind: 'site', parentId: null, code: s.code, name: s.name, city: s.city, address: s.address,
      lat: s.lat, lng: s.lng, commissionedAt: s.commissioned, status: s.code === 'KV01' ? 'limited' : 'operational',
      gridPoint: s.gridPoint, voltageLevel: s.voltageLevel, mounting: s.mounting, exportLimitKw: s.exportLimitKw, dso: 'Електродистрибуција ДООЕЛ',
      description: `${(s.kwp / 1000).toFixed(1).replace('.', ',')} MWp фотоволтаична централа на земја со стринг-инвертори.`,
    });
    const invModels = s.models.map((k) => model[k]);
    const avgKw = invModels.reduce((a, m) => a + m.ratedKw, 0) / invModels.length;
    const nInv = Math.round(s.kwp / DC_AC_RATIO / avgKw);
    const cols = Math.ceil(Math.sqrt(s.blocks));
    const rows = Math.ceil(s.blocks / cols);
    const W = 1000, H = 640, gap = 24;
    const bw = (W - gap * (cols + 1)) / cols, bh = (H - gap * (rows + 1)) / rows;
    const blocks = [];
    for (let b = 0; b < s.blocks; b++) {
      const letter = String.fromCharCode(65 + b);
      const col = b % cols, row = Math.floor(b / cols);
      blocks.push(addPosition(at, {
        kind: 'block', parentId: site.id, code: `${s.code}-${letter}`, name: `Блок ${letter}`,
        layout: { x: Math.round(gap + col * (bw + gap)), y: Math.round(gap + row * (bh + gap)), w: Math.round(bw), h: Math.round(bh) },
      }));
    }
    const perBlock = Math.ceil(nInv / blocks.length);
    for (let i = 0; i < nInv; i++) {
      const blk = blocks[i % blocks.length];
      const slot = Math.floor(i / blocks.length);
      const m = invModels[i % invModels.length];
      const L = blk.layout;
      const n = pad(i + 1);
      const inv = addPosition(at, {
        kind: 'inverter', parentId: blk.id, code: `${blk.code}-INV${n}`, name: `Инвертор ${n}`,
        ratedKw: m.ratedKw, dcKWp: Math.round(m.ratedKw * DC_AC_RATIO * 10) / 10,
        layout: { x: Math.round(L.x + (slot + 0.5) * (L.w / perBlock)), y: Math.round(L.y + L.h - 20) },
      });
      install(m, inv, at, inverterStatus());
      if (s.detailed) addStrings(inv, m, at);
    }
  }

  for (const u of C.users) { u.siteIds = u._sites.map((code) => C.positions.find((p) => p.kind === 'site' && p.code === code).id); delete u._sites; }
  const { woCount, poCount } = addHistory({ rng, newId, C, ORG_ID, today, settings: DEFAULT_SETTINGS, failureCodes: failureCodeRecords(ORG_ID) });
  C.orgs[0].counters.wo = woCount;
  C.orgs[0].counters.po = poCount;
  C.orgs[0].counters.ins = C.inspections.length;
  addDocuments({ C, ORG_ID, today });
  addDevices({ C, ORG_ID, seed });
  addCertificates({ C, ORG_ID, today });
  addSpares({ C, ORG_ID });
  closeVerified(C, today);
  addWarehouses({ C, ORG_ID, today });
  C.inspectionTemplates = normaliseTemplates(C.inspectionTemplates);
  {
    const unitAt = (pid) => C.installations.find((i) => i.positionId === pid && !i.to)?.equipmentId || null;
    const byId = new Map(C.positions.map((p) => [p.id, p]));
    const siteOfId = (pid) => { let p = byId.get(pid); while (p && p.parentId) p = byId.get(p.parentId); return p?.id || null; };
    const r = faultsFromInspections({ inspections: C.inspections, workOrders: C.workOrders, unitAt, siteOf: siteOfId, orgId: ORG_ID });
    C.faults = r.faults;
    C.conditionReports = [];
    C.orgs[0].counters.fault = r.count;
    addFaults({ C, ORG_ID, today });
  }
  addPlans({ C, ORG_ID, today, settings: DEFAULT_SETTINGS });
  addWorkbenchDemo({ C, today });
  addNotifications({ C, ORG_ID, today });
  Object.assign(C, buildTopology(C.positions, ORG_ID));
  // V2 §3: no invented layouts. Generated block/inverter coordinates are not kept.
  for (const p of C.positions) delete p.layout;
  // Permanent asset IDs (oldest first) and commissioning dates from the first installation.
  C.orgs[0].counters = assignAssetCodes(C.equipment, new Map(C.models.map((m) => [m.id, m])), new Map(C.equipmentTypes.map((t) => [t.id, t])), C.orgs[0].counters);
  const firstIns = new Map();
  for (const i of C.installations) if (!firstIns.has(i.equipmentId) || i.from < firstIns.get(i.equipmentId)) firstIns.set(i.equipmentId, i.from);
  for (const e of C.equipment) if (e.commissionedAt === undefined) e.commissionedAt = (firstIns.get(e.id) || e.purchaseDate || '').slice(0, 10) || null;

  C.audit.push({
    id: 'aud_seed', orgId: ORG_ID, at: `${today}T07:00:00Z`, actorId: 'system', action: 'seed.import',
    entityType: 'org', entityId: ORG_ID, siteId: null, positionId: null, before: null, after: null, reason: null,
    summary: { key: 'audit.seed.import', params: {} },
  });
  C.kbCategories = kbCategories(ORG_ID, `${today}T07:00:00Z`);
  { const m = kbManuals(ORG_ID, `${today}T07:00:00Z`); C.kbArticles = m.articles; C.kbRevisions = m.revisions; C.kbImages = []; }
  { const a = academyRecords(ORG_ID, `${today}T07:00:00Z`); C.lrnPaths = a.paths; C.lrnModules = a.modules; C.lrnLessons = a.lessons; C.lrnAssessments = a.assessments; C.lrnProgress = []; C.lrnAssignments = []; C.announcements = newsRecords(ORG_ID); C.announcementReads = []; C.supportRequests = []; C.kbFeedback = []; }
  for (const name of Object.keys(C)) {
    if (['orgs', 'users', 'models', 'meta'].includes(name)) continue;
    for (const r of C[name]) if (!r.orgId) r.orgId = ORG_ID;
  }
  C.meta.push({ id: 'seedVersion', value: SEED_VERSION }, { id: 'contentVersion', value: CONTENT_VERSION }, { id: 'schemaVersion', value: SCHEMA_VERSION }, { id: 'simToday', value: null });
  return { version: SEED_VERSION, collections: C };
}

// V2.9: every WO carries the lifecycle fields; completed work older than 14 days was verified and closed
// by the coordinator the day after completion (recent completions stay "to verify").
function closeVerified(C, today) {
  const cutoff = Date.parse(`${today}T00:00:00Z`) - 14 * 86400000;
  for (const w of C.workOrders) {
    Object.assign(w, { requiredParts: w.requiredParts || [], plannedStart: w.plannedStart || null, waitReason: w.waitReason ?? null, waitPartId: null,
      verifiedBy: null, verifiedAt: null, verificationNote: null, closedAt: null, reworkCount: 0, reworkReason: null, approvalId: null, acceptedAt: w.acceptedAt || w.startedAt || null });
    delete w.holdReason;
    if (w.status !== 'completed' || !w.completedAt || Date.parse(w.completedAt) >= cutoff || w.assigneeId === 'usr_mc1') continue;
    const at = new Date(Date.parse(w.completedAt) + 86400000).toISOString();
    Object.assign(w, { status: 'closed', verifiedBy: 'usr_mc1', verifiedAt: at, closedAt: at, verificationNote: 'Проверено.' });
    C.audit.push({ id: `aud_close_${w.id}`, orgId: w.orgId, at, actorId: 'usr_mc1', action: 'wo.verify', entityType: 'workOrder', entityId: w.id, siteId: w.siteId, positionId: w.positionId,
      before: { status: 'completed' }, after: { status: 'closed' }, reason: null, summary: { key: 'audit.wo.closed', params: { number: w.number } } });
  }
}
