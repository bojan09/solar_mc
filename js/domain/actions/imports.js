// Bulk import actions (V2.6). Each confirm is one dispatch: revalidated against current data, all or nothing.
import { normaliseDoc } from '../documents.js';
import * as I from '../imports.js';
import { validateLayout } from '../layout.js';
import { newUnit, installation } from './equipment.js';
import * as H from '../hierarchy.js';
import { incoming, locationLink } from '../topology.js';
import { buildStation } from './stations.js';
import { unitChange } from './equipment.js';
import { buildOp, MAX_ERRORS } from '../operations.js';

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

// Every import also lands in the Import & Export History (append-only operations log).
const fmtOf = (name) => { const e = String(name || '').split('.').pop().toLowerCase(); return ['xlsx', 'csv', 'dxf'].includes(e) ? e : null; };
function opWrite(ctx, impRec, { siteCodes = [], total, created = 0, updated = 0, skipped = 0 }) {
  return { collection: 'operations', record: buildOp(ctx, {
    type: 'import', status: 'success', format: fmtOf(impRec.fileName), fileName: impRec.fileName, scope: { sites: siteCodes, datasets: [impRec.kind] },
    counts: { processed: total, created, updated, skipped, failed: 0 }, ref: impRec.number,
  }) };
}
const siteCodesOf = (repo, ids) => [...new Set(ids.map((id) => repo.get('positions', id)?.code).filter(Boolean))];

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
    writes.push(opWrite(ctx, impRec, { total: items.length, created: installed + registered, skipped: items.filter((x) => x.excluded).length }));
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
    writes.push(opWrite(ctx, impRec, { siteCodes: siteCodesOf(repo, [...sites]), total: items.length, created: c.positions, skipped: items.filter((x) => x.excluded).length }));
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
    writes.push(opWrite(ctx, impRec, { siteCodes: [site.code], total: impRec.rows, created: (c.locations || 0) + (c.located || 0), skipped: impRec.excluded }));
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

// ---- Stations: one row = one transformer station (position, unit with asset ID, installation) ----
export const stationsImport = {
  cap: 'importData',
  validate(ctx, { items }) {
    if (!ctx.can('directEquipment')) return 'forbidden';
    const e = shapeErr(items);
    if (e) return e;
    return invalid(I.validateStations(ctx.repo, clone(items), ctx.today));
  },
  apply(ctx, { items: raw, fileName, mapping }) {
    const items = I.validateStations(ctx.repo, clone(raw), ctx.today);
    const writes = [], taken = new Set(), extraAudits = [], sites = new Set();
    const impRec = record(ctx, { kind: 'stations', fileName, mapping, items, created: {} });
    let n = 0;
    for (const it of items) {
      if (it.excluded) continue;
      const v = it.values;
      const b = buildStation(ctx, { parentId: it.parentId, name: v.name, code: v.code, modelId: it.modelId, serial: v.serial, date: I.parseDate(v.installDate), notes: v.notes }, taken);
      for (const w of b.writes) writes.push(w);
      for (const w of b.writes) if (w.collection === 'equipment') w.record.importId = impRec.id;
      sites.add(b.site.id);
      extraAudits.push({ action: 'station.register', entityType: 'position', entityId: b.pos.id, siteId: b.site.id, positionId: b.pos.id, after: { code: b.code, importId: impRec.id }, summary: { key: 'audit.import.station', params: { code: b.code, number: impRec.number } } });
      n++;
    }
    impRec.created = { stations: n };
    writes.push(opWrite(ctx, impRec, { siteCodes: siteCodesOf(ctx.repo, [...sites]), total: items.length, created: n, skipped: items.filter((x) => x.excluded).length }));
    writes.unshift({ collection: 'orgs', record: ctx.org }, { collection: 'imports', record: impRec });
    return { writes, extraAudits, entityType: 'import', entityId: impRec.id, after: impRec.created, summary: { key: 'audit.import.stations', params: { number: impRec.number, n } }, result: { id: impRec.id, number: impRec.number, ...impRec.created } };
  },
};

