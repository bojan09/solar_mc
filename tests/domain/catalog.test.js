import test from 'node:test';
import assert from 'node:assert/strict';
import { fitsPosition, validateSpecs, DEFAULT_TYPES } from '../../js/domain/catalog.js';
import { plantSummary } from '../../js/domain/plants.js';
import { fixture } from './fixture.js';

test('seed: every unit has a unique permanent asset ID matching its type prefix; devices at every plant', async () => {
  const { repo } = await fixture();
  const units = repo.all('equipment');
  assert.equal(new Set(units.map((e) => e.assetCode)).size, units.length);
  for (const e of units) {
    const type = repo.get('equipmentTypes', repo.get('models', e.modelId).typeId);
    assert.ok(e.assetCode.startsWith(`${type.prefix}-`), e.id);
    assert.ok(e.lifecycle === 'registered' ? e.commissionedAt === null : e.commissionedAt, e.id);
  }
  for (const s of repo.where('positions', (p) => p.kind === 'site')) assert.ok(plantSummary(repo, s.id).kinds.device >= 3, s.code);
  const trf = repo.get('equipment', 'eq_dev_sk01_tr1');
  assert.equal(repo.get('models', trf.modelId).specs.ratedKva, 2500);
});

test('replacement creates a new asset ID; the old unit keeps its own', async () => {
  const f = await fixture();
  const { d, admin, repo, inv } = f;
  const old = repo.all('equipment').find((e) => e.id === repo.all('installations').find((i) => i.positionId === inv.id && !i.to).equipmentId);
  const before = repo.all('orgs')[0].counters.asset.INV;
  const r = d.dispatch('equipment.replace', { positionId: inv.id, modelId: old.modelId, serial: 'NEW-INV-1', disposition: 'rma', reason: 'Test' }, admin);
  const unit = repo.get('equipment', r.result.equipmentId);
  assert.equal(unit.assetCode, `INV-${String(before + 1).padStart(6, '0')}`);
  assert.equal(repo.get('equipment', old.id).assetCode, old.assetCode);
  assert.equal(repo.all('orgs')[0].counters.asset.INV, before + 1);
});

test('position matching: a transformer model cannot go into an inverter slot; a combiner cannot go into a transformer slot', async () => {
  const { repo } = await fixture();
  const invPos = repo.all('positions').find((p) => p.kind === 'inverter');
  const trfPos = repo.get('positions', 'pos_dev_sk01_tr1');
  assert.equal(fitsPosition(repo, repo.get('models', 'mdl_trf_10'), invPos), false);
  assert.equal(fitsPosition(repo, repo.get('models', 'mdl_trf_10'), trfPos), true);
  assert.equal(fitsPosition(repo, repo.get('models', 'mdl_hua100'), invPos), true);
  assert.equal(fitsPosition(repo, repo.get('models', 'mdl_mtr_e650'), trfPos), false);
});

test('types and models: schema validation, required fields, field add/remove, duplicates, permissions', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  assert.equal(d.dispatch('type.create', { name: 'Инвертор за батерии', category: 'storage', prefix: 'PCS' }, emp).error, 'forbidden');
  assert.equal(d.dispatch('type.create', { name: 'Инвертор за батерии', category: 'storage', prefix: 'INV' }, admin).error, 'prefix_taken');
  assert.equal(d.dispatch('type.create', { name: 'Инвертор за батерии', category: 'storage', prefix: 'P1' }, admin).error, 'invalid_prefix');
  const typeId = d.dispatch('type.create', { name: 'Инвертор за батерии', nameEn: 'Battery inverter', category: 'storage', prefix: 'pcs' }, admin).result.id;
  assert.equal(repo.get('equipmentTypes', typeId).prefix, 'PCS');
  assert.equal(d.dispatch('type.addField', { typeId, field: { key: '1bad', label: 'X', type: 'number', scope: 'model' } }, admin).error, 'invalid_field_key');
  assert.equal(d.dispatch('type.addField', { typeId, field: { key: 'mode', label: 'Режим', type: 'select', scope: 'model', options: [' '] } }, admin).error, 'options_required');
  assert.equal(d.dispatch('type.addField', { typeId, field: { key: 'ratedKw', label: 'Моќност', type: 'number', unit: 'kW', scope: 'model', required: true } }, admin).ok, true);
  assert.equal(d.dispatch('type.addField', { typeId, field: { key: 'ratedKw', label: 'X', type: 'number', scope: 'model' } }, admin).error, 'field_exists');
  assert.equal(d.dispatch('type.removeField', { typeId, key: 'warrantyYears' }, admin).error, 'field_core');
  const base = { typeId, manufacturer: 'Sungrow', model: 'SC1000UD', values: { warrantyYears: 5 } };
  assert.equal(d.dispatch('model.create', base, admin).error, 'spec_required');
  assert.equal(d.dispatch('model.create', { ...base, values: { warrantyYears: 5, ratedKw: 'много' } }, admin).error, 'invalid_number');
  const mid = d.dispatch('model.create', { ...base, values: { warrantyYears: 5, ratedKw: '1000' } }, admin).result.id;
  const m = repo.get('models', mid);
  assert.equal(m.specs.ratedKw, 1000);
  assert.equal(m.warrantyYears, 5);
  assert.equal(m.type, 'device');
  assert.equal(d.dispatch('model.create', { ...base, values: { warrantyYears: 5, ratedKw: 1 } }, admin).error, 'model_taken');
  assert.equal(d.dispatch('model.update', { modelId: mid, changes: { values: { ratedKw: 1100 } } }, admin).ok, true);
  assert.equal(repo.get('models', mid).specs.ratedKw, 1100);
  assert.equal(d.dispatch('type.removeField', { typeId, key: 'ratedKw' }, admin).ok, true);
  assert.equal(repo.get('models', mid).specs.ratedKw, 1100, 'stored value kept');
});

