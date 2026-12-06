import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { createRepo } from '../../js/store/repo.js';
import { migrate } from '../../js/store/migrations.js';

test('qr.download: every role may download by default; each download is recorded; owner can revoke per person', async () => {
  const { d, repo } = await fixture();
  const inv = repo.all('positions').find((p) => p.kind === 'inverter');
  const users = ['admin', 'technician', 'viewer'].map((r) => repo.all('users').find((u) => u.role === r && u.active));
  for (const u of users) {
    const r = d.dispatch('qr.download', { type: 'position', id: inv.id, format: 'png' }, u);
    assert.equal(r.ok, true, u.role);
    assert.equal(r.audit.actorId, u.id);
    assert.equal(r.audit.entityId, inv.id);
    assert.equal(r.audit.after.format, 'png');
  }
  assert.equal(repo.where('audit', (a) => a.action === 'qr.download' && a.entityId === inv.id).length, 3);
  assert.equal(d.dispatch('qr.download', { type: 'position', id: inv.id, format: 'pdf' }, users[0]).error, 'invalid_field');
  assert.equal(d.dispatch('qr.download', { type: 'equipment', id: inv.id, format: 'png' }, users[0]).error, 'not_found');
  const viewer = { ...users[2], permOverrides: { downloadQr: false } };
  assert.equal(d.dispatch('qr.download', { type: 'position', id: inv.id, format: 'svg' }, viewer).error, 'forbidden');
  // Label printing is its own permission: owner by default, grantable to a technician.
  assert.equal(d.dispatch('qr.generate', { targets: [{ type: 'position', id: inv.id }], format: 'pdf' }, users[1]).error, 'forbidden');
  const tech = { ...users[1], permOverrides: { printQrLabels: true } };
  assert.equal(d.dispatch('qr.generate', { targets: [{ type: 'position', id: inv.id }], format: 'pdf' }, tech).ok, true);
});

test('migration v31 adds downloadQr to stored roles that can view and printQrLabels where records could be edited', () => {
  const repo = createRepo();
  repo.put('meta', { id: 'schemaVersion', value: 30 });
  repo.put('orgs', { id: 'o', settings: { roles: { admin: { caps: ['view', 'editRecords'] }, technician: { caps: ['view', 'createWO'] }, viewer: { caps: [] } } } });
  repo.put('users', { id: 'u', role: 'technician', permOverrides: { editRecords: true } });
  assert.deepEqual(migrate(repo), [31]);
  const roles = repo.get('orgs', 'o').settings.roles;
  assert.deepEqual(roles.admin.caps, ['view', 'editRecords', 'downloadQr', 'printQrLabels']);
  assert.deepEqual(roles.technician.caps, ['view', 'createWO', 'downloadQr']);
  assert.deepEqual(roles.viewer.caps, []);
  assert.equal(repo.get('users', 'u').permOverrides.printQrLabels, true);
  assert.deepEqual(migrate(repo), []);
});
