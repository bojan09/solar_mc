import { makeRng } from '../core/prng.js';
import { ulid } from '../core/ids.js';
import { DEFAULT_SETTINGS } from '../domain/settings.js';
import { failureCodeRecords } from '../domain/taxonomy.js';
import { addHistory } from './history.js';
import { addDocuments } from './documents.js';
import { withDemoPin } from '../domain/auth.js';
import { SCHEMA_VERSION } from '../store/migrations.js';

// SYNTHETIC DEMO DATA. Parameters are realistic for North Macedonian C&I / small-utility PV,
// but no record represents a real asset. Replace with ingestion of real exports later (see docs/gaps.md).
export const SEED_VERSION = 6;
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
  { code: 'SK01', name: 'Скопје – Илинден', city: 'Скопје', address: 'Индустриска зона Илинден бб, 1041 Илинден', lat: 41.994, lng: 21.566, kwp: 2400, blocks: 4, models: ['hua100'], commissioned: '2021-06-15', detailed: true },
  { code: 'BT01', name: 'Битола – Жабени', city: 'Битола', address: 'Жабени бб, 7000 Битола', lat: 41.064, lng: 21.39, kwp: 4800, blocks: 6, models: ['sma110', 'sun110'], commissioned: '2022-04-20' },
  { code: 'ST01', name: 'Штип – Ново Село', city: 'Штип', address: 'Ново Село бб, 2000 Штип', lat: 41.741, lng: 22.203, kwp: 1200, blocks: 3, models: ['hua100'], commissioned: '2020-09-01' },
  { code: 'KV01', name: 'Кавадарци – Возарци', city: 'Кавадарци', address: 'Возарци бб, 1430 Кавадарци', lat: 41.46, lng: 22.0, kwp: 600, blocks: 3, models: ['sun110'], commissioned: '2023-05-10' },
  { code: 'SR01', name: 'Струмица – Муртино', city: 'Струмица', address: 'Муртино бб, 2400 Струмица', lat: 41.42, lng: 22.69, kwp: 3000, blocks: 5, models: ['sma110'], commissioned: '2022-10-05' },
];

const USERS = [
  { key: 'admin', name: 'Александар Петровски', role: 'admin', email: 'a.petrovski@sonce.example', phone: '+389 70 100 200', active: true },
  { key: 'e1', name: 'Марија Трајковска', role: 'employee', email: 'm.trajkovska@sonce.example', phone: '+389 70 100 201', active: true },
  { key: 'e2', name: 'Горан Николовски', role: 'employee', email: 'g.nikolovski@sonce.example', phone: '+389 70 100 202', active: true },
  { key: 'e3', name: 'Елена Димитрова', role: 'employee', email: 'e.dimitrova@sonce.example', phone: '+389 70 100 203', active: true },
  { key: 'e4', name: 'Стефан Илиевски', role: 'employee', email: 's.ilievski@sonce.example', phone: '+389 70 100 204', active: false },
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
  const C = { orgs: [], users: [], models: [], positions: [], equipment: [], installations: [], audit: [], meta: [] };

  const T = '2020-01-01T08:00:00Z';
  C.orgs.push({ id: ORG_ID, name: 'Сонце Енергија ДООЕЛ', currency: 'MKD', secondaryCurrency: 'EUR', settings: structuredClone(DEFAULT_SETTINGS), counters: { wo: 0 }, ...stamp(T) });
  for (const u of USERS) {
    const { key, ...rest } = u;
    C.users.push(withDemoPin({ id: `usr_${key}`, ...rest, permOverrides: {}, notificationPrefs: {}, ...stamp(T) }));
  }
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
      lat: s.lat, lng: s.lng, commissionedAt: s.commissioned,
      description: `${(s.kwp / 1000).toFixed(1).replace('.', ',')} MWp фотонапонска централа на земја со стринг-инвертори.`,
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

  const { woCount, poCount } = addHistory({ rng, newId, C, ORG_ID, today, settings: DEFAULT_SETTINGS, failureCodes: failureCodeRecords(ORG_ID) });
  C.orgs[0].counters.wo = woCount;
  C.orgs[0].counters.po = poCount;
  C.orgs[0].counters.ins = C.inspections.length;
  addDocuments({ C, ORG_ID });

  C.audit.push({
    id: 'aud_seed', orgId: ORG_ID, at: `${today}T07:00:00Z`, actorId: 'system', action: 'seed.import',
    entityType: 'org', entityId: ORG_ID, siteId: null, positionId: null, before: null, after: null, reason: null,
    summary: { key: 'audit.seed.import', params: {} },
  });
  for (const name of Object.keys(C)) {
    if (['orgs', 'users', 'models', 'meta'].includes(name)) continue;
    for (const r of C[name]) if (!r.orgId) r.orgId = ORG_ID;
  }
  C.meta.push({ id: 'seedVersion', value: SEED_VERSION }, { id: 'schemaVersion', value: SCHEMA_VERSION }, { id: 'simToday', value: null });
  return { version: SEED_VERSION, collections: C };
}
