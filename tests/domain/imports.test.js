import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { parseCsv, toCsv, detectDelimiter } from '../../js/core/csv.js';
import { readXlsx, serialToIso } from '../../js/core/xlsx.js';
import { parseDxf, flatten, toSvg } from '../../js/core/dxf.js';
import * as I from '../../js/domain/imports.js';
import { extract, describe, validateLayout, codeFor } from '../../js/domain/layout.js';
import * as H from '../../js/domain/hierarchy.js';
import { locationLink } from '../../js/domain/topology.js';
import { lifecycleEvents as unitTimeline } from '../../js/domain/lifecycle.js';
import { can, DEFAULT_ROLES } from '../../js/domain/permissions.js';
import { xlsx } from '../fixtures/xlsxgen.js';
import { dxf, plantDxf } from '../fixtures/dxfgen.js';

const items = (kind, rows) => I.applyMapping(kind, rows, I.guessMapping(kind, rows[0]));
const emptyModule = (repo) => repo.all('positions').find((p) => p.kind === 'module' && !H.currentEquipment(repo, p.id));

test('csv: quoting, delimiter detection, BOM, round trip', () => {
  const text = '﻿serial;model;note\r\nA1;"JAM; 550";"say ""hi"""\n\nB2;X;\n';
  assert.equal(detectDelimiter(text), ';');
  assert.deepEqual(parseCsv(text), [['serial', 'model', 'note'], ['A1', 'JAM; 550', 'say "hi"'], ['B2', 'X', '']]);
  assert.deepEqual(parseCsv(toCsv([['a', 'b;c', 'd"e']]).trim()), [['a', 'b;c', 'd"e']]);
  assert.deepEqual(parseCsv('a,b\n1,2'), [['a', 'b'], ['1', '2']]);
});

test('xlsx: shared strings, numbers, dates; legacy xls and junk rejected', async () => {
  const buf = xlsx([['Serial number', 'Model', 'Purchase date', 'Cost'], ['JA-X-0001', 'JAM72S30-550/MR', '2026-11-20', 9500], ['Ќирилица', 'SG110CX', '', '']]);
  const rows = await readXlsx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  assert.deepEqual(rows, [['Serial number', 'Model', 'Purchase date', 'Cost'], ['JA-X-0001', 'JAM72S30-550/MR', '2026-11-20', '9500'], ['Ќирилица', 'SG110CX']]);
  assert.equal(serialToIso(45000), '2023-03-15');
  const ole = new Uint8Array(64); ole.set([0xd0, 0xcf, 0x11, 0xe0]);
  await assert.rejects(readXlsx(ole.buffer), { code: 'xls_legacy' });
  await assert.rejects(readXlsx(new TextEncoder().encode('hello world, not a zip').buffer), { code: 'not_xlsx' });
});

test('mapping is guessed from Macedonian and English headers', () => {
  assert.deepEqual(I.guessMapping('units', ['Сериски број', 'Модел', 'Позиција', 'Цена']), { serial: 0, model: 1, position: 2, externalId: null, purchaseDate: null, cost: 3, commissionedAt: null });
  const m = I.guessMapping('structure', ['Plant', 'Block', 'Inverter', 'MPPT', 'String', 'Panels per string', 'Table']);
  assert.equal(m.modules, 5);
  assert.equal(m.table, 6);
});

