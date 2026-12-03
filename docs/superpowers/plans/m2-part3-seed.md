# M2 Part 3 — Seed v2 (Task 8)

Seed v2 keeps the M1 fleet unchanged and adds 18 months of operating history (2025-06-01 to 2026-11-30), generated deterministically:
- Failure codes.
- 4 suppliers and 25 parts. Each part's stock comes from its movement ledger: one opening receipt, then one issue per part used on a work order, so the final quantity equals the catalogue target.
- About 100 completed corrective work orders, each with codes, findings, a completion note, labour, parts and occasional external costs.
- 3 inverter replacements (RMA), with warranty claims in the states credited, shipped and submitted.
- One active work order for every inverter currently "not working" or "in maintenance".
- 2 pending approvals: a replacement, and a new module for the one deliberately empty module position.

### Task 8: Catalog, history, generator wiring, tests

**File:** `js/seed/catalog.js`

```js
// SYNTHETIC supplier and spare-parts catalog (MKD). target = on-hand qty after seeded history.
export const SUPPLIERS = [
  { key: 'sts', name: 'SolarTech Distribution DOOEL', contact: 'Ivana Kostova', email: 'sales@solartech.example', phone: '+389 2 3100 100', address: 'Bul. Kuzman Josifovski Pitu 15, 1000 Skopje', notes: 'Huawei and JA Solar distributor. 2–3 weeks lead time on inverter parts.' },
  { key: 'elek', name: 'Elektro-Sklad DOO', contact: 'Dragan Ristovski', email: 'orders@elektrosklad.example', phone: '+389 47 220 330', address: 'Ul. Partizanska 44, 7000 Bitola', notes: 'Cables, fuses, breakers, glands. Next-day delivery to Pelagonia sites.' },
  { key: 'europv', name: 'EuroPV Parts GmbH', contact: 'Markus Feld', email: 'service@europv.example', phone: '+49 89 4400 120', address: 'Landsberger Str. 300, 80687 München', notes: 'SMA, Sungrow and DEHN spare parts. Ships in 5–7 days; customs paperwork included.' },
  { key: 'isb', name: 'Inverter Service Balkan DOOEL', contact: 'Petar Angelov', email: 'repair@isb.example', phone: '+389 70 555 210', address: 'Ul. 1732 br. 4, 1000 Skopje', notes: 'External repair partner for power stages and boards.' },
];

// [partNumber, name, category, manufacturer, unitCost, minQty, target, supplierKey, location, leadTimeDays, criticality]
export const PARTS = [
  ['HUA-FAN-01', 'Huawei SUN2000 external fan', 'fans', 'Huawei', 4800, 4, 6, 'sts', 'SK-A1-01', 21, 'A'],
  ['SMA-FAN-01', 'SMA CORE2 fan unit', 'fans', 'SMA', 6200, 4, 2, 'europv', 'SK-A1-02', 7, 'A'],
  ['SUN-FAN-01', 'Sungrow SG110CX fan', 'fans', 'Sungrow', 5100, 3, 5, 'europv', 'SK-A1-03', 7, 'A'],
  ['FLT-AIR-01', 'Inverter air filter set', 'filters', 'Generic', 1200, 10, 24, 'elek', 'SK-A2-01', 3, 'B'],
  ['SPD-DC-T2', 'DC surge protector Type 2, 1000 V', 'protection', 'DEHN', 7800, 4, 3, 'europv', 'SK-A2-02', 7, 'A'],
  ['SPD-AC-T2', 'AC surge protector Type 2, 3+1', 'protection', 'DEHN', 6900, 3, 5, 'europv', 'SK-A2-03', 7, 'B'],
  ['FUSE-15A', 'PV fuse 15 A 1000 V gPV', 'protection', 'Mersen', 380, 30, 60, 'elek', 'SK-B1-01', 2, 'A'],
  ['FUSE-HOLDER', 'PV fuse holder 10x38', 'protection', 'Mersen', 450, 10, 18, 'elek', 'SK-B1-02', 2, 'C'],
  ['MC4-PAIR', 'MC4 connector pair', 'connectors', 'Stäubli', 260, 50, 120, 'elek', 'SK-B1-03', 2, 'A'],
  ['MC4-TOOL', 'MC4 crimp tool insert', 'tools', 'Stäubli', 5400, 1, 2, 'elek', 'SK-B2-01', 5, 'C'],
  ['CBL-DC-6', 'Solar cable 6 mm² (m)', 'cables', 'Prysmian', 95, 200, 650, 'elek', 'SK-C1-01', 2, 'B'],
  ['CBL-DC-4', 'Solar cable 4 mm² (m)', 'cables', 'Prysmian', 70, 200, 150, 'elek', 'SK-C1-02', 2, 'C'],
  ['HUA-COMM', 'Huawei Smart Dongle 4G', 'communication', 'Huawei', 9800, 1, 2, 'sts', 'SK-A3-01', 21, 'B'],
  ['SMA-COMM', 'SMA communication board', 'communication', 'SMA', 14500, 1, 1, 'europv', 'SK-A3-02', 10, 'B'],
  ['SUN-COMM', 'Sungrow WiNet-S dongle', 'communication', 'Sungrow', 7200, 1, 3, 'europv', 'SK-A3-03', 10, 'B'],
  ['MCB-AC-160', 'AC breaker 160 A 3P', 'switchgear', 'Schneider Electric', 18500, 1, 2, 'elek', 'SK-B3-01', 5, 'B'],
  ['RCD-300', 'RCD 300 mA 4P', 'switchgear', 'Schneider Electric', 9600, 1, 1, 'elek', 'SK-B3-02', 5, 'C'],
  ['IGBT-SMA', 'SMA power stage module', 'power', 'SMA', 68000, 0, 1, 'isb', 'SK-A4-01', 14, 'A'],
  ['MOD-JA550', 'JA Solar JAM72S30-550/MR module (spare)', 'modules', 'JA Solar', 6800, 10, 14, 'sts', 'SK-D1-01', 21, 'B'],
  ['INV-HUA100', 'Huawei SUN2000-100KTL-M2 (spare unit)', 'inverters', 'Huawei', 330000, 1, 1, 'sts', 'SK-D2-01', 21, 'A'],
  ['CLEAN-KIT', 'Module cleaning kit (brush + DI water)', 'consumables', 'Generic', 3500, 2, 4, 'elek', 'SK-C2-01', 3, 'C'],
  ['TORQ-KIT', 'Torque screwdriver set', 'tools', 'Wera', 8900, 1, 1, 'elek', 'SK-B2-02', 5, 'C'],
  ['LABEL-UV', 'UV-resistant QR label roll (500)', 'consumables', 'Generic', 2400, 2, 1, 'elek', 'SK-C2-02', 5, 'C'],
  ['GLAND-M25', 'Cable gland M25 IP68 (10 pcs)', 'connectors', 'Lapp', 650, 10, 22, 'elek', 'SK-B1-04', 2, 'C'],
  ['SEAL-KIT', 'Inverter door seal kit', 'consumables', 'Generic', 1500, 3, 6, 'europv', 'SK-A4-02', 7, 'C'],
];

export const partId = (pn) => `part_${pn.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
```

**File:** `js/seed/history.js`

```js
import { estimateLoss, priorityFor, SLA_DAYS } from '../domain/priority.js';
import { PERMIT_ITEMS } from '../domain/workorders.js';
import { SUPPLIERS, PARTS, partId } from './catalog.js';

const DAY = 86400000, HOUR = 3600000;
const START = Date.parse('2025-06-01T00:00:00Z');
const MONTHS = 18;
const iso = (ms) => new Date(ms).toISOString();
const day = (ms) => iso(ms).slice(0, 10);
const addYears = (ms, n) => { const d = new Date(ms); d.setUTCFullYear(d.getUTCFullYear() + n); return day(d.getTime()); };
const FAN = { hua100: 'HUA-FAN-01', sma110: 'SMA-FAN-01', sun110: 'SUN-FAN-01' };
const COMM = { hua100: 'HUA-COMM', sma110: 'SMA-COMM', sun110: 'SUN-COMM' };

// Scenario library. parts: [partNumber | 'FAN' | 'COMM', qty].
const INV = [
  { w: 25, key: 'fan', title: 'Fan noise and high heatsink temperature', p: 'P11', c: 'C01', r: 'R01', parts: [['FAN', 1]], h: [1, 3], findings: 'Fan bearing worn; airflow reduced and heatsink temperature elevated.', note: 'Replaced fan, cleaned the air path and ran the inverter at full load for 30 minutes; temperatures within limits.' },
  { w: 15, key: 'filter', title: 'Overtemperature derating', p: 'P04', c: 'C02', r: 'R05', parts: [['FLT-AIR-01', 1]], h: [1, 2], findings: 'Air filter heavily clogged with dust and pollen.', note: 'Replaced the air filter set and cleaned heatsink fins; derating cleared after restart and monitoring confirmed.' },
  { w: 10, key: 'iso', title: 'Isolation fault on DC side', p: 'P03', c: 'C04', r: 'R03', parts: [['CBL-DC-6', 8], ['MC4-PAIR', 2]], h: [3, 6], findings: 'Rodent damage on DC string cable; insulation resistance below limit.', note: 'Cut out the damaged section, installed new 6 mm² cable and MC4 pair; insulation resistance measured above 1 MΩ.' },
  { w: 14, key: 'igbt', title: 'Inverter offline, power stage fault', p: 'P01', c: 'C12', r: 'R08', parts: [], h: [2, 4], findings: 'Power stage fault code; unit does not start after reset.', note: 'Diagnosed IGBT failure, opened RMA with the manufacturer and installed a replacement unit; commissioning checks passed.' },
  { w: 10, key: 'fw', title: 'No communication with monitoring', p: 'P08', c: 'C10', r: 'R07', parts: [], h: [0.5, 1.5], findings: 'Communication dropped after a firmware fault.', note: 'Updated firmware to the current release and re-registered with monitoring; communication stable for 24 hours.' },
  { w: 8, key: 'grid', title: 'Grid fault trip', p: 'P07', c: 'C11', r: 'R04', parts: [], h: [0.5, 1], findings: 'Grid overvoltage trip recorded during evening peak.', note: 'Checked grid parameters, reset the inverter and confirmed normal reconnection; event reported to the DSO.' },
  { w: 10, key: 'spd', title: 'SPD indicator tripped after storm', p: 'P12', c: 'C08', r: 'R01', parts: [['SPD-DC-T2', 1]], h: [1, 2], findings: 'DC surge protector indicator red after thunderstorm.', note: 'Replaced the DC surge protector cartridge and checked earthing continuity; indicator back to green.' },
  { w: 10, key: 'dongle', title: 'Monitoring dongle offline', p: 'P08', c: 'C14', r: 'R01', parts: [['COMM', 1]], h: [1, 2], findings: 'Communication module unresponsive; no LED activity.', note: 'Replaced the communication module and configured APN and plant ID; data visible in the portal again.' },
];
const STRING = [
  { key: 'mc4', title: 'Low string current', p: 'P05', c: 'C03', r: 'R06', parts: [['MC4-PAIR', 1]], h: [1, 3], findings: 'Burnt MC4 connector on the string; high contact resistance.', note: 'Replaced the connector pair, re-terminated with a calibrated crimp tool; string current back to the expected value.' },
  { key: 'fuse', title: 'String with zero current', p: 'P06', c: 'C09', r: 'R01', parts: [['FUSE-15A', 2]], h: [1, 2], findings: 'String fuse blown on both poles.', note: 'Replaced both string fuses after checking Voc and polarity; string producing normally.' },
];
const MODULE = { key: 'hot', title: 'Hot spot on module', p: 'P10', c: 'C06', r: 'R05', parts: [], h: [1, 2], findings: 'Localised soiling (bird droppings) causing a hot spot.', note: 'Cleaned the module surface with DI water; thermal image afterwards shows no anomaly.' };
const VEG = { key: 'veg', title: 'Vegetation shading on rows', p: 'P05', c: 'C07', r: 'R09', parts: [], h: [4, 10], findings: 'Grass and weeds shading the lower module row.', note: 'Mowed between rows and along the fence; lower rows fully unshaded, string currents balanced.', external: { vendor: 'Zelena Linija DOOEL', description: 'Mowing contractor', min: 12000, max: 24000, p: 0.5 } };
const COMMENTS = ['On site, starting diagnosis.', 'Part taken from the Skopje warehouse.', 'Production restored, monitoring for 24 h.', 'Photos added to the record.'];

export function addHistory(S) {
  const { rng, newId, C, ORG_ID, today, settings } = S;
  const todayMs = Date.parse(`${today}T08:00:00Z`);
  const pos = new Map(C.positions.map((p) => [p.id, p]));
  const eqById = new Map(C.equipment.map((e) => [e.id, e]));
  const models = new Map(C.models.map((m) => [m.id, m]));
  const openIns = new Map(C.installations.filter((i) => !i.to).map((i) => [i.positionId, i]));
  const current = (pid) => { const i = openIns.get(pid); return i ? eqById.get(i.equipmentId) : null; };
  const siteOf = (p) => { let x = p; while (x.parentId) x = pos.get(x.parentId); return x; };
  const children = (pid) => C.positions.filter((p) => p.parentId === pid);
  const users = C.users.filter((u) => u.active);
  const techs = users.filter((u) => u.role === 'employee');
  const meta = (at, by) => ({ orgId: ORG_ID, createdAt: at, createdBy: by, updatedAt: at, updatedBy: by });
  const audit = (at, actorId, action, wo, key, params = {}, extra = {}) => C.audit.push({
    id: newId('aud'), orgId: ORG_ID, at, actorId, action, entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId,
    positionId: wo.positionId, before: null, after: null, reason: null, summary: { key, params: { number: wo.number, ...params } }, ...extra,
  });

  C.failureCodes = S.failureCodes;
  C.suppliers = SUPPLIERS.map((s) => {
    const { key, ...rest } = s;
    return { id: `sup_${key}`, ...rest, ...meta('2025-01-10T08:00:00Z', 'usr_admin') };
  });
  C.parts = PARTS.map(([pn, name, category, manufacturer, unitCost, minQty, target, sup, location, leadTimeDays, criticality]) => ({
    id: partId(pn), partNumber: pn, name, category, manufacturer, unitCost, minQty, target, supplierId: `sup_${sup}`,
    location, leadTimeDays, criticality, description: '', ...meta('2025-01-10T08:00:00Z', 'usr_admin'),
  }));
  const partByPn = new Map(C.parts.map((p) => [p.partNumber, p]));
  const issued = new Map();
  C.stockMovements = [];
  C.costLines = [];
  C.workOrders = [];
  C.warrantyClaims = [];
  C.approvals = [];

  const kwpOf = (p) => {
    if (p.kind === 'inverter') return p.dcKWp;
    if (p.kind === 'string') return (p.moduleCount * 550) / 1000;
    if (p.kind === 'module') return 0.55;
    return children(p.id).reduce((s, c) => s + kwpOf(c), 0);
  };
  const pickW = (list) => {
    const total = list.reduce((s, x) => s + x.w, 0);
    let r = rng.next() * total;
    for (const x of list) { r -= x.w; if (r < 0) return x; }
    return list[list.length - 1];
  };
  const at = (m, from = 0, to = 29) => START + (m * 30 + rng.int(from, to)) * DAY + rng.int(7, 15) * HOUR;

  // 1. Specs (when/where/what), then sort chronologically so numbers follow time.
  const specs = [];
  const modelKey = (e) => e.modelId.replace('mdl_', '');
  const RATE = { hua100: 0.025, sma110: 0.03, sun110: 0.035 };
  for (const inv of C.positions.filter((p) => p.kind === 'inverter')) {
    const mk = modelKey(current(inv.id));
    for (let m = 0; m < MONTHS; m++) if (rng.next() < RATE[mk]) specs.push({ t: at(m), pos: inv, sc: pickW(INV) });
  }
  const strings = C.positions.filter((p) => p.kind === 'string');
  const modules = C.positions.filter((p) => p.kind === 'module');
  for (let m = 0; m < MONTHS; m++) {
    if (rng.chance(0.8)) specs.push({ t: at(m), pos: rng.pick(strings), sc: rng.pick(STRING) });
    if (rng.chance(0.25)) specs.push({ t: at(m), pos: rng.pick(modules), sc: MODULE });
  }
  for (const site of C.positions.filter((p) => p.kind === 'site')) {
    const blocks = children(site.id);
    for (let q = 0; q < 6; q++) if (rng.chance(0.85)) specs.push({ t: START + (q * 91 + rng.int(0, 60)) * DAY + 8 * HOUR, pos: rng.pick(blocks), sc: VEG });
  }
  specs.sort((a, b) => a.t - b.t);

  let n = 0;
  let replaced = 0;
  const addCost = (wo, f, by, atIso) => C.costLines.push({ id: newId('cost'), workOrderId: wo.id, purchaseOrderId: null, warrantyClaimId: null, note: '', date: atIso.slice(0, 10), ...f, ...meta(atIso, by) });
  const issuePart = (wo, pn, qty, atMs, by) => {
    const p = partByPn.get(pn);
    issued.set(pn, (issued.get(pn) || 0) + qty);
    C.stockMovements.push({ id: newId('mv'), partId: p.id, kind: 'issue', qty: -qty, unitCost: p.unitCost, workOrderId: wo.id, purchaseOrderId: null, reason: wo.number, at: iso(atMs), ...meta(iso(atMs), by) });
    addCost(wo, { kind: 'part', partId: p.id, quantity: qty, unitCost: p.unitCost, amount: qty * p.unitCost, note: p.name }, by, iso(atMs));
  };
  const addLabour = (wo, userId, hours, atMs) => addCost(wo, { kind: 'labour', userId, hours, quantity: hours, unitCost: settings.labourRate, amount: Math.round(hours * settings.labourRate) }, userId, iso(atMs));
  const permitAll = () => Object.fromEntries(PERMIT_ITEMS.map((k) => [k, true]));
  const newWo = (p, sc, tReport, reporter, extra) => {
    n++;
    const loss = estimateLoss({ kwp: kwpOf(p), date: iso(tReport), tariff: settings.tariff });
    const priority = priorityFor(loss.value, settings.priorityThresholds);
    const eq = current(p.id);
    return {
      id: newId('wo'), orgId: ORG_ID, number: `WO-${String(n).padStart(6, '0')}`, type: 'corrective',
      positionId: p.id, equipmentId: eq?.id ?? null, siteId: siteOf(p).id, title: sc.title, description: sc.findings,
      priority, suggestedPriority: priority, priorityOverrideReason: null, status: 'open', assigneeId: null,
      reportedAt: iso(tReport), reportedBy: reporter.id, assignedAt: null, startedAt: null, completedAt: null,
      dueDate: day(tReport + SLA_DAYS[priority] * DAY), problemCode: sc.p, causeCode: null, remedyCode: null,
      findings: '', completionNote: '', permit: {}, holdReason: null, cancelReason: null, estLostKWh: loss.kwh, estLostValue: loss.value,
      pmOccurrenceId: null, inspectionId: null, comments: [], ...meta(iso(tReport), reporter.id), ...extra,
    };
  };

  function replaceUnit(p, old, tMs, disposition, by) {
    const m = models.get(old.modelId);
    const ins = openIns.get(p.id);
    Object.assign(ins, { to: iso(tMs), endReason: 'replaced', updatedAt: iso(tMs), updatedBy: by });
    const unit = {
      id: newId('eq'), modelId: m.id, serial: `${m.serialPrefix}${rng.int(100000000, 999999999)}`, status: 'operational', lifecycle: 'installed',
      purchaseDate: day(tMs), purchaseCost: m.price, warrantyEnd: addYears(tMs, m.warrantyYears), replacesId: old.id, replacedById: null, ...meta(iso(tMs), by),
    };
    Object.assign(old, { lifecycle: disposition, status: 'out_of_service', replacedById: unit.id, updatedAt: iso(tMs), updatedBy: by });
    C.equipment.push(unit);
    eqById.set(unit.id, unit);
    const ni = { id: newId('ins'), equipmentId: unit.id, positionId: p.id, from: iso(tMs), to: null, reason: 'replacement', endReason: null, ...meta(iso(tMs), by) };
    C.installations.push(ni);
    openIns.set(p.id, ni);
    C.audit.push({ id: newId('aud'), orgId: ORG_ID, at: iso(tMs), actorId: 'usr_admin', action: 'equipment.replace', entityType: 'position', entityId: p.id, siteId: siteOf(p).id, positionId: p.id, before: { equipmentId: old.id, serial: old.serial }, after: { equipmentId: unit.id, serial: unit.serial }, reason: 'Power stage failure', summary: { key: 'audit.equipment.replace', params: { code: p.code, old: old.serial, new: unit.serial } } });
    return unit;
  }

  // 2. Completed history.
  const CLAIM_STEPS = [['draft', 0], ['submitted', 1], ['approved', 7], ['shipped', 9], ['credited', 40]];
  const CLAIM_STOP = ['credited', 'shipped', 'submitted'];
  for (const s of specs) {
    const reporter = rng.pick(users);
    const tech = rng.pick(techs);
    const tAssign = s.t + rng.int(1, 24) * HOUR;
    const tStart = tAssign + rng.int(2, 48) * HOUR;
    const tDone = tStart + rng.int(1, 72) * HOUR;
    if (tDone > todayMs - DAY) continue;
    const sc = s.sc;
    const wo = newWo(s.pos, sc, s.t, reporter, {});
    let remedy = sc.r, note = sc.note;
    const eq = current(s.pos.id);
    const ext = [];
    let replacePlan = false;
    if (sc.key === 'igbt') {
      if (replaced < 3 && eq && eq.warrantyEnd >= day(tDone)) replacePlan = true;
      else { remedy = 'R03'; note = 'Power stage repaired by the external service partner; unit tested under load and returned to operation.'; ext.push({ vendor: 'Inverter Service Balkan DOOEL', description: 'Power stage repair', amount: rng.int(38, 52) * 1000 }); }
    }
    if (sc.external && rng.chance(sc.external.p)) ext.push({ vendor: sc.external.vendor, description: sc.external.description, amount: rng.int(sc.external.min / 1000, sc.external.max / 1000) * 1000 });
    Object.assign(wo, {
      status: 'completed', assigneeId: tech.id, assignedAt: iso(tAssign), startedAt: iso(tStart), completedAt: iso(tDone),
      causeCode: sc.c, remedyCode: remedy, findings: sc.findings, completionNote: note, permit: permitAll(),
      comments: rng.chance(0.5) ? [{ id: newId('cmt'), at: iso(tStart + HOUR), userId: tech.id, text: rng.pick(COMMENTS) }] : [],
      updatedAt: iso(tDone), updatedBy: tech.id,
    });
    C.workOrders.push(wo);
    const hours = Math.round(rng.float(sc.h[0], sc.h[1]) * 2) / 2 || 0.5;
    if (hours >= 3) {
      const helper = rng.pick(techs.filter((u) => u.id !== tech.id));
      addLabour(wo, tech.id, Math.ceil(hours / 2 * 2) / 2, tDone);
      addLabour(wo, helper.id, Math.floor(hours / 2 * 2) / 2 || 0.5, tDone);
    } else addLabour(wo, tech.id, hours, tDone);
    const mk = eq ? modelKey(eq) : null;
    for (const [pn0, qty] of sc.parts) {
      const pn = pn0 === 'FAN' ? FAN[mk] : pn0 === 'COMM' ? COMM[mk] : pn0;
      if (pn) issuePart(wo, pn, qty, tDone - HOUR, tech.id);
    }
    for (const x of ext) addCost(wo, { kind: 'external', quantity: 1, unitCost: x.amount, amount: x.amount, vendor: x.vendor, note: x.description }, tech.id, iso(tDone));
    audit(iso(s.t), reporter.id, 'wo.create', wo, 'audit.wo.create', { title: wo.title });
    audit(iso(tDone), tech.id, 'wo.transition', wo, 'audit.wo.completed', {}, { before: { status: 'in_progress' }, after: { status: 'completed' } });
    if (replacePlan) {
      const m = models.get(eq.modelId);
      const unit = replaceUnit(s.pos, eq, tDone, 'rma', 'usr_admin');
      addCost(wo, { kind: 'replacement', equipmentId: unit.id, quantity: 1, unitCost: m.price, amount: m.price, note: `${m.manufacturer} ${m.model} ${unit.serial}` }, 'usr_admin', iso(tDone));
      const stop = CLAIM_STOP[replaced];
      const history = [];
      for (const [st, d] of CLAIM_STEPS) {
        const tt = tDone + d * DAY;
        if (tt > todayMs) break;
        history.push({ at: iso(tt), status: st, by: 'usr_admin' });
        if (st === stop) break;
      }
      const last = history[history.length - 1];
      const claim = {
        id: newId('wc'), workOrderId: wo.id, equipmentId: eq.id, manufacturer: m.manufacturer, status: last.status,
        rmaNumber: history.some((h) => h.status === 'approved') ? `RMA-${rng.int(100000, 999999)}` : '',
        creditedAmount: last.status === 'credited' ? m.price : 0, note: '', history, ...meta(iso(tDone), 'usr_admin'),
      };
      C.warrantyClaims.push(claim);
      if (claim.status === 'credited') {
        C.costLines.push({ id: newId('cost'), workOrderId: wo.id, purchaseOrderId: null, warrantyClaimId: claim.id, kind: 'warranty_credit', quantity: 1, unitCost: -m.price, amount: -m.price, date: last.at.slice(0, 10), note: `RMA ${claim.rmaNumber}`, ...meta(last.at, 'usr_admin') });
      }
      replaced++;
    }
  }

  // 3. A module removed after hail (empty position awaiting an approved replacement).
  const hailPos = modules[rng.int(0, modules.length - 1)];
  const hailUnit = current(hailPos.id);
  const tHail = todayMs - 14 * DAY;
  const hailReporter = techs[0];
  const hailWo = newWo(hailPos, { title: 'Broken module glass after hail', findings: 'Front glass shattered on one module; string isolated.', p: 'P09' }, tHail, hailReporter, {});
  Object.assign(hailWo, {
    status: 'completed', assigneeId: hailReporter.id, assignedAt: iso(tHail + HOUR), startedAt: iso(tHail + 2 * HOUR), completedAt: iso(tHail + 5 * HOUR),
    causeCode: 'C14', remedyCode: 'R02', findings: 'Front glass shattered on one module after hail; no other damage found in the row.',
    completionNote: 'Removed the damaged module and bridged the string safely; replacement module requested through approval.', permit: permitAll(),
  });
  C.workOrders.push(hailWo);
  addLabour(hailWo, hailReporter.id, 2, tHail + 5 * HOUR);
  audit(iso(tHail), hailReporter.id, 'wo.create', hailWo, 'audit.wo.create', { title: hailWo.title });
  audit(iso(tHail + 5 * HOUR), hailReporter.id, 'wo.transition', hailWo, 'audit.wo.completed');
  const hi = openIns.get(hailPos.id);
  Object.assign(hi, { to: iso(tHail + 4 * HOUR), endReason: 'removed' });
  openIns.delete(hailPos.id);
  Object.assign(hailUnit, { lifecycle: 'scrapped', status: 'out_of_service' });

  // 4. Active WOs for every non-operational inverter.
  const CYCLE = ['open', 'assigned', 'in_progress', 'open', 'assigned', 'in_progress', 'on_hold'];
  const ACTIVE_SC = { not_working: [INV[3], INV[1]], in_maintenance: [INV[0], INV[4], INV[6]] };
  const troubled = C.positions.filter((p) => p.kind === 'inverter' && ['not_working', 'in_maintenance'].includes(current(p.id)?.status))
    .sort((a, b) => a.code.localeCompare(b.code));
  const activeByPos = new Map();
  troubled.forEach((p, i) => {
    const eq = current(p.id);
    const sc = rng.pick(ACTIVE_SC[eq.status]);
    const tReport = todayMs - rng.int(1, 20) * DAY - rng.int(0, 6) * HOUR;
    const reporter = rng.pick(users);
    const status = CYCLE[i % CYCLE.length];
    const wo = newWo(p, sc, tReport, reporter, { description: sc.findings });
    if (status !== 'open') {
      const tech = rng.pick(techs);
      Object.assign(wo, { status, assigneeId: tech.id, assignedAt: iso(tReport + 3 * HOUR) });
      if (status === 'in_progress' || status === 'on_hold') {
        Object.assign(wo, { startedAt: iso(tReport + 20 * HOUR), permit: permitAll(), causeCode: sc.c });
        addLabour(wo, tech.id, 1.5, tReport + 22 * HOUR);
      }
      if (status === 'on_hold') wo.holdReason = 'Waiting for spare part from supplier';
    }
    C.workOrders.push(wo);
    activeByPos.set(p.id, wo);
    audit(iso(tReport), reporter.id, 'wo.create', wo, 'audit.wo.create', { title: wo.title });
  });

  // 5. Pending approvals.
  const nw = troubled.find((p) => current(p.id).status === 'not_working');
  if (nw) {
    const m = models.get(current(nw.id).modelId);
    const wo = activeByPos.get(nw.id);
    C.approvals.push({
      id: newId('apr'), type: 'replace_equipment', status: 'pending', note: 'Power stage failure confirmed on site; spare unit available.',
      payload: { positionId: nw.id, modelId: m.id, serial: `${m.serialPrefix}${rng.int(100000000, 999999999)}`, disposition: 'rma', reason: 'Power stage failure', woId: wo.id, cost: m.price },
      requestedBy: wo.reportedBy === 'usr_admin' ? techs[1].id : wo.reportedBy, requestedAt: iso(todayMs - DAY), decidedBy: null, decidedAt: null, decisionNote: null,
      siteId: siteOf(nw).id, positionId: nw.id, ...meta(iso(todayMs - DAY), techs[1].id),
    });
  }
  C.approvals.push({
    id: newId('apr'), type: 'create_equipment', status: 'pending', note: 'Replacement for the module removed after hail.',
    payload: { positionId: hailPos.id, modelId: 'mdl_ja550', serial: `JA2105${rng.int(100000000, 999999999)}`, reason: 'Replace module removed after hail damage', cost: 6800 },
    requestedBy: hailReporter.id, requestedAt: iso(tHail + 6 * HOUR), decidedBy: null, decidedAt: null, decisionNote: null,
    siteId: siteOf(hailPos).id, positionId: hailPos.id, ...meta(iso(tHail + 6 * HOUR), hailReporter.id),
  });

  // 6. Opening stock = target + everything issued, so the ledger ends at the catalog target.
  for (const p of C.parts) {
    C.stockMovements.unshift({ id: newId('mv'), partId: p.id, kind: 'receive', qty: p.target + (issued.get(p.partNumber) || 0), unitCost: p.unitCost, workOrderId: null, purchaseOrderId: null, reason: 'Opening stock', at: '2025-05-20T08:00:00Z', ...meta('2025-05-20T08:00:00Z', 'usr_admin') });
  }
  for (const p of C.parts) delete p.target;
  C.workOrders.sort((a, b) => a.number.localeCompare(b.number));
  return { woCount: n };
}
```

Rewrite `js/seed/generate.js` with these changes and keep everything else identical:
- `SEED_VERSION = 2`
- import `failureCodeRecords` and `addHistory`
- after the fleet loop, call `addHistory` and set the org counter

**File:** `js/seed/generate.js`

```js
import { makeRng } from '../core/prng.js';
import { ulid } from '../core/ids.js';
import { DEFAULT_SETTINGS } from '../domain/settings.js';
import { failureCodeRecords } from '../domain/taxonomy.js';
import { addHistory } from './history.js';

// SYNTHETIC DEMO DATA. Parameters are realistic for North Macedonian C&I / small-utility PV,
// but no record represents a real asset. Replace with ingestion of real exports later (see docs/gaps.md).
export const SEED_VERSION = 2;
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
  { code: 'SK01', name: 'Skopje – Ilinden', city: 'Skopje', address: 'Industrial zone Ilinden bb, 1041 Ilinden', lat: 41.994, lng: 21.566, kwp: 2400, blocks: 4, models: ['hua100'], commissioned: '2021-06-15', detailed: true },
  { code: 'BT01', name: 'Bitola – Žabeni', city: 'Bitola', address: 'Žabeni bb, 7000 Bitola', lat: 41.064, lng: 21.39, kwp: 4800, blocks: 6, models: ['sma110', 'sun110'], commissioned: '2022-04-20' },
  { code: 'ST01', name: 'Štip – Novo Selo', city: 'Štip', address: 'Novo Selo bb, 2000 Štip', lat: 41.741, lng: 22.203, kwp: 1200, blocks: 3, models: ['hua100'], commissioned: '2020-09-01' },
  { code: 'KV01', name: 'Kavadarci – Vozarci', city: 'Kavadarci', address: 'Vozarci bb, 1430 Kavadarci', lat: 41.46, lng: 22.0, kwp: 600, blocks: 3, models: ['sun110'], commissioned: '2023-05-10' },
  { code: 'SR01', name: 'Strumica – Murtino', city: 'Strumica', address: 'Murtino bb, 2400 Strumica', lat: 41.42, lng: 22.69, kwp: 3000, blocks: 5, models: ['sma110'], commissioned: '2022-10-05' },
];