// ---- Updates: technical fields, dates and cost of existing units, one audit entry per changed unit ----
export const updatesImport = {
  cap: 'importData',
  validate(ctx, { items }) {
    if (!ctx.can('editRecords')) return 'forbidden';
    const e = shapeErr(items);
    if (e) return e;
    return invalid(I.validateUpdates(ctx.repo, clone(items), ctx.today));
  },
  apply(ctx, { items: raw, fileName, mapping }) {
    const items = I.validateUpdates(ctx.repo, clone(raw), ctx.today);
    // Several rows may touch one unit: merge their changes first.
    const merged = new Map();
    for (const it of items) {
      if (it.excluded) continue;
      const cur = merged.get(it.unitId) || { changes: {} };
      Object.assign(cur.changes, it.changes, it.changes.specs ? { specs: { ...(cur.changes.specs || {}), ...it.changes.specs } } : {});
      merged.set(it.unitId, cur);
    }
    const writes = [], extraAudits = [];
    const impRec = record(ctx, { kind: 'updates', fileName, mapping, items, created: {} });
    let updated = 0, unchanged = 0;
    const sites = new Set();
    for (const [id, { changes }] of merged) {
      const eq = ctx.repo.get('equipment', id);
      const { next, before, after } = unitChange(ctx, eq, changes);
      if (!Object.keys(after).length) { unchanged++; continue; }
      next.updatedAt = ctx.now; next.updatedBy = ctx.actor.id;
      writes.push({ collection: 'equipment', record: next });
      const pos = H.currentPosition(ctx.repo, eq.id);
      const site = pos ? H.siteOf(ctx.repo, pos.id) : null;
      if (site) sites.add(site.id);
      extraAudits.push({ action: 'equipment.update', entityType: 'equipment', entityId: eq.id, siteId: site?.id ?? null, positionId: pos?.id ?? null, before, after,
        summary: { key: 'audit.import.update', params: { asset: eq.assetCode || eq.serial, fields: Object.keys(after).join(', '), number: impRec.number } } });
      updated++;
    }
    const skipped = items.filter((x) => x.excluded).length + unchanged;
    impRec.created = { updated, unchanged };
    writes.push(opWrite(ctx, impRec, { siteCodes: siteCodesOf(ctx.repo, [...sites]), total: items.length, updated, skipped }));
    writes.unshift({ collection: 'orgs', record: ctx.org }, { collection: 'imports', record: impRec });
    return { writes, extraAudits, entityType: 'import', entityId: impRec.id, after: impRec.created, summary: { key: 'audit.import.updates', params: { number: impRec.number, n: updated } }, result: { id: impRec.id, number: impRec.number, ...impRec.created } };
  },
};

// ---- Links: inverters to stations (active AC connections) ----
export const linksImport = {
  cap: 'importData',
  validate(ctx, { items }) {
    if (!ctx.can('editRecords')) return 'forbidden';
    const e = shapeErr(items);
    if (e) return e;
    return invalid(I.validateLinks(ctx.repo, clone(items)));
  },
  apply(ctx, { items: raw, fileName, mapping }) {
    const { repo } = ctx;
    const items = I.validateLinks(repo, clone(raw));
    const writes = [], sites = new Set();
    const impRec = record(ctx, { kind: 'links', fileName, mapping, items, created: {} });
    let created = 0, already = 0;
    for (const it of items) {
      if (it.excluded) continue;
      if (it.already) { already++; continue; }
      const inv = repo.get('positions', it.inverterId), st = repo.get('positions', it.stationId);
      const site = H.siteOf(repo, st.id);
      sites.add(site.id);
      writes.push({ collection: 'connections', record: { id: ctx.newId('con'), siteId: site.id, fromId: inv.id, fromPort: 'AC', toId: st.id, toPort: last(inv.code), kind: 'ac', from: ctx.now, to: null, reason: `Import ${impRec.number}`, endReason: null, ...meta(ctx) } });
      created++;
    }
    impRec.created = { links: created, already };
    writes.push(opWrite(ctx, impRec, { siteCodes: siteCodesOf(repo, [...sites]), total: items.length, created, skipped: items.filter((x) => x.excluded).length + already }));
    writes.unshift({ collection: 'orgs', record: ctx.org }, { collection: 'imports', record: impRec });
    return { writes, entityType: 'import', entityId: impRec.id, after: impRec.created, summary: { key: 'audit.import.links', params: { number: impRec.number, n: created } }, result: { id: impRec.id, number: impRec.number, ...impRec.created } };
  },
};

// A rejected import is logged too (status failed, with the row errors), so the history shows every attempt.
export const importFail = {
  cap: 'importData',
  validate(ctx, { kind, fileName, errors }) {
    if (!I.IMPORT_KINDS.includes(kind) && kind !== 'dxf') return 'invalid_field';
    return Array.isArray(errors) ? null : 'invalid_field';
  },
  apply(ctx, { kind, fileName, errors, total, siteCode }) {
    const op = buildOp(ctx, {
      type: 'import', status: 'failed', format: fmtOf(fileName), fileName: String(fileName || '').slice(0, 200), scope: { sites: siteCode ? [siteCode] : [], datasets: [kind] },
      counts: { processed: Number(total) || errors.length, failed: errors.length }, errors: errors.slice(0, MAX_ERRORS),
    });
    return { writes: [{ collection: 'orgs', record: ctx.org }, { collection: 'operations', record: op }], entityType: 'operation', entityId: op.id, siteId: null, positionId: null,
      summary: { key: 'audit.op.importFailed', params: { number: op.number, file: op.fileName || '—' } }, result: { id: op.id, number: op.number } };
  },
};
