import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, readyToComplete } from './fixture.js';
import * as H from '../../js/domain/hierarchy.js';
import { stations } from '../../js/domain/stations.js';
import { createRepo } from '../../js/store/repo.js';
import { migrate } from '../../js/store/migrations.js';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

test('technician cannot change equipment, topology, plans or the library, directly or by override-free calls', async () => {
  const f = await fixture();
  const { repo, d, emp } = f;
  const inv = f.inv;
  const st = stations(repo).find((p) => p.code === 'SK01-TR1');
  const unit = H.currentEquipment(repo, inv.id);
  const doc = repo.all('documents').find((x) => x.current !== false);
  const tpl = repo.all('pmTemplates')[0];
  const calls = [
    ['position.update', { positionId: inv.id, changes: { notes: 'x' } }], ['position.create', { parentId: inv.parentId, kind: 'inverter', name: 'x' }], ['position.bulkDc', { inverterId: inv.id, mppts: 1, stringsPerMppt: 1, modulesPerString: 1 }],
    ['connection.create', { kind: 'comm', fromId: inv.id, toId: st.id, reason: 'x' }], ['connection.end', { connectionId: repo.all('connections')[0].id, reason: 'x' }], ['location.create', { siteId: inv.parentId, kind: 'zone', code: 'Z', name: 'x' }],
    ['equipment.setStatus', { equipmentId: unit.id, status: 'in_maintenance', reason: 'x' }], ['equipment.update', { equipmentId: unit.id, changes: { commissionedAt: '2026-01-01' } }], ['plant.update', { plantId: inv.parentId, changes: { name: 'x' } }],
    ['station.associate', { stationId: st.id, inverterIds: [inv.id], reason: 'x' }], ['qr.generate', { targets: [{ type: 'position', id: inv.id }], format: 'png' }],
    ['pmTemplate.create', { name: 'x', targetKind: 'inverter', interval: { n: 1, unit: 'month' }, tasks: ['a'] }], ['pm.apply', { templateId: tpl?.id, positionIds: [inv.id], anchorDate: '2027-01-01' }], ['insTemplate.create', { name: 'x', targetKind: 'inverter' }],
    ['doc.update', { docId: doc.id, changes: { title: 'x' } }], ['doc.link', { docId: doc.id, ownerType: 'position', ownerId: inv.id }], ['doc.hotspotAdd', { docId: doc.id, x: 0.5, y: 0.5, targetType: 'position', targetId: inv.id }],
    ['doc.upload', { ownerType: 'position', ownerId: inv.id, kind: 'manual', name: 'a.pdf', dataUrl: 'data:application/pdf;base64,JVBERi0=' }], ['doc.remove', { docId: doc.id }],
  ];
  for (const [name, payload] of calls) {
    const v0 = repo.version;
    const r = d.dispatch(name, payload, emp);
    assert.equal(r.ok, false, `${name} must be refused`);
    assert.equal(r.error, 'forbidden', `${name}: ${r.error}`);
    assert.equal(repo.version, v0, `${name} wrote data`);
  }
});

test('technician still does the whole maintenance workflow and every step is audited and kept', async () => {
  const f = await fixture();
  const { repo, d, emp, admin } = f;
  const wo = d.dispatch('wo.create', { positionId: f.inv.id, title: 'Fan noise', description: 'Loud fan', type: 'corrective' }, emp);
  assert.equal(wo.ok, true, wo.error);
  const id = wo.result.id;
  assert.equal(d.dispatch('wo.assign', { woId: id, assigneeId: emp.id }, admin).ok, true);
  readyToComplete(f, id);
  assert.equal(d.dispatch('wo.comment', { woId: id, text: 'Checked the fan, bearing worn' }, emp).ok, true);
  assert.equal(d.dispatch('wo.addLabour', { woId: id, userId: emp.id, hours: 1.5 }, emp).ok, true);
  const att = d.dispatch('wo.attach', { woId: id, name: 'fan.png', dataUrl: PNG }, emp);
  assert.equal(att.ok, true, att.error);
  assert.equal(d.dispatch('doc.upload', { ownerType: 'workOrder', ownerId: id, kind: 'photo', name: 'after.png', dataUrl: PNG }, emp).ok, true, 'maintenance photos');
  const fault = d.dispatch('fault.report', { positionId: f.inv.id, title: 'Fan fault', description: 'x', category: 'mechanical', severity: 'minor' }, emp);
  assert.equal(fault.ok, true, fault.error);
  const actions = repo.all('audit').filter((a) => a.entityId === id || a.entityId === fault.result.id).map((a) => a.action);
  for (const a of ['wo.create', 'wo.comment', 'wo.addLabour', 'fault.report']) assert.ok(actions.includes(a), `${a} is in the audit log`);
  const w = repo.get('workOrders', id);
  assert.ok(w.comments.some((c) => c.text.includes('bearing')), 'the comment is kept on the work order');
  // Nothing in the actions lets a technician rewrite or delete history.
  assert.equal(d.dispatch('wo.update', { woId: id, changes: { comments: [] } }, emp).ok, false);
  assert.ok(repo.get('workOrders', id).comments.length >= 1);
  assert.equal(d.dispatch('doc.remove', { docId: att.result?.id || 'x' }, emp).error, 'forbidden');
});

test('migration v22 removes the three capabilities from a stored technician role and keeps overrides', () => {
  const repo = createRepo();
  repo.put('meta', { id: 'schemaVersion', value: 21 });
  repo.put('orgs', { id: 'o', settings: { roles: { admin: { caps: ['view'] }, technician: { caps: ['view', 'editRecords', 'managePlans', 'uploadDocs', 'createWO', 'uploadPhotos'] } } } });
  repo.put('users', { id: 'u', role: 'technician', permOverrides: { uploadDocs: true } });
  assert.deepEqual(migrate(repo), [22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  assert.deepEqual(repo.get('orgs', 'o').settings.roles.technician.caps, ['view', 'createWO', 'uploadPhotos', 'downloadQr']);
  assert.deepEqual(repo.get('users', 'u').permOverrides, { uploadDocs: true });
  assert.deepEqual(migrate(repo), []);
});