test('unit validation: duplicates, unknown model, occupied / unfitting position, formats', async () => {
  const { repo } = await fixture();
  const taken = repo.all('equipment')[0].serial;
  const occupied = repo.all('positions').find((p) => p.kind === 'module' && H.currentEquipment(repo, p.id));
  const free = emptyModule(repo);
  const inv = repo.all('positions').find((p) => p.kind === 'inverter');
  const rows = [['serial', 'model', 'position', 'externalId', 'purchaseDate', 'cost'],
    ['NEW-0001', 'JAM72S30-550/MR', free?.code || '', '', '20.11.2026', '9.500,00'],
    ['NEW-0001', 'JAM72S30-550/MR', '', '', '', ''],
    [taken, 'JAM72S30-550/MR', '', '', '', ''],
    ['NEW-0003', 'Unknown 9000', '', '', '', ''],
    ['NEW-0004', 'JAM72S30-550/MR', occupied.code, '', '', ''],
    ['NEW-0005', 'JAM72S30-550/MR', inv.code, '', '', ''],
    ['bad serial!', 'JAM72S30-550/MR', '', '', '2026-13-01', '-5'],
    ['NEW-0007', 'JA Solar JAM72S30-550/MR', 'NOPE-1', 'X1', '', ''],
    ['NEW-0008', 'JAM72S30-550/MR', '', 'X1', '', '']];
  const it = I.validateUnits(repo, items('units', rows), '2026-12-03');
  const codes = it.map((x) => x.issues.map((i) => `${i.field}:${i.code}`).sort().join(','));
  if (free) assert.equal(codes[0], 'serial:dup_file');
  assert.equal(codes[1], 'serial:dup_file');
  assert.equal(codes[2], 'serial:serial_taken');
  assert.equal(codes[3], 'model:model_unknown');
  assert.equal(codes[4], 'position:position_occupied');
  assert.equal(codes[5], 'position:model_mismatch');
  assert.equal(codes[6], 'cost:invalid_amount,purchaseDate:invalid_date,serial:serial_format');
  assert.equal(codes[7], 'externalId:dup_file,position:position_unknown');
  assert.equal(I.parseNumber('9.500,00'), 9500);
  assert.equal(I.parseDate('20.11.2026'), '2026-11-20');
  // Excluding the duplicate clears the in-file error on the other row.
  const ex = items('units', rows); ex[1].excluded = true;
  assert.equal(I.validateUnits(repo, ex, '2026-12-03')[0].issues.length, 0);
});

test('unit import: installs into empty positions and registers stock, with asset IDs, history and timeline', async () => {
  const f = await fixture();
  const { repo, d, admin } = f;
  // Free a module slot first.
  const m = repo.all('positions').find((p) => p.kind === 'module' && H.currentEquipment(repo, p.id));
  d.dispatch('equipment.remove', { equipmentId: H.currentEquipment(repo, m.id).id, disposition: 'registered', reason: 'test' }, admin);
  const before = repo.count('equipment');
  const rows = [['Сериски број', 'Модел', 'Позиција', 'Стара ознака', 'Датум на набавка'],
    ['IMP-JA-0001', 'JAM72S30-550/MR', m.code, 'OLD-1', '2026-11-01'],
    ['IMP-HV-0001', 'SUN2000-100KTL-M2', '', 'OLD-2', '']];
  const it = items('units', rows);
  const r = d.dispatch('import.units', { items: it, fileName: 'units.csv', mapping: I.guessMapping('units', rows[0]) }, admin);
  assert.ok(r.ok, r.error);
  assert.equal(r.result.installed, 1);
  assert.equal(r.result.registered, 1);
  assert.equal(repo.count('equipment'), before + 2);
  const a = repo.all('equipment').find((e) => e.serial === 'IMP-JA-0001');
  assert.equal(H.currentEquipment(repo, m.id).id, a.id);
  assert.equal(a.lifecycle, 'installed');
  assert.match(a.assetCode, /^[A-Z]+-\d{6}$/);
  assert.equal(a.externalId, 'OLD-1');
  assert.equal(a.purchaseDate, '2026-11-01');
  const b = repo.all('equipment').find((e) => e.serial === 'IMP-HV-0001');
  assert.equal(b.lifecycle, 'registered');
  assert.equal(b.commissionedAt, null);
  const imp = repo.get('imports', r.result.id);
  assert.equal(imp.number, 'IMP-000001');
  assert.equal(imp.imported, 2);
  assert.deepEqual(unitTimeline(repo, a.id).map((e) => e.kind).sort(), ['installed', 'registered']);
  // Same file again: every row is now a duplicate → nothing is written.
  const again = d.dispatch('import.units', { items: items('units', rows), fileName: 'units.csv' }, admin);
  assert.equal(again.error, 'import_invalid');
  assert.equal(repo.count('equipment'), before + 2);
  // Excluded rows are kept in the report.
  const ex = items('units', [rows[0], ['IMP-NEW-0009', 'SG110CX', '', '', ''], ['bad!', 'x', '', '', '']]);
  ex[1].excluded = true;
  const r2 = d.dispatch('import.units', { items: ex, fileName: 'x.csv' }, admin);
  assert.ok(r2.ok);
  assert.equal(repo.get('imports', r2.result.id).report.length, 1);
});

