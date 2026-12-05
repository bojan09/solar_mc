import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { can, ALL_CAPS } from '../../js/domain/permissions.js';
import { DEFAULT_SETTINGS as S } from '../../js/domain/settings.js';
import { buildBackup, verifyBackup, RESTORED, restoreDiff } from '../../js/domain/backup.js';
import { backups, verificationOf, fileStateOf, bkChain, keepSetting } from '../../js/domain/backups.js';
import { verifyChain } from '../../js/domain/operations.js';
import { checkIntegrity, critical } from '../../js/domain/integrity.js';
import { stations, associated } from '../../js/domain/stations.js';
import { DEMO_PIN } from '../../js/domain/auth.js';

const toUrl = (bytes) => `data:application/zip;base64,${Buffer.from(bytes).toString('base64')}`;
const NOW = '2026-12-05T09:30:00.000Z';

// Creates, verifies and records a backup the way the browser does.
async function takeBackup(f, { passphrase = '', user = f.admin, note = '' } = {}) {
  const b = await buildBackup(f.repo, { user: f.admin, orgName: 'Test', now: new Date().toISOString(), passphrase });
  const v = await verifyBackup(b.bytes, passphrase);
  const r = f.d.dispatch('backup.record', { fileName: b.fileName, dataUrl: toUrl(b.bytes), fileBytes: b.bytes.length, encrypted: b.encrypted, manifest: b.manifest, manifestHash: b.manifestHash, verification: { ok: v.ok, restorable: v.restorable, checks: v.checks }, note }, user);
  return { b, v, r };
}
const payloadOf = (v, extra = {}) => ({ collections: Object.fromEntries(RESTORED.map((c) => [c, v.data.get(c)])), manifest: v.manifest, fileName: 'x.zip', verification: { ok: true, checks: v.checks }, pin: DEMO_PIN, confirm: 'RESTORE', ...extra });

test('permissions: backups are Owner-only by default; restore can never be delegated', async () => {
  const f = await fixture();
  const u = (role, extra = {}) => ({ id: `u_${role}`, role, active: true, permOverrides: {}, ...extra });
  for (const c of ['createBackup', 'restoreBackup']) assert.ok(ALL_CAPS.includes(c) && can(u('admin'), c, S));
  assert.equal(can(u('technician'), 'createBackup', S), false);
  assert.equal(can(u('technician', { permOverrides: { createBackup: true } }), 'createBackup', S), true, 'creating can be granted');
  assert.equal(can(u('technician', { permOverrides: { restoreBackup: true } }), 'restoreBackup', S), false, 'restoring cannot');
  assert.equal(f.d.dispatch('employee.setOverrides', { userId: f.emp.id, overrides: { restoreBackup: true } }, f.admin).error, 'not_delegable');
  assert.equal(f.d.dispatch('role.setCap', { roleId: 'technician', cap: 'restoreBackup', granted: true }, f.admin).error, 'not_delegable');
  assert.equal(f.d.dispatch('role.setCap', { roleId: 'technician', cap: 'createBackup', granted: true }, f.admin).ok, true);
  assert.equal((await takeBackup(f, { user: f.repo.get('users', 'usr_v1') })).r.error, 'forbidden');
});

test('a recorded backup is filed, verified, chained and audited; retention keeps the newest copies only', async () => {
  const f = await fixture();
  assert.equal(keepSetting(f.repo.all('orgs')[0].settings), 3);
  const nums = [];
  for (let i = 0; i < 5; i++) { const t = await takeBackup(f); assert.equal(t.r.ok, true, t.r.error); nums.push(t.r.result.number); }
  assert.deepEqual(nums, ['BK-000001', 'BK-000002', 'BK-000003', 'BK-000004', 'BK-000005']);
  assert.equal(f.repo.count('backupFiles'), 3, 'three stored copies');
  const list = backups(f.repo);
  assert.equal(list.length, 5, 'history keeps every backup');
  assert.deepEqual(list.map((b) => fileStateOf(f.repo, b)), ['available', 'available', 'available', 'expired', 'expired']);
  assert.ok(list.every((b) => verificationOf(f.repo, b).state === 'verified'));
  assert.equal(await (async () => (await verifyBackup(Buffer.from(f.repo.all('backupFiles')[0].dataUrl.split(',')[1], 'base64'))).ok)(), true, 'a stored copy verifies from its own bytes');
  assert.equal(verifyChain(f.repo, 'backups').ok, true);
  assert.ok(f.repo.all('audit').some((a) => a.action === 'backup.record' && a.summary.key === 'audit.backup.created'));
  assert.equal(f.d.dispatch('backup.settings', { keep: 1 }, f.admin).ok, true);
  assert.equal(f.repo.count('backupFiles'), 1, 'lowering retention drops older copies');
  assert.equal(f.d.dispatch('backup.settings', { keep: 11 }, f.admin).error, 'invalid_number');
  assert.equal(f.d.dispatch('backup.settings', { keep: 0 }, f.emp).error, 'forbidden');
  f.repo.put('backups', { ...bkChain(f.repo)[1], note: 'edited' });
  assert.equal(verifyChain(f.repo, 'backups').ok, false, 'editing a backup record is detected');
});

