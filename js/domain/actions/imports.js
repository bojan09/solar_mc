// Bulk import actions (V2.6). Each confirm is one dispatch: revalidated against current data, all or nothing.
import { normaliseDoc } from '../documents.js';
import * as I from '../imports.js';
import { validateLayout } from '../layout.js';
import { newUnit, installation } from './equipment.js';
import * as H from '../hierarchy.js';
import { incoming, locationLink } from '../topology.js';

export const MAX_ITEMS = 20000;
const MAX_SVG = 5 * 1024 * 1024;
const REPORT_LIMIT = 500;
const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const up = (v) => String(v || '').trim().toUpperCase();
const last = (code) => String(code).split('-').pop();
const pad2 = (n) => String(n).padStart(2, '0');

function nextNumber(ctx) {
  const n = (ctx.org.counters?.import || 0) + 1;
  ctx.org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), import: n } };
  return `IMP-${String(n).padStart(6, '0')}`;
}

function shapeErr(items) {
  if (!Array.isArray(items) || !items.length) return 'import_empty';
  if (items.length > MAX_ITEMS) return 'too_many_rows';
  return null;
}
function invalid(items) {
  const bad = items.filter((it) => !it.excluded && I.hasErrors(it));
  if (bad.length) return { code: 'import_invalid', details: bad.slice(0, 50).map((it) => ({ row: it.row, issues: it.issues.filter((x) => x.level === 'error') })) };
  return items.some((it) => !it.excluded) ? null : 'import_empty';
}
// Fresh copies: the payload is never mutated, validation results are recomputed here.
const clone = (items) => items.map((it) => ({ row: Number(it.row) || 0, excluded: !!it.excluded, values: { ...(it.values || {}) }, label: it.label, kind: it.kind, x: it.x, y: it.y, shape: it.shape, zoneLabel: it.zoneLabel }));

function record(ctx, { kind, fileName, siteId, mapping, items, created, extra = {} }) {
  const excluded = items.filter((it) => it.excluded);
  return {
    id: ctx.newId('imp'), number: nextNumber(ctx), kind, fileName: String(fileName || '').slice(0, 200), siteId: siteId || null, mapping: mapping || null,
    rows: items.length, imported: items.length - excluded.length, excluded: excluded.length, created,
    report: excluded.slice(0, REPORT_LIMIT).map((it) => ({ row: it.row, label: it.label ?? null, values: it.values, issues: it.issues || [] })),
    ...extra, ...meta(ctx),
  };
}

// ---- Units: register into stock, or install when a position is given ----
export const units = {
  cap: 'importData',
  validate(ctx, { items }) {
    const e = shapeErr(items);
    if (e) return e;
    return invalid(I.validateUnits(ctx.repo, clone(items), ctx.today, { canInstall: ctx.can('directEquipment') }));
  },
  apply(ctx, { items: raw, fileName, mapping }) {
    const items = I.validateUnits(ctx.repo, clone(raw), ctx.today);
    const writes = [], extraAudits = [];
    let installed = 0, registered = 0;
    const impRec = record(ctx, { kind: 'units', fileName, mapping, items, created: {} });
    const imp = { id: impRec.id };
    for (const it of items) {
      if (it.excluded) continue;
      const v = it.values;
      const cost = I.parseNumber(v.cost);
      const purchase = I.parseDate(v.purchaseDate);
      const base = newUnit(ctx, { modelId: it.modelId, serial: v.serial, cost: cost === '' ? undefined : cost, date: purchase || undefined });
      const pos = it.positionId ? ctx.repo.get('positions', it.positionId) : null;
      const unit = {
        ...base, externalId: String(v.externalId || '').trim() || null, importId: imp.id,
        lifecycle: pos ? 'installed' : 'registered', commissionedAt: pos ? I.parseDate(v.commissionedAt) || base.commissionedAt : null,
      };
      writes.push({ collection: 'equipment', record: unit });
      if (pos) { writes.push({ collection: 'installations', record: installation(ctx, unit.id, pos.id, 'new') }); installed++; } else registered++;
      extraAudits.push({
        action: 'equipment.register', entityType: 'equipment', entityId: unit.id, siteId: pos ? H.siteOf(ctx.repo, pos.id)?.id ?? null : null, positionId: pos?.id ?? null,
        after: { lifecycle: unit.lifecycle, importId: imp.id, positionId: pos?.id ?? null }, summary: { key: 'audit.import.unit', params: { asset: unit.assetCode, number: impRec.number } },
      });
    }
    impRec.created = { units: installed + registered, installed, registered };
    writes.unshift({ collection: 'orgs', record: ctx.org }, { collection: 'imports', record: impRec });
    return {
      writes, extraAudits, entityType: 'import', entityId: impRec.id, after: impRec.created,
      summary: { key: 'audit.import.units', params: { number: impRec.number, n: installed + registered } }, result: { id: impRec.id, number: impRec.number, ...impRec.created },
    };
  },
};