const USERS = [
  { key: 'admin', name: 'Aleksandar Petrovski', role: 'admin', email: 'a.petrovski@sonce.example', phone: '+389 70 100 200', active: true },
  { key: 'e1', name: 'Marija Trajkovska', role: 'employee', email: 'm.trajkovska@sonce.example', phone: '+389 70 100 201', active: true },
  { key: 'e2', name: 'Goran Nikolovski', role: 'employee', email: 'g.nikolovski@sonce.example', phone: '+389 70 100 202', active: true },
  { key: 'e3', name: 'Elena Dimitrova', role: 'employee', email: 'e.dimitrova@sonce.example', phone: '+389 70 100 203', active: true },
  { key: 'e4', name: 'Stefan Ilievski', role: 'employee', email: 's.ilievski@sonce.example', phone: '+389 70 100 204', active: false },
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
  C.orgs.push({ id: ORG_ID, name: 'Sonce Energija DOOEL', currency: 'MKD', secondaryCurrency: 'EUR', settings: structuredClone(DEFAULT_SETTINGS), counters: { wo: 0 }, ...stamp(T) });
  for (const u of USERS) {
    const { key, ...rest } = u;
    C.users.push({ id: `usr_${key}`, ...rest, permOverrides: {}, notificationPrefs: {}, ...stamp(T) });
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
      const str = addPosition(at, { kind: 'string', parentId: mppts.get(mi).id, code: `${inv.code}-S${pad(k + 1)}`, name: `String ${k + 1}`, moduleCount: STRING_LEN });
      for (let j = 0; j < STRING_LEN; j++) {
        const pos = addPosition(at, { kind: 'module', parentId: str.id, code: `${str.code}-${pad(j + 1)}`, name: `Module ${j + 1}` });
        install(mod, pos, at, rng.chance(0.004) ? 'not_working' : 'operational', { flashPmax: Math.round((mod.wp + rng.float(0, 5)) * 10) / 10 });
      }
    }
  }

  for (const s of SITES) {
    const at = `${s.commissioned}T09:00:00Z`;
    const site = addPosition(at, {
      kind: 'site', parentId: null, code: s.code, name: s.name, city: s.city, address: s.address,
      lat: s.lat, lng: s.lng, commissionedAt: s.commissioned,
      description: `${(s.kwp / 1000).toFixed(1)} MWp ground-mounted plant with string inverters.`,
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
        kind: 'block', parentId: site.id, code: `${s.code}-${letter}`, name: `Block ${letter}`,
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
        kind: 'inverter', parentId: blk.id, code: `${blk.code}-INV${n}`, name: `Inverter ${n}`,
        ratedKw: m.ratedKw, dcKWp: Math.round(m.ratedKw * DC_AC_RATIO * 10) / 10,
        layout: { x: Math.round(L.x + (slot + 0.5) * (L.w / perBlock)), y: Math.round(L.y + L.h - 20) },
      });
      install(m, inv, at, inverterStatus());
      if (s.detailed) addStrings(inv, m, at);
    }
  }

  const { woCount } = addHistory({ rng, newId, C, ORG_ID, today, settings: DEFAULT_SETTINGS, failureCodes: failureCodeRecords(ORG_ID) });
  C.orgs[0].counters.wo = woCount;

  C.audit.push({
    id: 'aud_seed', orgId: ORG_ID, at: `${today}T07:00:00Z`, actorId: 'system', action: 'seed.import',
    entityType: 'org', entityId: ORG_ID, siteId: null, positionId: null, before: null, after: null, reason: null,
    summary: { key: 'audit.seed.import', params: {} },
  });
  for (const name of Object.keys(C)) {
    if (['orgs', 'users', 'models', 'meta'].includes(name)) continue;
    for (const r of C[name]) if (!r.orgId) r.orgId = ORG_ID;
  }
  C.meta.push({ id: 'seedVersion', value: SEED_VERSION }, { id: 'simToday', value: null });
  return { version: SEED_VERSION, collections: C };
}
```

**File:** `tests/domain/seed-m2.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSeed } from '../../js/seed/generate.js';
import { createRepo } from '../../js/store/repo.js';
import { completionGaps, ACTIVE, woCost } from '../../js/domain/workorders.js';
import { partQty } from '../../js/domain/inventory.js';
import { PARTS, partId } from '../../js/seed/catalog.js';
import { APPROVAL_TYPES } from '../../js/domain/actions/approvals.js';
import * as H from '../../js/domain/hierarchy.js';