test('a failed verification is recorded as failed and never as verified; later verification appends a record', async () => {
  const f = await fixture();
  const b = await buildBackup(f.repo, { user: f.admin, now: new Date().toISOString() });
  const r = f.d.dispatch('backup.record', { fileName: b.fileName, manifest: b.manifest, verification: { ok: false, checks: [{ key: 'hashes', ok: false, detail: 'equipment: hash mismatch' }] } }, f.admin);
  assert.equal(r.ok, true);
  const bk = f.repo.get('backups', r.result.id);
  assert.deepEqual([bk.status, verificationOf(f.repo, bk).state, fileStateOf(f.repo, bk)], ['failed', 'failed', 'none']);
  const again = f.d.dispatch('backup.verifyRecord', { backupId: bk.id, verification: { ok: true, checks: [{ key: 'file', ok: true }] } }, f.admin);
  assert.equal(again.ok, true);
  assert.equal(verificationOf(f.repo, f.repo.get('backups', bk.id)).state, 'verified');
  assert.equal(f.repo.get('backups', bk.id).status, 'failed', 'the original record is never rewritten');
  assert.equal(f.d.dispatch('backup.verifyRecord', { backupId: 'nope', verification: { ok: true, checks: [] } }, f.admin).error, 'not_found');
  assert.equal(f.d.dispatch('backup.verifyRecord', { verification: { ok: true, checks: [] } }, f.emp).error, 'forbidden');
  assert.equal(f.d.dispatch('backup.record', { fileName: ' ', manifest: b.manifest, verification: { ok: true, checks: [] } }, f.admin).error, 'name_required');
  assert.equal(verifyChain(f.repo, 'backups').ok, true);
});

test('restore: replaces application data, keeps relationships and history, keeps the logs and numbering, appends its own record', async () => {
  const f = await fixture();
  const { repo, d, admin } = f;
  const st = stations(repo).find((p) => p.code === 'SK01-TR1');
  const links = associated(repo, st.id).inverters.length;
  const wo = d.dispatch('wo.create', { positionId: f.inv.id, title: 'Before the backup', description: 'x', type: 'corrective' }, f.emp).result.id;
  const first = await takeBackup(f);                                    // the backup we restore from
  assert.deepEqual(restoreDiff(repo, first.v.data), [], 'recording a backup (counters, log) is not a difference');
  // Damage after the backup: delete parts, drop links, add a work order, export something.
  const part = repo.all('parts')[0];
  repo.remove('parts', part.id);
  for (const r of associated(repo, st.id).inverters.slice(0, 3)) d.dispatch('connection.end', { connectionId: r.connection.id, reason: 'oops' }, admin);
  const late = d.dispatch('wo.create', { positionId: f.inv.id, title: 'After the backup', description: 'x', type: 'corrective' }, f.emp).result.id;
  d.dispatch('export.record', { format: 'xlsx', generatedName: 'late.xlsx', dataUrl: 'data:application/octet-stream;base64,AA==' }, admin);
  assert.equal(associated(repo, st.id).inverters.length, links - 3);
  const opsBefore = repo.count('operations'), auditBefore = repo.count('audit');
  const diff = restoreDiff(repo, first.v.data);
  assert.ok(diff.some((x) => x.collection === 'parts' && x.added === 1) && diff.some((x) => x.collection === 'workOrders' && x.removed === 1));
  // Safety backup of the current state, then restore.
  const safety = await takeBackup(f);
  assert.equal(safety.r.ok, true);
  assert.equal(verificationOf(repo, repo.get('backups', safety.r.result.id)).state, 'findings', 'a damaged current state is still restorable; the findings are shown');
  const r = d.dispatch('backup.restore', payloadOf(first.v, { preRestoreId: safety.r.result.id, sourceBackupId: first.r.result.id }), admin);
  assert.equal(r.ok, true, r.error);
  assert.equal(repo.get('parts', part.id)?.id, part.id, 'deleted part is back');
  assert.equal(repo.get('workOrders', late), null, 'work order created after the backup is gone');
  assert.equal(repo.get('workOrders', wo).title, 'Before the backup', 'maintenance history of the backup is intact');
  assert.equal(associated(repo, st.id).inverters.length, links, 'station relationships restored');
  assert.deepEqual(critical(checkIntegrity(repo)), []);
  // Logs stay and grow; numbering continues.
  assert.ok(repo.count('operations') >= opsBefore && repo.get('operations', repo.all('operations').find((o) => o.generatedName === 'late.xlsx').id), 'export history of the later export is kept');
  assert.ok(repo.count('audit') > auditBefore, 'audit log kept and extended');
  assert.equal(verifyChain(repo, 'operations').ok, true);
  assert.equal(verifyChain(repo, 'backups').ok, true);
  const rec = bkChain(repo).at(-1);
  assert.deepEqual([rec.type, rec.status, rec.preRestoreId, rec.ref], ['restore', 'restored', safety.r.result.id, first.r.result.id]);
  assert.ok(rec.counts.added >= 1 && rec.counts.removed >= 1);
  assert.equal(repo.get('backupFiles', safety.r.result.id) ? 1 : repo.count('backupFiles') > 0, true, 'safety copy kept for a rollback');
  const next = d.dispatch('export.record', { format: 'csv', generatedName: 'next.csv' }, admin);
  assert.equal(next.result.number, `OP-${String(opsBefore + 1).padStart(6, '0')}`, 'operation numbers do not repeat');
  assert.equal(verifyChain(repo, 'operations').ok, true);
  // Rollback source: the stored safety copy (state just before the restore) is itself a restorable backup.
  const copy = repo.all('backupFiles').find((x) => x.backupId === safety.r.result.id);
  assert.ok(copy, 'the safety copy is kept');
  const back = await verifyBackup(Buffer.from(copy.dataUrl.split(',')[1], 'base64'));
  assert.equal(back.restorable, true);
  assert.equal(back.data.get('workOrders').some((w) => w.id === late), true, 'it holds the state from before the restore');
});

