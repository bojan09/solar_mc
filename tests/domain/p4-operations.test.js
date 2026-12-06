import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { createRepo } from '../../js/store/repo.js';
import { migrate } from '../../js/store/migrations.js';
import { can, ALL_CAPS } from '../../js/domain/permissions.js';
import { DEFAULT_SETTINGS as S } from '../../js/domain/settings.js';
import { verifyChain, chain, fileState, FILE_RETENTION, GENESIS, hashOf } from '../../js/domain/operations.js';

const FILE = (n = 20) => `data:application/octet-stream;base64,${Buffer.alloc(n, 1).toString('base64')}`;
const rec = (f, p = {}, user = f.admin) => f.d.dispatch('export.record', { format: 'xlsx', generatedName: 'equipment.xlsx', dataUrl: FILE(), scope: { sites: ['SK01'], datasets: ['equipment'], filters: { status: 'operational' } }, counts: { processed: 12 }, ...p }, user);

test('permissions: exports and history belong to the owner by default; the owner can grant them', async () => {
  const f = await fixture();
  const u = (role, extra = {}) => ({ id: `u_${role}`, role, active: true, permOverrides: {}, ...extra });
  for (const c of ['exportData', 'exportReports', 'viewOpsHistory']) {
    assert.ok(ALL_CAPS.includes(c));
    assert.equal(can(u('admin'), c, S), true, c);
    assert.equal(can(u('technician'), c, S), false, c);
    assert.equal(can(u('viewer'), c, S), false, c);
    assert.equal(can(u('technician', { permOverrides: { [c]: true } }), c, S), true, `override ${c}`);
  }
  assert.equal(rec(f, {}, f.emp).error, 'forbidden');
  assert.equal(rec(f, {}, f.repo.get('users', 'usr_v1')).error, 'forbidden');
  assert.equal(f.repo.count('operations'), 0, 'refused attempts leave no record');
  assert.equal(f.d.dispatch('employee.setOverrides', { userId: f.emp.id, overrides: { exportData: true } }, f.admin).ok, true);
  assert.equal(rec(f, {}, f.repo.get('users', f.emp.id)).ok, true, 'granted technician can export Excel');
  assert.equal(rec(f, { format: 'pdf', generatedName: 'r.pdf' }, f.repo.get('users', f.emp.id)).error, 'forbidden', 'PDF is a separate permission');
});

test('an export is recorded with scope, counts, user, role and a retained file', async () => {
  const f = await fixture();
  const r = rec(f);
  assert.equal(r.ok, true, r.error);
  const op = f.repo.get('operations', r.result.id);
  assert.deepEqual([op.type, op.status, op.format, op.number, op.seq], ['export', 'success', 'xlsx', 'OP-000001', 1]);
  assert.deepEqual([op.userId, op.role, op.generatedName], ['usr_admin', 'admin', 'equipment.xlsx']);
  assert.deepEqual(op.scope.sites, ['SK01']);
  assert.deepEqual(op.scope.filters, { status: 'operational' });
  assert.equal(op.counts.processed, 12);
  assert.equal(fileState(f.repo, op), 'available');
  assert.ok(Math.abs(f.repo.get('opFiles', op.fileId).size - 20) <= 2, 'size recorded');
  assert.ok(f.repo.all('audit').some((a) => a.action === 'export.record' && a.summary.key === 'audit.op.export'), 'also in the application audit log');
  assert.equal(rec(f, { format: 'exe' }).error, 'invalid_field');
  assert.equal(rec(f, { generatedName: ' ' }).error, 'name_required');
  assert.equal(rec(f, { dataUrl: 'nope' }).error, 'invalid_doc');
  assert.equal(rec(f, { dataUrl: undefined }).ok, true, 'an operation without a file is still recorded');
  const last = chain(f.repo).at(-1);
  assert.equal(fileState(f.repo, last), 'none');
});

test('hash chain: contiguous, linked, and any edit or deletion is detected', async () => {
  const f = await fixture();
  assert.deepEqual(verifyChain(f.repo), { ok: true, brokenAt: null, count: 0 });
  for (let i = 0; i < 3; i++) rec(f, { generatedName: `e${i}.xlsx` });
  const ops = chain(f.repo);
  assert.equal(ops[0].prevHash, GENESIS);
  assert.equal(ops[1].prevHash, ops[0].hash);
  assert.equal(hashOf(ops[2]), ops[2].hash);
  assert.equal(verifyChain(f.repo).ok, true);
  f.repo.put('operations', { ...ops[1], counts: { ...ops[1].counts, processed: 1 } });
  assert.deepEqual(verifyChain(f.repo), { ok: false, brokenAt: 'OP-000002', count: 3 });
  f.repo.put('operations', ops[1]);
  assert.equal(verifyChain(f.repo).ok, true);
  f.repo.remove('operations', ops[1].id);
  assert.equal(verifyChain(f.repo).ok, false, 'a deleted record breaks the chain');
});

test('no action edits or deletes operations or their files', async () => {
  const f = await fixture();
  const { registerCoreActions } = await import('../../js/domain/actions/index.js');
  const names = [];
  registerCoreActions({ register: (n) => names.push(n) });
  assert.ok(!names.some((n) => /^(op|operation)\.(update|delete|remove|edit)/.test(n)), names.filter((n) => n.startsWith('op')).join());
  assert.equal(f.d.dispatch('op.delete', { id: 'x' }, f.admin).error, 'unknown_action');
});

test('retention: the newest files are kept within the count and size limits; older ones show as expired', async () => {
  const f = await fixture();
  const ids = [];
  for (let i = 0; i < FILE_RETENTION.count + 3; i++) ids.push(rec(f, { generatedName: `e${i}.xlsx` }).result.id);
  assert.equal(f.repo.count('opFiles'), FILE_RETENTION.count);
  assert.equal(fileState(f.repo, f.repo.get('operations', ids[0])), 'expired');
  assert.equal(fileState(f.repo, f.repo.get('operations', ids.at(-1))), 'available');
  assert.equal(f.repo.count('operations'), FILE_RETENTION.count + 3, 'history is never purged, only files');
  assert.equal(verifyChain(f.repo).ok, true);
});

test('migration v20 gives the owner the new capabilities in stored settings', () => {
  const repo = createRepo();
  repo.put('meta', { id: 'schemaVersion', value: 19 });
  repo.put('orgs', { id: 'o', settings: { roles: { admin: { caps: ['view'] }, technician: { caps: ['view'] } } } });
  assert.deepEqual(migrate(repo), [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  const r = repo.get('orgs', 'o').settings.roles;
  assert.ok(r.admin.caps.includes('exportData') && r.admin.caps.includes('viewOpsHistory'));
  assert.ok(!r.technician.caps.includes('exportData'));
  assert.deepEqual(migrate(repo), []);
});