const { collections: C } = generateSeed();
const repo = createRepo();
for (const [c, rows] of Object.entries(C)) await repo.bulkPut(c, rows);

test('history volume and numbering', () => {
  const done = C.workOrders.filter((w) => w.status === 'completed');
  assert.ok(done.length >= 70 && done.length <= 160, String(done.length));
  const nums = C.workOrders.map((w) => w.number);
  assert.equal(new Set(nums).size, nums.length);
  assert.equal(repo.all('orgs')[0].counters.wo, C.workOrders.length);
  for (const w of C.workOrders) assert.ok(repo.get('positions', w.positionId), w.number);
});

test('every completed WO satisfies completion guards and has costs', () => {
  for (const w of C.workOrders.filter((x) => x.status === 'completed')) {
    assert.deepEqual(completionGaps(repo, w), [], w.number);
    assert.ok(woCost(repo, w.id).labour > 0, w.number);
    assert.ok(w.completedAt > w.reportedAt, w.number);
  }
});

test('stock ledger never negative and ends at catalog targets; some parts low', () => {
  for (const [pn, , , , , , target] of PARTS) {
    const moves = C.stockMovements.filter((m) => m.partId === partId(pn)).sort((a, b) => a.at.localeCompare(b.at));
    let q = 0;
    for (const m of moves) { q += m.qty; assert.ok(q >= 0, pn); }
    assert.equal(partQty(repo, partId(pn)), target, pn);
  }
  assert.ok(C.parts.filter((p) => partQty(repo, p.id) <= p.minQty).length >= 3);
});

