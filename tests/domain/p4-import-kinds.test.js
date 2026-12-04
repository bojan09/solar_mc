import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import * as I from '../../js/domain/imports.js';
import * as H from '../../js/domain/hierarchy.js';
import { stations, associated } from '../../js/domain/stations.js';
import { chain, verifyChain } from '../../js/domain/operations.js';
import { checkIntegrity, critical } from '../../js/domain/integrity.js';
import { dicts } from '../../js/i18n/dict.js';

const rows = (kind, data) => I.applyMapping(kind, [I.FIELDS[kind].map((f) => f.key), ...data], Object.fromEntries(I.FIELDS[kind].map((f, i) => [f.key, i])));
const items = (kind, data) => rows(kind, data).map((x) => ({ row: x.row, values: x.values, excluded: false }));
const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const clean = (f, where) => assert.deepEqual(critical(checkIntegrity(f.repo)).slice(0, 3), [], `integrity after ${where}`);
const ops = (repo) => chain(repo);

test('templates, mapping and translations exist for the three new kinds', () => {
  for (const kind of ['stations', 'updates', 'links']) {
    assert.ok(I.IMPORT_KINDS.includes(kind));
    const t = I.templateRows(kind, 'en');
    assert.equal(t[0].length, I.FIELDS[kind].length, `${kind} header`);
    assert.ok(t.slice(1).every((r) => r.length === t[0].length));
    assert.deepEqual(I.guessMapping(kind, t[0].map((h) => h)), Object.fromEntries(I.FIELDS[kind].map((f, i) => [f.key, i])), `${kind}: the template maps itself`);
    for (const lang of ['en', 'mk']) {
      assert.ok(get(dicts[lang], `imp.kinds.${kind}`) && get(dicts[lang], `imp.kindHelp.${kind}`));
      for (const f of I.FIELDS[kind]) assert.ok(get(dicts[lang], `imp.fields.${kind}.${f.key}`), `${lang} ${kind}.${f.key}`);
    }
  }
});

test('stations import: validation names every problem; a valid file creates stations, units and codes in one step', async () => {
  const f = await fixture();
  const { d, repo, admin, emp } = f;
  const dup = H.currentEquipment(repo, stations(repo)[0].id).serial;
  const bad = items('stations', [
    ['SK01', '', 'Ok', '', 'Маслен трансформатор 2500 kVA 10/0,4 kV', 'IMP-TRF-001', '2026-06-01', ''],
    ['XX99', '', 'No plant', '', 'Маслен трансформатор 2500 kVA 10/0,4 kV', 'IMP-TRF-002', '2026-06-01', ''],
    ['SK01', 'BT01-A', 'Wrong block', '', 'Маслен трансформатор 2500 kVA 10/0,4 kV', 'IMP-TRF-003', '2026-06-01', ''],
    ['SK01', '', 'Bad model', '', 'SUN2000-100KTL-M2', 'IMP-TRF-004', '2026-06-01', ''],
    ['SK01', '', 'Dup serial', '', 'Маслен трансформатор 2500 kVA 10/0,4 kV', dup, '2026-06-01', ''],
    ['SK01', '', 'Future', '', 'Маслен трансформатор 2500 kVA 10/0,4 kV', 'IMP-TRF-005', '2099-01-01', ''],
    ['SK01', '', 'Code taken', 'sk01-tr1', 'Маслен трансформатор 2500 kVA 10/0,4 kV', 'IMP-TRF-006', '2026-06-01', ''],
    ['SK01', '', 'In file A', '', 'Маслен трансформатор 2500 kVA 10/0,4 kV', 'IMP-TRF-007', '2026-06-01', ''],
    ['SK01', '', 'In file B', '', 'Маслен трансформатор 2500 kVA 10/0,4 kV', 'imp-trf-007', '2026-06-01', ''],
    ['', '', '', '', '', '', '', ''],
  ]);
  I.validateStations(repo, bad, '2026-12-03');
  const codes = bad.map((it) => it.issues.filter((x) => x.level === 'error').map((x) => `${x.field}:${x.code}`).join(','));
  assert.deepEqual(codes, ['', 'site:site_unknown', 'block:relation_mismatch', 'model:not_station_model', 'serial:serial_taken', 'installDate:date_in_future', 'code:code_taken', 'serial:dup_file', 'serial:dup_file', 'site:required,name:required,model:required,serial:required,installDate:required']);
  const before = ['positions', 'equipment', 'installations', 'imports', 'operations'].map((c) => repo.count(c));
  const r = d.dispatch('import.stations', { items: bad, fileName: 'stations.xlsx' }, admin);
  assert.equal(r.error, 'import_invalid');
  assert.deepEqual(['positions', 'equipment', 'installations', 'imports', 'operations'].map((c) => repo.count(c)), before, 'a rejected file changes nothing');
  assert.equal(d.dispatch('import.stations', { items: items('stations', []), fileName: 'x.csv' }, admin).error, 'import_empty');
  const good = items('stations', [
    ['SK01', '', 'Станица Север', '', 'Маслен трансформатор 2500 kVA 10/0,4 kV', 'IMP-TRF-101', '2026-06-01', 'Нова'],
    ['SK01', '', 'Станица Југ', '', 'ABB Маслен трансформатор 2500 kVA 10/0,4 kV', 'IMP-TRF-102', '01.07.2026', ''],
    ['BT01', '', 'Битола 2', 'BT01-TR9', 'Маслен трансформатор 2500 kVA 10/0,4 kV', 'IMP-TRF-103', '2026-06-01', ''],
  ]);
  assert.equal(d.dispatch('import.stations', { items: good, fileName: 'stations.xlsx' }, emp).error, 'forbidden', 'technicians cannot import');
  const ok = d.dispatch('import.stations', { items: good, fileName: 'stations.xlsx' }, admin);
  assert.equal(ok.ok, true, ok.error + JSON.stringify(ok.details || ''));
  assert.equal(ok.result.stations, 3);
  const codesNow = stations(repo).map((p) => p.code);
  for (const c of ['SK01-TR2', 'SK01-TR3', 'BT01-TR9']) assert.ok(codesNow.includes(c), c);
  const n = repo.all('positions').find((p) => p.code === 'SK01-TR3');
  assert.equal(H.currentInstallation(repo, n.id).from.slice(0, 10), '2026-07-01');
  assert.match(H.currentEquipment(repo, n.id).assetCode, /^TRF-/);
  assert.equal(H.currentEquipment(repo, n.id).importId, repo.all('imports').at(-1).id);
  const op = ops(repo).at(-1);
  assert.deepEqual([op.type, op.status, op.format, op.fileName, op.counts.processed, op.counts.created, op.ref], ['import', 'success', 'xlsx', 'stations.xlsx', 3, 3, repo.all('imports').at(-1).number]);
  assert.equal(verifyChain(repo).ok, true);
  clean(f, 'stations import');
});

