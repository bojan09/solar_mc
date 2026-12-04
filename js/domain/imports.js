// Bulk import (V2.6): field definitions, column mapping, normalisation and validation. Pure: (repo, rows) → issues.
// Used by the preview (live) and by the import actions (re-run at confirm against current data).
import * as H from './hierarchy.js';
import { fitsPosition } from './catalog.js';

export const IMPORT_KINDS = ['units', 'structure'];
export const PAGE = 100;
const f = (key, mk, en, syn = [], required = false) => ({ key, label: { mk, en }, syn: [key, mk, en, ...syn], required });
export const FIELDS = {
  units: [
    f('serial', 'Сериски број', 'Serial number', ['serial', 'sn', 's/n', 'сериски', 'serial no'], true),
    f('model', 'Модел', 'Model', ['модел на опрема', 'equipment model', 'manufacturer model'], true),
    f('position', 'Позиција', 'Position', ['position code', 'код на позиција', 'шифра на позиција', 'location code']),
    f('externalId', 'Стара ознака', 'Old system ID', ['external id', 'legacy id', 'old id', 'надворешна ознака']),
    f('purchaseDate', 'Датум на набавка', 'Purchase date', ['purchased', 'набавено']),
    f('cost', 'Набавна цена', 'Purchase cost', ['cost', 'price', 'цена']),
    f('commissionedAt', 'Пуштање во работа', 'Commissioned', ['commissioning date', 'commissioned at', 'датум на пуштање']),
  ],
  structure: [
    f('site', 'Централа', 'Plant', ['site', 'plant code', 'код на централа', 'локација'], true),
    f('block', 'Блок', 'Block', ['block code'], true),
    f('inverter', 'Инвертер', 'Inverter', ['inverter code', 'inv'], true),
    f('ratedKw', 'Номинална моќност kW', 'Rated kW', ['rated kw', 'kw', 'моќност']),
    f('mppt', 'MPPT', 'MPPT', ['mppt no', 'mppt input'], true),
    f('string', 'Стринг', 'String', ['string code', 'низа'], true),
    f('modules', 'Панели во стринг', 'Panels per string', ['modules', 'panels', 'панели', 'модули', 'modules per string'], true),
    f('table', 'Маса', 'Table', ['table code', 'rack', 'маса код']),
    f('zone', 'Зона', 'Zone', ['zone code']),
  ],
};

const norm = (s) => String(s ?? '').toLowerCase().replace(/[_\-.:()]+/g, ' ').replace(/\s+/g, ' ').trim();

// { fieldKey: columnIndex | null } from header names (exact synonym, then contains).
export function guessMapping(kind, headers) {
  const hs = headers.map(norm);
  const used = new Set();
  const out = {};
  for (const fd of FIELDS[kind]) {
    const syn = fd.syn.map(norm);
    let i = hs.findIndex((h, k) => !used.has(k) && syn.includes(h));
    if (i < 0) i = hs.findIndex((h, k) => !used.has(k) && h && syn.some((s) => s.length > 3 && h.includes(s)));
    out[fd.key] = i >= 0 ? i : null;
    if (i >= 0) used.add(i);
  }
  return out;
}

// Rows (string[][], header first) → items { row (1-based sheet row), values, excluded:false }.
export function applyMapping(kind, rows, mapping) {
  return rows.slice(1).map((r, i) => ({
    row: i + 2, excluded: false,
    values: Object.fromEntries(FIELDS[kind].map((fd) => [fd.key, mapping[fd.key] === null || mapping[fd.key] === undefined ? '' : String(r[mapping[fd.key]] ?? '').trim()])),
  }));
}

export const templateRows = (kind, lang = 'mk') => {
  const head = FIELDS[kind].map((fd) => fd.label[lang] || fd.label.en);
  const ex = kind === 'units'
    ? [['JA2105000000001', 'JAM72S30-550/MR', 'SK01-A-INV01-S01-01', '', '2026-11-20', '9500', ''], ['HV21000000001', 'SUN2000-100KTL-M2', '', 'OLD-INV-77', '20.11.2026', '', '']]
    : [['SK01', 'SK01-E', 'SK01-E-INV21', '100', '1', 'SK01-E-INV21-S01', '20', 'SK01-E-T01', 'SK01-E-Z'], ['SK01', 'SK01-E', 'SK01-E-INV21', '100', '1', 'SK01-E-INV21-S02', '20', 'SK01-E-T02', 'SK01-E-Z']];
  return [head, ...ex];
};