test('each non-operational inverter has exactly one active WO; no active WO elsewhere', () => {
  const active = C.workOrders.filter((w) => ACTIVE.includes(w.status));
  for (const p of C.positions.filter((x) => x.kind === 'inverter')) {
    const st = H.currentEquipment(repo, p.id).status;
    const n = active.filter((w) => w.positionId === p.id).length;
    assert.equal(n, ['not_working', 'in_maintenance'].includes(st) ? 1 : 0, p.code);
  }
  const statuses = new Set(active.map((w) => w.status));
  for (const s of ACTIVE) assert.ok(statuses.has(s), s);
});

test('three replacements with linked units and claims; one credited', () => {
  const replaced = C.equipment.filter((e) => e.replacedById);
  assert.equal(replaced.length, 3);
  for (const old of replaced) {
    const unit = repo.get('equipment', old.replacedById);
    assert.equal(unit.replacesId, old.id);
    assert.equal(H.currentPosition(repo, old.id), null);
    assert.ok(H.currentPosition(repo, unit.id));
  }
  assert.equal(C.warrantyClaims.length, 3);
  const credited = C.warrantyClaims.filter((c) => c.status === 'credited');
  assert.equal(credited.length, 1);
  assert.ok(C.costLines.some((l) => l.kind === 'warranty_credit' && l.amount < 0 && l.warrantyClaimId === credited[0].id));
});