// ---- Structure: one row = one string (+ missing block / inverter / MPPT, panels, DC link, table) ----
export const structure = {
  cap: 'importData',
  validate(ctx, { items }) {
    if (!ctx.can('editRecords')) return 'forbidden';
    const e = shapeErr(items);
    if (e) return e;
    return invalid(I.validateStructure(ctx.repo, clone(items)));
  },
  apply(ctx, { items: raw, fileName, mapping }) {
    const { repo } = ctx;
    const items = I.validateStructure(repo, clone(raw));
    const writes = [];
    const pos = new Map(repo.all('positions').map((p) => [up(p.code), p]));
    const locs = new Map(repo.all('locations').map((l) => [`${l.siteId}|${up(l.code)}`, l]));
    const ports = new Map(), slots = new Map();
    const c = { positions: 0, strings: 0, modules: 0, connections: 0, locations: 0, links: 0 };
    const sites = new Set();
    const mk = (parent, kind, code, name, extra = {}) => {
      const p = { id: ctx.newId('pos'), kind, parentId: parent.id, code, name, decommissioned: false, notes: '', ...extra, ...meta(ctx) };
      writes.push({ collection: 'positions', record: p }); pos.set(code, p); c.positions++;
      return p;
    };
    const getOrMake = (parent, kind, code, name, extra) => pos.get(code) || mk(parent, kind, code, name, extra);
    const loc = (site, kind, code, name, parentId) => {
      const k = `${site.id}|${code}`;
      if (locs.has(k)) return locs.get(k);
      const l = { id: ctx.newId('loc'), siteId: site.id, parentId: parentId || null, kind, code, name, x: null, y: null, notes: '', ...meta(ctx) };
      writes.push({ collection: 'locations', record: l }); locs.set(k, l); c.locations++;
      return l;
    };
    for (const it of items) {
      if (it.excluded) continue;
      const v = it.values;
      const site = pos.get(up(v.site));
      sites.add(site.id);
      const block = getOrMake(site, 'block', up(v.block), `Блок ${last(v.block)}`);
      const kw = I.parseNumber(v.ratedKw);
      const inv = getOrMake(block, 'inverter', up(v.inverter), `Инвертер ${last(v.inverter)}`, { ratedKw: kw === '' ? null : kw, dcKWp: null });
      const mpCode = I.mpptCode(v);
      const mpN = /-M(\d+)$/.exec(mpCode)?.[1];
      const mp = getOrMake(inv, 'mppt', mpCode, `MPPT ${mpN ? Number(mpN) : last(mpCode)}`);
      const n = I.parseNumber(v.modules);
      const str = mk(mp, 'string', up(v.string), `Стринг ${last(v.string)}`, { moduleCount: n });
      c.strings++;
      if (!ports.has(mp.id)) ports.set(mp.id, incoming(repo, mp.id).filter((x) => x.kind === 'dc').length);
      ports.set(mp.id, ports.get(mp.id) + 1);
      writes.push({ collection: 'connections', record: { id: ctx.newId('con'), siteId: site.id, fromId: str.id, fromPort: '+/-', toId: mp.id, toPort: `IN${ports.get(mp.id)}`, kind: 'dc', from: ctx.now, to: null, reason: 'Увоз', endReason: null, ...meta(ctx) } });
      c.connections++;
      const mods = [];
      for (let j = 1; j <= n; j++) mods.push(mk(str, 'module', `${str.code}-${pad2(j)}`, `Модул ${j}`));
      c.modules += n;
      if (up(v.table)) {
        const zone = up(v.zone) ? loc(site, 'zone', up(v.zone), `Зона ${last(v.zone)}`, null) : null;
        const table = loc(site, 'table', up(v.table), `Маса ${last(v.table)}`, zone?.id);
        if (!slots.has(table.id)) slots.set(table.id, repo.where('positionLocations', (l) => l.locationId === table.id && !l.to).length);
        for (const m of mods) {
          slots.set(table.id, slots.get(table.id) + 1);
          writes.push({ collection: 'positionLocations', record: { id: ctx.newId('pl'), positionId: m.id, locationId: table.id, slot: pad2(slots.get(table.id)), from: ctx.now, to: null, reason: 'Увоз', endReason: null, ...meta(ctx) } });
          c.links++;
        }
      }
    }
    const siteId = sites.size === 1 ? [...sites][0] : null;
    const impRec = record(ctx, { kind: 'structure', fileName, mapping, siteId, items, created: c });
    writes.unshift({ collection: 'orgs', record: ctx.org }, { collection: 'imports', record: impRec });
    return {
      writes, entityType: 'import', entityId: impRec.id, siteId, after: c,
      summary: { key: 'audit.import.structure', params: { number: impRec.number, n: c.strings } }, result: { id: impRec.id, number: impRec.number, ...c },
    };
  },
};

