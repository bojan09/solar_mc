import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { resolveQr, tokenFor, qrTargetUrl } from '../../js/domain/qr.js';
import * as H from '../../js/domain/hierarchy.js';

test('replacing equipment never makes an old label point at the new unit; the position label follows the position', async () => {
  const f = await fixture();
  const oldUnit = H.currentEquipment(f.repo, f.inv.id);
  const oldToken = tokenFor('equipment', oldUnit), posToken = tokenFor('position', f.inv);
  assert.equal(resolveQr(f.repo, oldToken).record.id, oldUnit.id);
  const r = f.d.dispatch('equipment.replace', { positionId: f.inv.id, modelId: oldUnit.modelId, serial: 'QR-NEW-1', disposition: 'rma', reason: 'IGBT failure' }, f.admin);
  assert.ok(r.ok, r.error);
  const newUnit = H.currentEquipment(f.repo, f.inv.id);
  assert.notEqual(newUnit.id, oldUnit.id);
  assert.notEqual(newUnit.assetCode, oldUnit.assetCode, 'the new unit has its own asset identity');
  assert.equal(resolveQr(f.repo, oldToken).record.id, oldUnit.id, 'the old label still opens the OLD unit');
  assert.equal(f.repo.get('equipment', oldUnit.id).replacedById, newUnit.id, 'and the old unit links to its replacement');
  assert.equal(resolveQr(f.repo, newUnit.assetCode).record.id, newUnit.id);
  assert.equal(resolveQr(f.repo, posToken).record.id, f.inv.id, 'the position label keeps pointing at the position, whose current unit is the new one');
  assert.equal(H.currentEquipment(f.repo, resolveQr(f.repo, posToken).record.id).id, newUnit.id);
});

test('a QR address carries only an identifier, never equipment data, and resolves only to registered records', async () => {
  const f = await fixture();
  const unit = H.currentEquipment(f.repo, f.inv.id);
  const url = qrTargetUrl({}, 'https://app.example/x/', 'equipment', unit);
  assert.equal(url, `https://app.example/x/#/q/${unit.assetCode}`);
  for (const secret of [unit.serial, unit.purchaseCost, String(unit.warrantyEnd)].filter(Boolean)) assert.ok(!url.includes(String(secret)), 'no serial, cost or warranty in the address');
  for (const junk of ['', '   ', 'NOPE', '../../etc', '<script>', 'eq_does_not_exist']) assert.equal(resolveQr(f.repo, junk), null, JSON.stringify(junk));
});
