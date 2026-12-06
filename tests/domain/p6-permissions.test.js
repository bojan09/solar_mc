import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { registerCoreActions } from '../../js/domain/actions/index.js';
import { ALL_CAPS, DEFAULT_ROLES, can } from '../../js/domain/permissions.js';
import { stations } from '../../js/domain/stations.js';
import * as H from '../../js/domain/hierarchy.js';

const names = () => { const m = new Map(); registerCoreActions({ register: (n, h) => m.set(n, h) }); return m; };

test('least-privilege defaults: owner everything, technician the maintenance list only, viewer read-only', () => {
  assert.deepEqual([...DEFAULT_ROLES.admin.caps].sort(), [...ALL_CAPS].sort());
  assert.deepEqual([...DEFAULT_ROLES.technician.caps].sort(), ['view', 'downloadQr', 'reportFault', 'createWO', 'updateWO', 'completeWO', 'woAttachments', 'uploadPhotos', 'uploadInspectionReports'].sort());
  assert.deepEqual(DEFAULT_ROLES.viewer.caps, ['view', 'downloadQr']);
  for (const c of ['importData', 'exportData', 'exportReports', 'viewOpsHistory', 'createBackup', 'restoreBackup', 'directEquipment', 'editRecords', 'managePlans', 'uploadDocs', 'assignWO', 'verifyWO', 'viewCosts', 'viewAudit', 'manageRoles', 'manageEmployees', 'configure', 'delete', 'manageInventory', 'viewPurchasing', 'printQrLabels']) {
    assert.equal(DEFAULT_ROLES.technician.caps.includes(c), false, `technician has no ${c}`);
    assert.equal(DEFAULT_ROLES.viewer.caps.includes(c), false, `viewer has no ${c}`);
  }
});

test('direct calls are refused for roles without the capability, and refusals write nothing', async () => {
  const f = await fixture();
  const { repo, d, emp } = f;
  const viewer = repo.get('users', 'usr_v1');
  const st = stations(repo).find((p) => p.code === 'SK01-TR1');
  const inv = repo.all('positions').find((p) => p.kind === 'inverter' && p.code.startsWith('SK01'));
  const wo = repo.all('workOrders').find((w) => w.status === 'open');
  const unit = H.currentEquipment(repo, st.id);
  const doc = repo.all('documents').find((x) => x.current !== false && x.kind === 'single_line');
  const part = repo.all('parts')[0];
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  const owner = [
    ['station.register', { parentId: repo.all('positions').find((p) => p.code === 'SK01').id, name: 'X', modelId: 'mdl_trf_10', serial: 'PERM-TRF-1', date: '2026-06-01' }],
    ['wo.assign', { woId: wo?.id, assigneeId: emp.id }], ['wo.verify', { woId: wo?.id }], ['wo.cancel', { woId: wo?.id }],
    ['export.record', { format: 'xlsx', generatedName: 'a.xlsx', dataUrl: 'data:application/octet-stream;base64,AA==' }], ['export.record', { format: 'pdf', generatedName: 'a.pdf' }],
    ['backup.record', { fileName: 'a.zip', manifest: { schemaVersion: 1 }, verification: { ok: true, checks: [] } }], ['backup.settings', { keep: 2 }], ['backup.verifyRecord', { verification: { ok: true, checks: [] } }],
    ['backup.restore', { pin: '1234', confirm: 'RESTORE', collections: {}, preRestoreId: 'x' }],
    ['import.units', { items: [{ row: 2, values: { serial: 'PERM-1', model: 'SG110CX' }, excluded: false }] }], ['import.stations', { items: [{ row: 2, values: {}, excluded: false }] }], ['import.fail', { kind: 'units', errors: [] }],
    ['role.setCap', { roleId: 'technician', cap: 'exportData', granted: true }], ['employee.setOverrides', { userId: emp.id, overrides: { exportData: true } }], ['employee.create', { name: 'X' }], ['employee.setRole', { userId: emp.id, role: 'admin' }],
    ['equipment.replace', { positionId: inv.id, modelId: 'mdl_hua100', serial: 'PERM-R', disposition: 'removed', reason: 'x' }], ['equipment.register', { modelId: 'mdl_trf_10', serial: 'PERM-E' }],
    ['plant.create', { code: 'PRM1', name: 'x' }], ['sim.setDate', { date: '2027-01-01' }], ['catalog.createType', { name: 'x' }],
    ['doc.remove', { docId: doc?.id }], ['part.create', { partNumber: 'P-X', name: 'x' }], ['part.adjust', { partId: part.id, delta: 1, reason: 'x' }],
  ];
  const technicianOnly = [['station.associate', { stationId: st.id, inverterIds: [inv.id], reason: 'x' }]];
  const viewerOnly = [
    ...technicianOnly, ['wo.create', { positionId: inv.id, title: 'x', description: 'y', type: 'corrective' }], ['fault.report', { positionId: inv.id, title: 'x', description: 'y', category: 'electrical', severity: 'minor' }],
    ['doc.hotspotAdd', { docId: doc?.id, x: 0.5, y: 0.5, targetType: 'position', targetId: st.id }], ['doc.upload', { ownerType: 'position', ownerId: inv.id, kind: 'photo', name: 'a.png', dataUrl: png }],
    ['pm.skip', { occurrenceId: 'x', reason: 'x' }], ['equipment.update', { equipmentId: unit.id, changes: { commissionedAt: '2026-01-01' } }],
  ];
  const run = (actor, list, label) => {
    for (const [name, payload] of list) {
      const v0 = repo.version;
      const r = d.dispatch(name, payload, actor);
      assert.equal(r.ok, false, `${label} must not run ${name}`);
      assert.ok(['forbidden', 'unknown_action'].includes(r.error) || /^(not_found|invalid|name_required)/.test(r.error), `${label} ${name}: ${r.error}`);
      assert.equal(repo.version, v0, `${label} ${name} wrote data`);
    }
  };
  run(emp, owner.filter(([n]) => !['wo.assign', 'wo.verify', 'wo.cancel'].includes(n) || wo), 'technician');
  run(viewer, [...owner, ...viewerOnly], 'viewer');
  // The same calls work for the owner where the payload is valid (capability check passes before validation).
  for (const [name, payload] of owner.slice(0, 1)) assert.equal(d.dispatch(name, payload, f.admin).ok, true, name);
});