test('exactly one empty module position and two valid pending approvals', () => {
  const empty = C.positions.filter((p) => (p.kind === 'module' || p.kind === 'inverter') && !H.currentEquipment(repo, p.id));
  assert.equal(empty.length, 1);
  const pending = C.approvals.filter((a) => a.status === 'pending');
  assert.equal(pending.length, 2);
  const ctx = { repo, settings: repo.all('orgs')[0].settings, today: '2026-12-03' };
  for (const a of pending) assert.equal(APPROVAL_TYPES[a.type].validate(ctx, a.payload), null, a.type);
});
```

Update the M1 tests that the new seed changes:

**File:** `tests/domain/seed.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSeed, ORG_ID } from '../../js/seed/generate.js';
import { COLLECTIONS } from '../../js/store/collections.js';

const seed = generateSeed();
const C = seed.collections;

test('is deterministic for the same seed', () => {
  assert.equal(JSON.stringify(generateSeed()), JSON.stringify(seed));
  assert.notEqual(JSON.stringify(generateSeed({ seed: 7 })), JSON.stringify(seed));
});

test('only known collections', () => {
  for (const k of Object.keys(C)) assert.ok(COLLECTIONS.includes(k), k);
});

test('fleet shape: 5 sites, 21 blocks, 94 inverters, modules only at SK01', () => {
  const kinds = (k) => C.positions.filter((p) => p.kind === k);
  assert.equal(kinds('site').length, 5);
  assert.equal(kinds('block').length, 21);
  assert.equal(kinds('inverter').length, 94);
  assert.equal(kinds('module').length, 4400);
  assert.deepEqual([...new Set(kinds('module').map((p) => p.code.slice(0, 4)))], ['SK01']);
});