test('updates import: technical field, dates and cost; skips unchanged; one audit entry per changed unit', async () => {
  const f = await fixture();
  const { d, repo, admin } = f;
  const trf = H.currentEquipment(repo, stations(repo)[0].id);
  const mod = repo.all('equipment').find((e) => repo.get('models', e.modelId)?.typeId === 'type_module' && e.lifecycle === 'installed');
  const bad = items('updates', [
    ['NOPE-1', '', '', '2026-01-01', '', ''], [trf.assetCode, 'noSuchField', '1', '', '', ''], [trf.assetCode, 'oilTestDue', 'next spring', '', '', ''], [trf.assetCode, 'oilTestDue', '', '', '', ''],
    [mod.assetCode, '', '', '', '', ''], [mod.assetCode, '', '', '2099-01-01', '', ''], [mod.assetCode, '', '', '', 'x', '-5'],
    [trf.assetCode, 'oilTestDue', '2027-06-01', '', '', ''], [trf.assetCode, 'oilTestDue', '2027-07-01', '', '', ''],
  ]);
  I.validateUpdates(repo, bad, '2026-12-03');
  const codes = bad.map((it) => it.issues.filter((x) => x.level === 'error').map((x) => `${x.field}:${x.code}`).join(','));
  assert.deepEqual(codes, ['asset:unit_unknown', 'field:field_unknown', 'value:invalid_date', 'value:field_value_pair', 'asset:nothing_to_update', 'commissionedAt:date_in_future', 'warrantyEnd:invalid_date,cost:invalid_amount', 'field:dup_file', 'field:dup_file']);
  assert.equal(d.dispatch('import.updates', { items: bad, fileName: 'u.csv' }, admin).error, 'import_invalid');
  const auditBefore = repo.count('audit');
  const good = items('updates', [
    [trf.assetCode, 'oilTestDue', '2027-06-01', '', '', ''],
    [trf.serial, '', '', '2025-01-15', '2031-01-15', '2950000'],
    [mod.assetCode, 'flashPmax', '551,5', '', '', ''],
    [mod.assetCode, '', '', '', '', String(mod.purchaseCost)],
  ]);
  const ok = d.dispatch('import.updates', { items: good, fileName: 'u.csv' }, admin);
  assert.equal(ok.ok, true, ok.error + JSON.stringify(ok.details || ''));
  assert.deepEqual([ok.result.updated, ok.result.unchanged], [2, 0]);
  const t2 = repo.get('equipment', trf.id), m2 = repo.get('equipment', mod.id);
  assert.equal(t2.specs.oilTestDue, '2027-06-01');
  assert.deepEqual([t2.commissionedAt, t2.warrantyEnd, t2.purchaseCost], ['2025-01-15', '2031-01-15', 2950000]);
  assert.equal(m2.flashPmax, 551.5, 'decimal comma and core field handled');
  const entries = repo.all('audit').slice(auditBefore).filter((a) => a.action === 'equipment.update');
  assert.equal(entries.length, 2);
  assert.ok(entries.every((a) => a.before && a.after && a.summary.key === 'audit.import.update'));
  const op = ops(repo).at(-1);
  assert.deepEqual([op.counts.processed, op.counts.updated, op.counts.created], [4, 2, 0]);
  // Running the same file again changes nothing.
  const again = d.dispatch('import.updates', { items: good, fileName: 'u.csv' }, admin);
  assert.equal(again.ok, true);
  assert.deepEqual([again.result.updated, again.result.unchanged], [0, 2]);
  assert.equal(ops(repo).at(-1).counts.skipped, 2);
  assert.ok(I.validateUpdates(repo, good, '2026-12-03').every((it) => it.issues.some((x) => x.code === 'no_change')), 'preview warns about unchanged rows');
  clean(f, 'updates import');
});