test('import permissions: importData; installs need directEquipment; technician denied', async () => {
  const { repo, d } = await fixture();
  const tech = repo.get('users', 'usr_e1'), wh = { ...repo.get('users', 'usr_v1'), permOverrides: { importData: true } }; // a viewer the owner allowed to import (no equipment changes)
  const settings = repo.all('orgs')[0].settings;
  assert.equal(can(tech, 'importData', settings), false);
  assert.equal(can(wh, 'importData', settings), true);
  assert.ok(DEFAULT_ROLES.admin.caps.includes('importData') && !DEFAULT_ROLES.technician.caps.includes('importData'));
  const stock = items('units', [['serial', 'model'], ['WH-STOCK-01', 'SG110CX']]);
  assert.equal(d.dispatch('import.units', { items: stock }, tech).error, 'forbidden');
  assert.ok(d.dispatch('import.units', { items: stock }, wh).ok);
  const free = emptyModule(repo) || (() => { throw new Error('no empty module'); })();
  const inst = d.dispatch('import.units', { items: items('units', [['serial', 'model', 'position'], ['WH-STOCK-02', 'JAM72S30-550/MR', free.code]]) }, wh);
  assert.equal(inst.error, 'import_invalid');
  assert.equal(inst.details[0].issues[0].code, 'install_forbidden');
  assert.equal(d.dispatch('import.structure', { items: stock }, wh).error, 'forbidden');
});

test('structure import: new inverter, MPPTs, strings, panels, DC links, tables; relationship errors', async () => {
  const { repo, d, admin } = await fixture();
  const site = repo.all('positions').find((p) => p.kind === 'site' && p.code === 'SK01');
  const otherInv = repo.all('positions').find((p) => p.kind === 'inverter' && p.code.startsWith('SK01-B'));
  const head = ['Централа', 'Блок', 'Инвертер', 'Номинална моќност kW', 'MPPT', 'Стринг', 'Панели во стринг', 'Маса', 'Зона'];
  const ok = [['SK01', 'SK01-E', 'SK01-E-INV21', '100', '1', 'SK01-E-INV21-S01', '20', 'SK01-E-T01', 'SK01-E-Z'],
    ['SK01', 'SK01-E', 'SK01-E-INV21', '100', '1', 'SK01-E-INV21-S02', '20', 'SK01-E-T01', 'SK01-E-Z'],
    ['SK01', 'SK01-E', 'SK01-E-INV21', '100', '2', 'SK01-E-INV21-S03', '18', 'SK01-E-T02', 'SK01-E-Z']];
  const bad = [['SK01', 'SK01-A', otherInv.code, '', '1', 'SK01-X-S01', '20', '', ''],
    ['SK01', 'SK01-E', 'SK01-E-INV21', '', '3', 'SK01-E-INV21-S01', '20', '', ''],
    ['ZZ99', 'ZZ99-A', 'ZZ99-A-INV1', '', '1', 'ZZ99-S1', '50', '', ''],
    ['SK01', 'SK01-F', 'SK01-E-INV21', '', '1', 'SK01-F-S1', '10', '', '']];
  const it = I.validateStructure(repo, items('structure', [head, ...ok, ...bad]));
  const err = (i) => it[i].issues.filter((x) => x.level === 'error').map((x) => `${x.field}:${x.code}`).sort().join(',');
  assert.equal(err(0), 'string:dup_file'); // shares its code with row 4
  assert.equal(err(1), '');
  assert.equal(err(3), 'inverter:relation_mismatch');
  assert.equal(err(4), 'string:dup_file');
  assert.equal(err(5), 'modules:modules_range,site:site_unknown');
  assert.equal(err(6), 'inverter:relation_mismatch');
  const posBefore = repo.count('positions');
  assert.equal(d.dispatch('import.structure', { items: it }, admin).error, 'import_invalid');
  assert.equal(repo.count('positions'), posBefore);
  const r = d.dispatch('import.structure', { items: items('structure', [head, ...ok]), fileName: 's.csv' }, admin);
  assert.ok(r.ok, r.error);
  assert.deepEqual({ strings: r.result.strings, modules: r.result.modules, connections: r.result.connections, locations: r.result.locations, links: r.result.links }, { strings: 3, modules: 58, connections: 3, locations: 3, links: 58 });
  assert.equal(repo.count('positions'), posBefore + 1 + 1 + 2 + 3 + 58);
  const inv = repo.all('positions').find((p) => p.code === 'SK01-E-INV21');
  assert.equal(H.siteOf(repo, inv.id).id, site.id);
  assert.equal(inv.ratedKw, 100);
  const s2 = repo.all('positions').find((p) => p.code === 'SK01-E-INV21-S02');
  const con = repo.all('connections').find((c) => c.fromId === s2.id);
  assert.equal(con.toPort, 'IN2');
  const t01 = repo.all('locations').find((l) => l.code === 'SK01-E-T01');
  assert.equal(repo.get('locations', t01.parentId).code, 'SK01-E-Z');
  const lastMod = repo.all('positions').find((p) => p.code === 'SK01-E-INV21-S02-20');
  assert.equal(locationLink(repo, lastMod.id).slot, '40');
});