test('referential integrity and org scoping', () => {
  const pos = new Set(C.positions.map((p) => p.id));
  const eq = new Set(C.equipment.map((e) => e.id));
  const mdl = new Set(C.models.map((m) => m.id));
  for (const p of C.positions) if (p.parentId) assert.ok(pos.has(p.parentId), p.code);
  for (const e of C.equipment) assert.ok(mdl.has(e.modelId));
  for (const i of C.installations) { assert.ok(pos.has(i.positionId)); assert.ok(eq.has(i.equipmentId)); }
  for (const [name, rows] of Object.entries(C)) {
    if (name === 'meta') continue;
    for (const r of rows) assert.equal(r.orgId, ORG_ID, `${name}:${r.id}`);
  }
});

test('one open installation per unit and per position; only the documented empty module position', () => {
  const open = C.installations.filter((i) => !i.to);
  const byE = new Set(), byP = new Set();
  for (const i of open) {
    assert.ok(!byE.has(i.equipmentId)); assert.ok(!byP.has(i.positionId));
    byE.add(i.equipmentId); byP.add(i.positionId);
  }
  const unfilled = C.positions.filter((p) => (p.kind === 'inverter' || p.kind === 'module') && !byP.has(p.id));
  assert.equal(unfilled.length, 1);
  assert.equal(unfilled[0].kind, 'module');
  assert.ok(C.approvals.some((a) => a.type === 'create_equipment' && a.positionId === unfilled[0].id));
});