test('restore refusals: wrong PIN, no confirmation, non-owner, no recent verified safety backup, incomplete or lock-out data', async () => {
  const f = await fixture();
  const { repo, d, admin } = f;
  const first = await takeBackup(f);
  const safety = await takeBackup(f);
  const ok = (extra) => payloadOf(first.v, { preRestoreId: safety.r.result.id, ...extra });
  const before = JSON.stringify(repo.all('parts'));
  assert.equal(d.dispatch('backup.restore', ok({ pin: '0000' }), admin).error, 'pin_invalid');
  assert.equal(d.dispatch('backup.restore', ok({ confirm: 'yes' }), admin).error, 'confirm_required');
  assert.equal(d.dispatch('backup.restore', ok(), f.emp).error, 'forbidden');
  assert.equal(d.dispatch('backup.restore', ok(), repo.get('users', 'usr_v1')).error, 'forbidden');
  const granted = { ...f.emp, permOverrides: { restoreBackup: true }, role: 'technician' };
  assert.equal(d.dispatch('backup.restore', ok(), granted).error, 'forbidden', 'an override does not help');
  assert.equal(d.dispatch('backup.restore', ok({ preRestoreId: 'nope' }), admin).error, 'pre_backup_required');
  const stale = repo.get('backups', safety.r.result.id);
  repo.put('backups', { ...stale, at: '2020-01-01T00:00:00.000Z' });
  assert.equal(d.dispatch('backup.restore', ok(), admin).error, 'pre_backup_stale');
  repo.put('backups', stale);
  repo.put('backups', { ...stale, verification: { ok: false, checks: [] }, status: 'failed' });
  assert.equal(d.dispatch('backup.restore', ok(), admin).error, 'pre_backup_required', 'an unverified safety backup does not count');
  repo.put('backups', stale);
  const cols = ok().collections;
  assert.equal(d.dispatch('backup.restore', ok({ collections: { ...cols, equipment: undefined } }), admin).error, 'backup_incomplete');
  assert.equal(d.dispatch('backup.restore', ok({ collections: { ...cols, audit: [] } }), admin).error, 'invalid_field', 'logs cannot be replaced');
  assert.equal(d.dispatch('backup.restore', ok({ collections: { ...cols, meta: cols.meta.map((m) => (m.id === 'schemaVersion' ? { ...m, value: 1 } : m)) } }), admin).error, 'schema_mismatch');
  assert.equal(d.dispatch('backup.restore', ok({ collections: { ...cols, users: cols.users.map((u) => (u.id === 'usr_admin' ? { ...u, role: 'technician' } : u)) } }), admin).error, 'would_lock_out');
  assert.equal(d.dispatch('backup.restore', ok({ collections: { ...cols, users: cols.users.filter((u) => u.id !== 'usr_admin') } }), admin).error, 'would_lock_out');
  assert.equal(JSON.stringify(repo.all('parts')), before, 'every refusal leaves the data untouched');
  assert.equal(d.dispatch('backup.restore', ok(), admin).ok, true);
});