// ---- Value normalisation ----
export function parseDate(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) { const d = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s); if (d) m = [s, d[3], d[2].padStart(2, '0'), d[1].padStart(2, '0')]; }
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  const dt = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === iso ? iso : null;
}
export function parseNumber(v) {
  const s = String(v ?? '').trim().replace(/\s/g, '');
  if (!s) return '';
  const t = /,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
export const SERIAL = /^[A-Za-z0-9\-_/.]{4,40}$/;
export const CODE = /^[A-Z0-9-]{2,40}$/;
const up = (v) => String(v || '').trim().toUpperCase();
const lower = (v) => String(v || '').trim().toLowerCase();
const counts = (items, fn) => { const m = new Map(); for (const it of items) { const k = fn(it); if (k) m.set(k, (m.get(k) || 0) + 1); } return m; };

export function modelIndex(repo) {
  const m = new Map();
  const add = (k, model) => { if (!m.has(k)) m.set(k, []); if (!m.get(k).includes(model)) m.get(k).push(model); };
  for (const x of repo.all('models')) { add(lower(x.model), x); add(lower(`${x.manufacturer} ${x.model}`), x); }
  return m;
}

// ---- Units ----
export function validateUnits(repo, items, today, { canInstall = true } = {}) {
  const serials = new Set(repo.all('equipment').map((e) => lower(e.serial)));
  const exts = new Set(repo.all('equipment').map((e) => lower(e.externalId)).filter(Boolean));
  const models = modelIndex(repo);
  const posByCode = new Map(repo.all('positions').map((p) => [up(p.code), p]));
  const live = items.filter((x) => !x.excluded);
  const fSerial = counts(live, (x) => lower(x.values.serial));
  const fPos = counts(live, (x) => up(x.values.position));
  const fExt = counts(live, (x) => lower(x.values.externalId));
  for (const it of items) {
    const v = it.values, issues = [];
    const err = (field, code) => issues.push({ field, code, level: 'error' });
    const s = String(v.serial || '').trim();
    if (!s) err('serial', 'required');
    else if (!SERIAL.test(s)) err('serial', 'serial_format');
    else if (serials.has(lower(s))) err('serial', 'serial_taken');
    else if (!it.excluded && fSerial.get(lower(s)) > 1) err('serial', 'dup_file');
    const ms = models.get(lower(v.model)) || [];
    if (!String(v.model || '').trim()) err('model', 'required');
    else if (!ms.length) err('model', 'model_unknown');
    else if (ms.length > 1) err('model', 'model_ambiguous');
    it.modelId = ms.length === 1 ? ms[0].id : null;
    it.positionId = null;
    if (String(v.position || '').trim()) {
      const p = posByCode.get(up(v.position));
      if (!p) err('position', 'position_unknown');
      else if (p.decommissioned) err('position', 'position_unknown');
      else if (ms.length === 1 && !fitsPosition(repo, ms[0], p)) err('position', 'model_mismatch');
      else if (H.currentEquipment(repo, p.id)) err('position', 'position_occupied');
      else if (!it.excluded && fPos.get(up(v.position)) > 1) err('position', 'dup_file');
      else if (!canInstall) err('position', 'install_forbidden');
      else it.positionId = p.id;
    }
    if (String(v.externalId || '').trim()) {
      if (exts.has(lower(v.externalId))) err('externalId', 'external_taken');
      else if (!it.excluded && fExt.get(lower(v.externalId)) > 1) err('externalId', 'dup_file');
    }
    for (const k of ['purchaseDate', 'commissionedAt']) {
      const d = parseDate(v[k]);
      if (d === null) err(k, 'invalid_date');
      else if (d && today && d > today) err(k, 'date_in_future');
    }
    if (parseDate(v.commissionedAt) && !String(v.position || '').trim()) err('commissionedAt', 'commission_needs_position');
    const c = parseNumber(v.cost);
    if (c === null || (c !== '' && c < 0)) err('cost', 'invalid_amount');
    it.issues = issues;
  }
  return items;
}

// ---- Structure (one row = one string) ----
export function validateStructure(repo, items) {
  const pos = new Map(repo.all('positions').map((p) => [up(p.code), p]));
  const live = items.filter((x) => !x.excluded);
  const fString = counts(live, (x) => up(x.values.string));
  // In-file consistency: block → site, inverter → block, mppt → inverter, zone/table → site; one kind per code.
  const parentOf = new Map(), kindOf = new Map();
  const claim = (code, kind, parent) => {
    if (!code) return null;
    const k = kindOf.get(code);
    if (k && k !== kind) return 'code_conflict';
    kindOf.set(code, kind);
    if (parent === undefined) return null;
    if (parentOf.has(code) && parentOf.get(code) !== parent) return 'relation_mismatch';
    parentOf.set(code, parent);
    return null;
  };
  const sites = new Map(repo.where('positions', (p) => p.kind === 'site').map((p) => [up(p.code), p]));
  const locs = new Map(repo.all('locations').map((l) => [`${l.siteId}|${up(l.code)}`, l]));
  for (const it of live) {
    const v = it.values;
    const mp = mpptCode(v);
    for (const [code, kind, parent] of [[up(v.block), 'block', up(v.site)], [up(v.inverter), 'inverter', up(v.block)], [mp, 'mppt', up(v.inverter)], [up(v.string), 'string', mp]]) {
      if (code && !pos.has(code)) claim(code, kind, parent);
    }
  }
  for (const it of items) {
    const v = it.values, issues = [];
    const err = (field, code) => issues.push({ field, code, level: 'error' });
    const warn = (field, code) => issues.push({ field, code, level: 'warning' });
    for (const fd of FIELDS.structure) if (fd.required && !String(v[fd.key] || '').trim()) err(fd.key, 'required');
    const site = sites.get(up(v.site));
    if (v.site && !site) err('site', 'site_unknown');
    // Walk site → block → inverter → MPPT. An existing node must sit under the existing parent; a new node must
    // have the same parent in every row of the file.
    let parentDb = site || null;
    const node = (field, kind, code, parentCode) => {
      if (!code) { parentDb = null; return; }
      if (!CODE.test(code)) { err(field, 'invalid_code'); parentDb = null; return; }
      const ex = pos.get(code);
      if (ex) {
        if (ex.kind !== kind) err(field, 'code_conflict');
        else if (!parentDb || ex.parentId !== parentDb.id) err(field, 'relation_mismatch');
        parentDb = ex;
      } else {
        if (!it.excluded) { const c = claim(code, kind, parentCode); if (c) err(field, c); }
        parentDb = null;
      }
    };
    node('block', 'block', up(v.block), up(v.site));
    node('inverter', 'inverter', up(v.inverter), up(v.block));
    const mpRaw = String(v.mppt || '').trim();
    const mp = mpptCode(v);
    if (mpRaw && /^\d+$/.test(mpRaw) && !(Number(mpRaw) >= 1 && Number(mpRaw) <= 24)) err('mppt', 'mppt_range');
    else node('mppt', 'mppt', mp, up(v.inverter));
    const sc = up(v.string);
    if (sc) {
      if (!CODE.test(sc)) err('string', 'invalid_code');
      else if (pos.has(sc)) err('string', 'code_taken');
      else if (!it.excluded && fString.get(sc) > 1) err('string', 'dup_file');
      else if (!it.excluded && kindOf.get(sc) !== 'string') err('string', 'code_conflict');
    }
    const n = parseNumber(v.modules);
    if (String(v.modules || '').trim() && !(Number.isInteger(n) && n >= 1 && n <= 40)) err('modules', 'modules_range');
    const kw = parseNumber(v.ratedKw);
    if (kw === null || (kw !== '' && kw < 0)) err('ratedKw', 'invalid_number');
    for (const field of ['table', 'zone']) {
      const code = up(v[field]);
      if (!code) continue;
      if (!CODE.test(code)) { err(field, 'invalid_code'); continue; }
      const l = site ? locs.get(`${site.id}|${code}`) : null;
      if (l && l.kind !== field) err(field, 'code_conflict');
      else if (l && field === 'table') warn(field, 'table_reused');
    }
    if (up(v.zone) && !up(v.table)) err('zone', 'zone_needs_table');
    it.issues = issues;
  }
  return items;
}
export function mpptCode(v) {
  const raw = String(v.mppt || '').trim();
  if (!raw) return '';
  return /^\d+$/.test(raw) ? `${up(v.inverter)}-M${raw.padStart(2, '0')}` : up(raw);
}

export const hasErrors = (it) => it.issues?.some((x) => x.level === 'error');
export function summary(items) {
  const s = { total: items.length, excluded: 0, errors: 0, valid: 0, warnings: 0 };
  for (const it of items) {
    if (it.excluded) s.excluded++;
    else if (hasErrors(it)) s.errors++;
    else s.valid++;
    if (!it.excluded && it.issues?.some((x) => x.level === 'warning')) s.warnings++;
  }
  return s;
}
export const validate = (repo, kind, items, today, opts) => (kind === 'units' ? validateUnits(repo, items, today, opts) : validateStructure(repo, items));
// Errors first, then sheet order.
export const ordered = (items) => [...items].sort((a, b) => (hasErrors(b) && !b.excluded) - (hasErrors(a) && !a.excluded) || a.row - b.row);

// CSV report rows: row, status, field, issue code (translated by the caller).
export function reportRows(kind, items, tr) {
  const head = ['row', 'status', ...FIELDS[kind].map((fd) => fd.key), 'issues'];
  const rows = items.map((it) => [it.row, it.excluded ? 'excluded' : hasErrors(it) ? 'error' : 'ok', ...FIELDS[kind].map((fd) => it.values[fd.key]),
    (it.issues || []).map((x) => `${x.field}: ${tr(x.code)}`).join(' | ')]);
  return [head, ...rows];
}