test('unique codes and ids; several inverter statuses present', () => {
  assert.equal(new Set(C.positions.map((p) => p.code)).size, C.positions.length);
  assert.equal(new Set(C.positions.map((p) => p.id)).size, C.positions.length);
  const invIds = new Set(C.installations.filter((i) => !i.to && C.positions.find((p) => p.id === i.positionId)?.kind === 'inverter').map((i) => i.equipmentId));
  const statuses = new Set(C.equipment.filter((e) => invIds.has(e.id)).map((e) => e.status));
  assert.ok(statuses.size >= 3, [...statuses].join());
});
```

**File:** `tests/domain/dispatch.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepo } from '../../js/store/repo.js';
import { generateSeed } from '../../js/seed/generate.js';
import { createDispatcher } from '../../js/domain/dispatch.js';
import { registerCoreActions } from '../../js/domain/actions/index.js';
import { createClock } from '../../js/core/dates.js';
import { createBus } from '../../js/core/events.js';
import { ACTIVE } from '../../js/domain/workorders.js';
import * as H from '../../js/domain/hierarchy.js';

async function setup() {
  const repo = createRepo();
  const { collections } = generateSeed();
  for (const [c, rows] of Object.entries(collections)) await repo.bulkPut(c, rows);
  const bus = createBus();
  let n = 0;
  const d = createDispatcher({ repo, clock: createClock(() => '2026-12-03'), newId: (p) => `${p}_${++n}`, bus });
  registerCoreActions(d);
  // An operational inverter with no active work order, so fault-rule results are predictable.
  const inv = collections.positions.find((p) => p.kind === 'inverter' && H.currentEquipment(repo, p.id).status === 'operational'
    && !repo.where('workOrders', (w) => w.positionId === p.id && ACTIVE.includes(w.status)).length);
  return { repo, d, bus, inv, eq: H.currentEquipment(repo, inv.id), admin: repo.get('users', 'usr_admin') };
}