// ---- DXF layout: tables / zones with coordinates and outlines, string links, SVG layout document ----
const UNSAFE_SVG = /<script|<foreignObject|\son[a-z]+\s*=|javascript:|href\s*=|<iframe|<!entity/i;
export const dxf = {
  cap: 'importData',
  validate(ctx, { siteId, items, svg }) {
    if (!ctx.can('editRecords')) return 'forbidden';
    const site = ctx.repo.get('positions', siteId);
    if (!site || site.kind !== 'site') return 'not_found';
    const e = shapeErr(items);
    if (e) return e;
    for (const r of items) if (!Array.isArray(r.shape) || r.shape.length < 3 || r.shape.length > 2000 || !r.shape.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) return 'invalid_field';
    if (svg !== undefined && svg !== null) {
      if (typeof svg !== 'string' || !svg.startsWith('<svg') || UNSAFE_SVG.test(svg)) return 'invalid_doc';
      if (svg.length > MAX_SVG) return 'file_too_large';
    }
    return invalid(validateLayout(ctx.repo, site, clone(items)));
  },
  apply(ctx, { siteId, items: raw, fileName, units, svg, linkStrings = true, options }) {
    const { repo } = ctx;
    const site = repo.get('positions', siteId);
    const rows = validateLayout(repo, site, clone(raw)).filter((r) => !r.excluded);
    const writes = [];
    const c = { locations: 0, located: 0, links: 0, moved: 0, documents: 0 };
    const impRec = record(ctx, { kind: 'dxf', fileName, siteId, mapping: options || null, items: validateLayout(repo, site, clone(raw)), created: c, extra: { units: String(units || '') } });
    const byCode = new Map(repo.where('locations', (l) => l.siteId === site.id).map((l) => [up(l.code), l]));
    const geo = (r) => ({ x: r.x, y: r.y, shape: r.shape, layoutImportId: impRec.id });
    const place = (r, parentId) => {
      const ex = r.locationId ? repo.get('locations', r.locationId) : null;
      if (ex) { const next = stamp(ctx, { ...ex, ...geo(r) }); writes.push({ collection: 'locations', record: next }); byCode.set(up(ex.code), next); c.located++; return next; }
      const l = { id: ctx.newId('loc'), siteId: site.id, parentId: parentId || null, kind: r.kind, code: r.code, name: `${r.kind === 'zone' ? 'Зона' : 'Маса'} ${r.label}`, notes: '', ...geo(r), ...meta(ctx) };
      writes.push({ collection: 'locations', record: l }); byCode.set(r.code, l); c.locations++;
      return l;
    };
    for (const r of rows.filter((x) => x.kind === 'zone')) place(r, null);
    for (const r of rows.filter((x) => x.kind === 'table')) {
      const table = place(r, r.zoneCode ? byCode.get(r.zoneCode)?.id : null);
      if (!linkStrings || !r.stringId) continue;
      const mods = H.childrenOf(repo, r.stringId).filter((m) => m.kind === 'module').sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
      mods.forEach((m, j) => {
        const cur = locationLink(repo, m.id);
        if (cur?.locationId === table.id) return;
        if (cur) { writes.push({ collection: 'positionLocations', record: stamp(ctx, { ...cur, to: ctx.now, endReason: `DXF ${impRec.number}` }) }); c.moved++; }
        writes.push({ collection: 'positionLocations', record: { id: ctx.newId('pl'), positionId: m.id, locationId: table.id, slot: pad2(j + 1), from: ctx.now, to: null, reason: `DXF ${impRec.number}`, endReason: null, ...meta(ctx) } });
        c.links++;
      });
    }
    if (svg) {
      const b64 = toBase64(svg);
      writes.push({ collection: 'documents', record: normaliseDoc({
        id: ctx.newId('doc'), orgId: ctx.actor.orgId, ownerType: 'position', ownerId: site.id, kind: 'layout',
        name: `${String(fileName || 'layout').replace(/\.dxf$/i, '')}.svg`.slice(0, 160), mime: 'image/svg+xml', size: svg.length,
        note: impRec.number, dataUrl: `data:image/svg+xml;base64,${b64}`, siteId: site.id, createdAt: ctx.now, createdBy: ctx.actor.id,
      }) });
      c.documents++;
    }
    writes.unshift({ collection: 'orgs', record: ctx.org }, { collection: 'imports', record: impRec });
    return {
      writes, entityType: 'import', entityId: impRec.id, siteId: site.id, after: c,
      summary: { key: 'audit.import.dxf', params: { number: impRec.number, n: c.locations + c.located } }, result: { id: impRec.id, number: impRec.number, ...c },
    };
  },
};

function toBase64(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