test('dxf: parse inserts with attributes, polylines, header units; reject binary and garbage', () => {
  const doc = parseDxf(dxf({ zones: [{ x: 0, y: 0, w: 100, h: 50, label: 'A-Z' }], tables: [{ x: 10, y: 10, label: 'A-INV01-S01-T' }, { x: 30, y: 10, label: 'A-INV01-S02-T', rot: 90 }] }));
  assert.equal(doc.units, 'm');
  assert.equal(doc.entities.filter((e) => e.type === 'insert').length, 2);
  assert.equal(doc.entities[1].type === 'text' || doc.entities.some((e) => e.type === 'text'), true);
  assert.equal(doc.skipped.HATCH, 1);
  const d = describe(doc);
  assert.equal(d.layers[0].name, 'TABLES');
  assert.deepEqual(d.tags, ['ID']);
  const world = flatten(doc);
  // Rotated insert (90°): block 10×4 becomes 4 wide, 10 tall.
  const rotated = world.filter((e) => e.type === 'poly' && e.closed && e.layer === 'TABLES')[1];
  const xs = rotated.pts.map((p) => p[0]), ys = rotated.pts.map((p) => p[1]);
  assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 4) < 1e-9 && Math.abs(Math.max(...ys) - Math.min(...ys) - 10) < 1e-9);
  const svg = toSvg(world, { highlight: new Set(['TABLES']) });
  assert.ok(svg.startsWith('<svg') && svg.includes('class="hl"') && !/<script/i.test(svg));
  assert.throws(() => parseDxf('AutoCAD Binary DXF\r\n\x1a\x00'), { code: 'dxf_binary' });
  assert.throws(() => parseDxf('hello\nworld\nfoo\nbar'), { code: 'not_dxf' });
});