test('setStatus updates equipment and writes a complete audit entry', async () => {
  const { repo, d, inv, eq, admin } = await setup();
  const r = d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'in_maintenance', reason: 'Fan noise' }, admin);
  assert.equal(r.ok, true);
  assert.equal(repo.get('equipment', eq.id).status, 'in_maintenance');
  assert.equal(repo.get('equipment', eq.id).updatedBy, 'usr_admin');
  const a = repo.all('audit').find((x) => x.action === 'equipment.setStatus' && x.entityId === eq.id);
  assert.equal(a.actorId, 'usr_admin');
  assert.equal(a.positionId, inv.id);
  assert.equal(a.siteId, H.siteOf(repo, inv.id).id);
  assert.deepEqual(a.before, { status: 'operational' });
  assert.deepEqual(a.after, { status: 'in_maintenance' });
  assert.equal(a.reason, 'Fan noise');
  assert.ok(a.at.startsWith('2026-12-03T'));
});

test('marking not_working returns the configured fault rule', async () => {
  const { repo, d, eq, admin } = await setup();
  const r = d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'not_working', reason: 'Offline' }, admin);
  assert.equal(r.result.followUp, repo.all('orgs')[0].settings.faultRule);
});

test('validation errors leave data untouched and write no audit', async () => {
  const { repo, d, eq, admin } = await setup();
  const before = repo.count('audit');
  const run = (p) => d.dispatch('equipment.setStatus', p, admin).error;
  assert.equal(run({ equipmentId: 'nope', status: 'operational', reason: 'x' }), 'not_found');
  assert.equal(run({ equipmentId: eq.id, status: 'bogus', reason: 'x' }), 'invalid_status');
  assert.equal(run({ equipmentId: eq.id, status: eq.status, reason: 'x' }), 'same_status');
  assert.equal(run({ equipmentId: eq.id, status: 'in_maintenance', reason: '  ' }), 'reason_required');
  assert.equal(repo.count('audit'), before);
});

test('inactive user is forbidden; unknown action rejected', async () => {
  const { repo, d, eq } = await setup();
  const inactive = repo.get('users', 'usr_e4');
  assert.equal(d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'out_of_service', reason: 'x' }, inactive).error, 'forbidden');
  assert.equal(d.dispatch('nope', {}, repo.get('users', 'usr_admin')).error, 'unknown_action');
});

test('position.update allows whitelisted fields only; no-op writes no audit', async () => {
  const { repo, d, inv } = await setup();
  const emp = repo.get('users', 'usr_e1');
  assert.equal(d.dispatch('position.update', { positionId: inv.id, changes: { code: 'X' } }, emp).error, 'invalid_field');
  assert.equal(d.dispatch('position.update', { positionId: inv.id, changes: { name: ' ' } }, emp).error, 'name_required');
  const r = d.dispatch('position.update', { positionId: inv.id, changes: { notes: 'Fan replaced 2025' } }, emp);
  assert.equal(r.ok, true);
  assert.equal(repo.get('positions', inv.id).notes, 'Fan replaced 2025');
  const count = repo.count('audit');
  const noop = d.dispatch('position.update', { positionId: inv.id, changes: { notes: 'Fan replaced 2025' } }, emp);
  assert.equal(noop.ok, true);
  assert.equal(repo.count('audit'), count);
});

test('emits change on success', async () => {
  const { d, bus, eq, admin } = await setup();
  let fired = 0;
  bus.on('change', () => fired++);
  d.dispatch('equipment.setStatus', { equipmentId: eq.id, status: 'in_maintenance', reason: 'x' }, admin);
  assert.equal(fired, 1);
});
```

- [ ] Write `seed-m2.test.js` and run it: FAIL. Implement catalog, history and the generator, and update the two M1 tests; `npm test` must PASS. Then run `npm run seed` and record the counts.
- [ ] Commit: `feat(seed): v2 history (codes, suppliers, parts ledger, WOs, replacements, claims, approvals)`.