test('every action, called with an empty payload by a technician or a viewer, fails cleanly without writing', async () => {
  const f = await fixture();
  const { repo, d, emp } = f;
  const viewer = repo.get('users', 'usr_v1');
  const skip = new Set(['auth.login', 'auth.logout', 'sim.setDate']);
  const own = new Set(['notif.readAll', 'notif.prefs', 'onboarding.start', 'onboarding.dismiss', 'onboarding.restart']); // a person's own notifications: allowed, but only touch their own rows
  let n = 0;
  for (const name of names().keys()) {
    if (skip.has(name)) continue;
    for (const actor of [emp, viewer]) {
      const v0 = repo.version;
      let r;
      try { r = d.dispatch(name, {}, actor); } catch (e) { assert.fail(`${name} threw for ${actor.role}: ${e.message}`); }
      if (!own.has(name)) {
        assert.equal(r.ok, false, `${name} as ${actor.role} succeeded with an empty payload`);
        assert.equal(repo.version, v0, `${name} as ${actor.role} wrote data`);
      }
      n++;
    }
  }
  assert.ok(n > 200, `${n} calls`);
});

test('the owner controls access: a role grant takes effect at once and can be taken back; a person override beats the role', async () => {
  const f = await fixture();
  const { repo, d, admin, emp } = f;
  const call = (actor) => d.dispatch('export.record', { format: 'xlsx', generatedName: 'a.xlsx', dataUrl: 'data:application/octet-stream;base64,AA==' }, actor);
  assert.equal(call(emp).error, 'forbidden');
  assert.equal(d.dispatch('role.setCap', { roleId: 'technician', cap: 'exportData', granted: true }, admin).ok, true);
  assert.equal(call(repo.get('users', emp.id)).ok, true, 'granted to the whole technician role');
  assert.equal(d.dispatch('employee.setOverrides', { userId: emp.id, overrides: { exportData: false } }, admin).ok, true);
  assert.equal(call(repo.get('users', emp.id)).error, 'forbidden', 'a personal deny beats the role grant');
  assert.equal(call(repo.get('users', 'usr_e2')).ok, true, 'other technicians keep the role grant');
  assert.equal(d.dispatch('role.setCap', { roleId: 'technician', cap: 'exportData', granted: false }, admin).ok, true);
  assert.equal(call(repo.get('users', 'usr_e2')).error, 'forbidden');
  assert.equal(can({ ...emp, permOverrides: { restoreBackup: true } }, 'restoreBackup', repo.all('orgs')[0].settings), false);
  assert.ok(repo.all('audit').filter((a) => a.action === 'role.setCap').length >= 2, 'permission changes are audited');
});