test('links import: validates relationships, skips existing links, creates AC connections', async () => {
  const f = await fixture();
  const { d, repo, admin } = f;
  const st = stations(repo).find((p) => p.code === 'SK01-TR1');
  const tr2 = d.dispatch('station.register', { parentId: repo.all('positions').find((p) => p.code === 'SK01').id, name: 'TR2', modelId: 'mdl_trf_10', serial: 'LNK-TRF-1', date: '2026-06-01' }, admin).result.id;
  const invs = repo.all('positions').filter((p) => p.kind === 'inverter' && p.code.startsWith('SK01')).slice(0, 3);
  const other = repo.all('positions').find((p) => p.kind === 'inverter' && p.code.startsWith('BT01'));
  const tr2Code = repo.get('positions', tr2).code;
  const bad = items('links', [[invs[0].code, tr2Code], ['NOPE', 'SK01-TR1'], [invs[1].code, 'SK01-MTR1'], [other.code, tr2Code], [invs[2].code, tr2Code], [invs[2].code, 'SK01-TR1']]);
  I.validateLinks(repo, bad);
  const codes = bad.map((it) => it.issues.filter((x) => x.level === 'error').map((x) => `${x.field}:${x.code}`).join(','));
  assert.deepEqual(codes, ['inverter:inverter_linked', 'inverter:inverter_unknown', 'station:station_unknown', 'station:cross_site,inverter:inverter_linked', 'inverter:inverter_linked,inverter:dup_file', 'inverter:dup_file']);
  assert.equal(d.dispatch('import.links', { items: bad, fileName: 'l.csv' }, admin).error, 'import_invalid');
  // Free two inverters, then import: one new link, one already-existing link is skipped.
  for (const p of invs.slice(0, 2)) assert.equal(d.dispatch('connection.end', { connectionId: associated(repo, st.id).inverters.find((r) => r.pos.id === p.id).connection.id, reason: 'move' }, admin).ok, true);
  const conBefore = repo.count('connections');
  const ok = d.dispatch('import.links', { items: items('links', [[invs[0].code, tr2Code], [invs[1].code, tr2Code], [invs[2].code, 'SK01-TR1']]), fileName: 'l.csv' }, admin);
  assert.equal(ok.ok, true, ok.error + JSON.stringify(ok.details || ''));
  assert.deepEqual([ok.result.links, ok.result.already], [2, 1]);
  assert.equal(repo.count('connections'), conBefore + 2);
  assert.deepEqual(associated(repo, tr2).inverters.map((r) => r.pos.id).sort(), [invs[0].id, invs[1].id].sort());
  const op = ops(repo).at(-1);
  assert.deepEqual([op.counts.created, op.counts.skipped, op.counts.processed], [2, 1, 3]);
  clean(f, 'links import');
});

test('existing import kinds are logged too; a rejected import is recorded as failed with its row errors', async () => {
  const f = await fixture();
  const { d, repo, admin } = f;
  const u = d.dispatch('import.units', { items: items('units', [['IMP-U-0001', 'SUN2000-100KTL-M2', '', '', '', '', '']]), fileName: 'u.xlsx' }, admin);
  assert.equal(u.ok, true, u.error);
  assert.deepEqual([ops(repo).at(-1).type, ops(repo).at(-1).format, ops(repo).at(-1).counts.created], ['import', 'xlsx', 1]);
  const r = d.dispatch('import.fail', { kind: 'units', fileName: 'bad.csv', total: 5, errors: [{ row: 2, ref: 'X', reason: 'serial: required' }, { row: 4, ref: 'Y', reason: 'model: unknown model' }] }, admin);
  assert.equal(r.ok, true);
  const op = ops(repo).at(-1);
  assert.deepEqual([op.status, op.format, op.counts.failed, op.counts.processed, op.errors.length, op.errors[1].row], ['failed', 'csv', 2, 5, 2, 4]);
  assert.equal(d.dispatch('import.fail', { kind: 'nope', errors: [] }, admin).error, 'invalid_field');
  assert.equal(d.dispatch('import.fail', { kind: 'units', errors: [] }, repo.get('users', 'usr_e1')).error, 'forbidden');
  assert.equal(verifyChain(repo).ok, true);
});
