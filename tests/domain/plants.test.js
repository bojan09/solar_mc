import test from 'node:test';
import assert from 'node:assert/strict';
import { plantSummary, acKw } from '../../js/domain/plants.js';
import * as H from '../../js/domain/hierarchy.js';
import { fixture } from './fixture.js';

const site = (repo, code) => repo.all('positions').find((p) => p.kind === 'site' && p.code === code);

test('summary is derived from registered equipment (SK01: 20 inverters × 100 kW, 4,400 × 550 Wp modules)', async () => {
  const { repo } = await fixture();
  const sk = site(repo, 'SK01');
  const s = plantSummary(repo, sk.id);
  assert.equal(s.kinds.inverter, 20);
  assert.equal(s.kinds.module, 4400);
  assert.equal(s.acKw, 2000);
  const modules = H.subtree(repo, sk.id).filter((p) => p.kind === 'module').reduce((a, p) => a + (H.currentEquipment(repo, p.id) ? 0.55 : 0), 0);
  assert.ok(Math.abs(s.dcKwp - modules) < 1e-6, `${s.dcKwp} vs ${modules}`);
  assert.equal(s.emptySlots, 1, 'the module removed after hail');
  assert.equal(s.units, 20 + 4400 - 1);
  assert.ok(s.personnel.some((u) => u.id === 'usr_e1'));
  const bt = plantSummary(repo, site(repo, 'BT01').id);
  assert.equal(bt.kinds.module || 0, 0, 'BT01 tracked to inverter level only');
  assert.equal(bt.acKw, 36 * 110);
});

test('plant.create validates code, coordinates, date; employees cannot create; update keeps code unless configure', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const base = { code: 'sk02', name: 'Скопје – Визбегово', city: 'Скопје', lat: 42.05, lng: 21.47, commissionedAt: '2027-03-01', status: 'commissioning' };
  assert.equal(d.dispatch('plant.create', base, emp).error, 'forbidden');
  assert.equal(d.dispatch('plant.create', { ...base, code: 'S' }, admin).error, 'invalid_code_format');
  assert.equal(d.dispatch('plant.create', { ...base, code: 'SK01' }, admin).error, 'code_taken');
  assert.equal(d.dispatch('plant.create', { ...base, lat: 120 }, admin).error, 'invalid_coordinates');
  assert.equal(d.dispatch('plant.create', { ...base, commissionedAt: '2027-02-30' }, admin).error, 'invalid_date');
  assert.equal(d.dispatch('plant.create', { ...base, status: 'busy' }, admin).error, 'invalid_status');
  const id = d.dispatch('plant.create', base, admin).result.id;
  const p = repo.get('positions', id);
  assert.equal(p.code, 'SK02');
  assert.equal(p.kind, 'site');
  assert.deepEqual(plantSummary(repo, id).kinds, { site: 1 });
  assert.equal(acKw(repo, id), 0);
  assert.equal(d.dispatch('plant.update', { plantId: id, changes: { code: 'SK03' } }, emp).error, 'forbidden');
  assert.equal(d.dispatch('plant.update', { plantId: id, changes: { status: 'operational', exportLimitKw: 900 } }, emp).error, 'forbidden', 'technicians do not edit plants');
  assert.equal(d.dispatch('plant.update', { plantId: id, changes: { status: 'operational', exportLimitKw: 900 } }, f.repo.get('users', 'usr_admin')).ok, true);
  assert.equal(repo.get('positions', id).exportLimitKw, 900);
  assert.equal(d.dispatch('plant.update', { plantId: id, changes: { kind: 'block' } }, admin).error, 'invalid_field');
});

test('capacity follows equipment: replacing an inverter with another model changes AC without edits', async () => {
  const f = await fixture();
  const { d, admin, repo } = f;
  const sk = site(repo, 'SK01');
  const before = acKw(repo, sk.id);
  const pos = repo.all('positions').find((p) => p.code === 'SK01-A-INV01');
  const r = d.dispatch('equipment.replace', { positionId: pos.id, modelId: 'mdl_sma110', serial: 'TEST-AC-001', disposition: 'removed', reason: 'Model change test' }, admin);
  assert.equal(r.ok, true, r.error);
  assert.equal(acKw(repo, sk.id), before + 10);
});