test('dxf layout: attribute and text labels, zones, existing tables get geometry, new tables, strings linked', async () => {
  const { repo, d, admin } = await fixture();
  const site = repo.all('positions').find((p) => p.kind === 'site' && p.code === 'SK01');
  const strings = H.subtree(repo, site.id).filter((p) => p.kind === 'string').map((p) => p.code);
  const text = plantDxf('SK01', strings.slice(0, 6), { extra: [{ x: 500, y: 500, label: 'NEW-T1' }, { x: 520, y: 500, label: '' }] });
  const doc = parseDxf(text);
  const ex = extract(doc, { tableLayer: 'TABLES', labelSource: 'attrib:ID', zoneLayer: 'ZONES' });
  assert.equal(ex.tables.length, 8);
  const rows = validateLayout(repo, site, [...ex.zones, ...ex.tables]);
  const first = rows.find((r) => r.kind === 'table' && r.label === `${strings[0].slice(5)}-T`);
  assert.ok(first.locationId && first.stringId);
  assert.equal(first.zoneCode, codeFor(site, `${strings[0].split('-')[1]}-Z`));
  assert.ok(rows.find((r) => r.label === '').issues.some((x) => x.code === 'label_missing'));
  const r = d.dispatch('import.dxf', { siteId: site.id, items: rows, fileName: 'sk01.dxf', units: doc.units, svg: toSvg(ex.world) }, admin);
  assert.equal(r.error, 'import_invalid');
  rows.find((x) => x.label === '').excluded = true;
  const ok = d.dispatch('import.dxf', { siteId: site.id, items: rows, fileName: 'sk01.dxf', units: doc.units, svg: toSvg(ex.world) }, admin);
  assert.ok(ok.ok, ok.error);
  assert.equal(ok.result.located, 6 + new Set(strings.slice(0, 6).map((x) => x.split('-')[1])).size); // existing tables + their zones
  assert.equal(ok.result.locations, 1);       // NEW-T1
  assert.equal(ok.result.documents, 1);
  const t = repo.get('locations', first.locationId);
  assert.equal(t.shape.length, 4);
  assert.ok(Number.isFinite(t.x));
  assert.ok(repo.all('locations').some((l) => l.code === 'SK01-NEW-T1' && l.shape));
  const doc2 = repo.all('documents').find((x) => x.kind === 'layout' && x.ownerId === site.id && x.mime === 'image/svg+xml');
  assert.ok(doc2);
  // Text labels on polylines give the same tables.
  const ex2 = extract(parseDxf(plantDxf('SK01', strings.slice(0, 6), { mode: 'poly' })), { tableLayer: 'TABLES', labelSource: 'text', textLayer: 'LABELS' });
  assert.deepEqual(ex2.tables.map((x) => x.label).sort(), strings.slice(0, 6).map((s) => `${s.slice(5)}-T`).sort());
  // Unsafe SVG is refused.
  assert.equal(d.dispatch('import.dxf', { siteId: site.id, items: rows, svg: '<svg><script>alert(1)</script></svg>' }, admin).error, 'invalid_doc');
});

test('dxf string link moves panels from another table, closing the old link', async () => {
  const { repo, d, admin } = await fixture();
  const site = repo.all('positions').find((p) => p.kind === 'site' && p.code === 'SK01');
  const s = H.subtree(repo, site.id).find((p) => p.kind === 'string');
  const mod = H.childrenOf(repo, s.id)[0];
  const oldLoc = locationLink(repo, mod.id).locationId;
  // Label = the string code itself, but the table it resolves to is the existing "<string>-T" → no move.
  const ex = extract(parseDxf(dxf({ tables: [{ x: 0, y: 0, label: s.code.slice(5) }] })), { tableLayer: 'TABLES', labelSource: 'attrib:ID' });
  const rows = validateLayout(repo, site, ex.tables);
  assert.equal(rows[0].locationId, oldLoc);
  assert.ok(d.dispatch('import.dxf', { siteId: site.id, items: rows }, admin).ok);
  assert.equal(locationLink(repo, mod.id).locationId, oldLoc);
  assert.ok(repo.get('locations', oldLoc).shape);
});

test('migration v8 grants importData, v17 retires the manager roles, idempotently', async () => {
  const { migrate } = await import('../../js/store/migrations.js');
  const { repo } = await fixture();
  const org = repo.all('orgs')[0];
  const roles = structuredClone(org.settings.roles);
  for (const r of Object.values(roles)) r.caps = r.caps.filter((c) => c !== 'importData');
  repo.put('orgs', { ...org, settings: { ...org.settings, roles } });
  repo.put('meta', { id: 'schemaVersion', value: 7 });
  assert.deepEqual(migrate(repo), [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  const after = repo.all('orgs')[0].settings.roles;
  assert.ok(!('maintenance_manager' in after) && !('warehouse_manager' in after), 'v17 retires them');
  assert.ok(!after.technician.caps.includes('importData'));
  assert.deepEqual(migrate(repo), []);
});