test('unit corrections: serial uniqueness, unit-level spec validation, audit keeps the previous serial', async () => {
  const f = await fixture();
  const { d, admin, repo } = f;
  const meter = repo.get('equipment', 'eq_dev_sk01_mtr1');
  const other = repo.all('equipment').find((e) => e.id !== meter.id);
  assert.equal(d.dispatch('equipment.update', { equipmentId: meter.id, changes: { serial: other.serial } }, admin).error, 'serial_taken');
  assert.equal(d.dispatch('equipment.update', { equipmentId: meter.id, changes: { specs: { calibrationDue: '2027-13-01' } } }, admin).error, 'invalid_date');
  assert.equal(d.dispatch('equipment.update', { equipmentId: meter.id, changes: { serial: 'LG-FIXED-1', specs: { calibrationDue: '2027-06-30' } } }, admin).ok, true);
  const u = repo.get('equipment', meter.id);
  assert.equal(u.specs.calibrationDue, '2027-06-30');
  assert.equal(u.assetCode, meter.assetCode, 'asset ID unchanged');
  const a = repo.all('audit').at(-1);
  assert.equal(a.before.serial, meter.serial);
  assert.equal(a.after.serial, 'LG-FIXED-1');
});

test('validateSpecs covers required, number, date and select options', () => {
  const t = DEFAULT_TYPES.find((x) => x.id === 'type_transformer');
  assert.equal(validateSpecs(t, 'model', { warrantyYears: 5 }), 'spec_required');
  assert.equal(validateSpecs(t, 'model', { warrantyYears: 5, ratedKva: 1000, cooling: 'air' }), 'invalid_field');
  assert.equal(validateSpecs(t, 'model', { warrantyYears: 5, ratedKva: 1000, cooling: 'ONAN' }), null);
  assert.equal(validateSpecs(t, 'unit', { oilTestDue: 'soon' }), 'invalid_date');
});

test('migration v5 adds types, model links and asset IDs to an older store', async () => {
  const { migrate } = await import('../../js/store/migrations.js');
  const f = await fixture();
  const { repo } = f;
  for (const t of repo.all('equipmentTypes')) repo.remove('equipmentTypes', t.id);
  for (const m of repo.all('models').filter((x) => x.type !== 'device')) { const { typeId, specs, ...rest } = m; repo.put('models', rest); }
  for (const e of repo.all('equipment').slice(0, 50)) { const { assetCode, commissionedAt, ...rest } = e; repo.put('equipment', rest); }
  repo.put('meta', { id: 'schemaVersion', value: 4 });
  assert.deepEqual(migrate(repo), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  assert.equal(repo.count('equipmentTypes'), DEFAULT_TYPES.length);
  assert.ok(repo.all('models').every((m) => m.typeId));
  const codes = repo.all('equipment').map((e) => e.assetCode);
  assert.ok(codes.every(Boolean));
  assert.equal(new Set(codes).size, codes.length, 'no clash with existing IDs');
});
