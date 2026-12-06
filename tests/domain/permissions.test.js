import test from 'node:test';
import assert from 'node:assert/strict';
import { can, ALL_CAPS, CAPABILITIES, DEFAULT_ROLES, ROLE_IDS, dispatchers } from '../../js/domain/permissions.js';
import { DEFAULT_SETTINGS as S } from '../../js/domain/settings.js';
import { verifyPin, DEMO_PIN } from '../../js/domain/auth.js';
import { fixture } from './fixture.js';

const u = (role, extra = {}) => ({ id: `u_${role}`, role, active: true, permOverrides: {}, ...extra });

test('catalogue: every capability belongs to exactly one module; three roles; admin has everything', () => {
  assert.equal(new Set(ALL_CAPS).size, ALL_CAPS.length);
  assert.deepEqual(ROLE_IDS, ['admin', 'technician', 'viewer']);
  assert.deepEqual(Object.keys(DEFAULT_ROLES).sort(), [...ROLE_IDS].sort());
  for (const c of ALL_CAPS) assert.ok(can(u('admin'), c, S), c);
  for (const r of ROLE_IDS) for (const c of DEFAULT_ROLES[r].caps) assert.ok(ALL_CAPS.includes(c), `${r}:${c}`);
  assert.ok(Object.keys(CAPABILITIES).length >= 6);
});

test('default roles: owner everything; technician does maintenance work; viewer read-only', () => {
  const T = u('technician');
  for (const c of ['view', 'downloadQr', 'createWO', 'updateWO', 'completeWO', 'uploadPhotos', 'reportFault', 'woAttachments', 'uploadInspectionReports']) assert.ok(can(T, c, S), c);
  for (const c of ['assignWO', 'cancelWO', 'verifyWO', 'approveEquipment', 'directEquipment', 'editRecords', 'managePlans', 'uploadDocs', 'manageCatalog', 'importData', 'viewPurchasing', 'managePOs', 'viewEmployees', 'viewAudit', 'viewCosts', 'manageInventory', 'delete', 'configure']) assert.equal(can(T, c, S), false, c);
  assert.deepEqual(ALL_CAPS.filter((c) => can(u('viewer'), c, S)), ['view', 'downloadQr']);
  for (const old of ['management', 'maintenance_manager', 'maintenance_coordinator', 'warehouse_manager']) assert.equal(can(u(old), 'view', S), false, `${old} no longer exists`);
});

test('overrides beat the role in both directions; inactive users and unknown caps get nothing', () => {
  assert.equal(can(u('technician', { permOverrides: { assignWO: true } }), 'assignWO', S), true);
  assert.equal(can(u('technician', { permOverrides: { uploadPhotos: false } }), 'uploadPhotos', S), false);
  assert.equal(can(u('technician', { active: false }), 'view', S), false);
  assert.equal(can(null, 'view', S), false);
  assert.equal(can(u('technician'), 'launchRockets', S), false);
  assert.deepEqual(dispatchers([u('admin'), u('technician'), u('viewer'), u('admin', { active: false })], S).map((x) => x.role), ['admin']);
});

test('employee actions: create, validation, role change, last-admin and self protection, deactivation', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const base = { name: 'Петар Тест', email: 'p.test@sonce.example', role: 'technician', departmentId: 'dep_om', employeeNo: 'E-099' };
  assert.equal(d.dispatch('employee.create', base, emp).error, 'forbidden');
  assert.equal(d.dispatch('employee.create', { ...base, email: 'bad' }, admin).error, 'invalid_email');
  assert.equal(d.dispatch('employee.create', { ...base, email: 'm.trajkovska@sonce.example' }, admin).error, 'email_taken');
  assert.equal(d.dispatch('employee.create', { ...base, role: 'boss' }, admin).error, 'invalid_role');
  const id = d.dispatch('employee.create', base, admin).result.id;
  const created = repo.get('users', id);
  assert.equal(verifyPin(created, DEMO_PIN), true);
  assert.equal(created.departmentId, 'dep_om');
  assert.equal(d.dispatch('employee.create', { ...base, email: 'x@sonce.example' }, admin).error, 'employee_no_taken');
  assert.equal(d.dispatch('employee.setRole', { userId: id, role: 'viewer' }, admin).ok, true);
  assert.equal(d.dispatch('employee.setRole', { userId: admin.id, role: 'viewer' }, admin).error, 'cannot_change_own_role');
  assert.equal(d.dispatch('employee.setActive', { userId: admin.id, active: false, reason: 'x' }, admin).error, 'cannot_deactivate_self');
  const mm = repo.get('users', 'usr_mm1');
  d.dispatch('employee.setRole', { userId: mm.id, role: 'admin' }, admin);
  assert.equal(d.dispatch('employee.setActive', { userId: admin.id, active: false, reason: 'Left' }, repo.get('users', mm.id)).ok, true);
  assert.equal(d.dispatch('employee.setRole', { userId: mm.id, role: 'technician' }, repo.get('users', 'usr_admin')).error, 'forbidden', 'deactivated admin can do nothing');
  assert.equal(d.dispatch('employee.setActive', { userId: id, active: false }, repo.get('users', mm.id)).error, 'reason_required');
  assert.equal(d.dispatch('employee.setActive', { userId: id, active: false, reason: 'Contract ended' }, repo.get('users', mm.id)).ok, true);
  assert.equal(repo.get('users', id).deactivatedReason, 'Contract ended');
  // Last active admin is protected from demotion by others too.
  const other = d.dispatch('employee.create', { ...base, email: 'adm2@sonce.example', employeeNo: 'E-100', role: 'admin' }, repo.get('users', mm.id)).result.id;
  d.dispatch('employee.setActive', { userId: other, active: false, reason: 'Temp' }, repo.get('users', mm.id));
  assert.equal(d.dispatch('employee.setRole', { userId: mm.id, role: 'technician' }, repo.get('users', mm.id)).error, 'cannot_change_own_role');
});

test('role matrix changes take effect immediately; admin role is locked; overrides and responsibilities', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  assert.equal(d.dispatch('wo.assign', { woId: repo.all('workOrders').find((w) => w.status === 'open').id, assigneeId: emp.id }, emp).error, 'forbidden');
  assert.equal(d.dispatch('role.setCap', { roleId: 'technician', cap: 'assignWO', granted: true }, emp).error, 'forbidden');
  assert.equal(d.dispatch('role.setCap', { roleId: 'admin', cap: 'assignWO', granted: false }, admin).error, 'role_locked');
  assert.equal(d.dispatch('role.setCap', { roleId: 'technician', cap: 'assignWO', granted: true }, admin).ok, true);
  const wo = repo.all('workOrders').find((w) => w.status === 'open');
  assert.equal(d.dispatch('wo.assign', { woId: wo.id, assigneeId: emp.id }, repo.get('users', emp.id)).ok, true);
  assert.equal(d.dispatch('employee.setOverrides', { userId: emp.id, overrides: { assignWO: false } }, admin).ok, true);
  assert.equal(d.dispatch('wo.assign', { woId: wo.id, assigneeId: 'usr_e2' }, repo.get('users', emp.id)).error, 'forbidden');
  assert.equal(d.dispatch('employee.setOverrides', { userId: emp.id, overrides: { assignWO: null } }, admin).ok, true);
  assert.deepEqual(repo.get('users', emp.id).permOverrides, {});
  const sk = repo.all('positions').find((p) => p.code === 'SK01').id;
  assert.equal(d.dispatch('employee.setResponsibilities', { userId: emp.id, siteIds: [sk, 'nope'] }, admin).error, 'not_found');
  assert.equal(d.dispatch('employee.setResponsibilities', { userId: emp.id, siteIds: [] }, admin).ok, true);
  assert.ok(repo.all('audit').some((a) => a.summary.key === 'audit.role.grant'));
});

test('departments: unique names; head must exist', async () => {
  const f = await fixture();
  const { d, admin } = f;
  assert.equal(d.dispatch('department.create', { name: 'Одржување' }, admin).error, 'name_taken');
  assert.equal(d.dispatch('department.create', { name: 'Безбедност', headId: 'nope' }, admin).error, 'not_found');
  const id = d.dispatch('department.create', { name: 'Безбедност', headId: 'usr_mm1' }, admin).result.id;
  assert.equal(d.dispatch('department.update', { departmentId: id, changes: { name: 'Магацин и набавка' } }, admin).error, 'name_taken');
  assert.equal(d.dispatch('department.update', { departmentId: id, changes: { name: 'Безбедност и здравје' } }, admin).ok, true);
});

test('migration v3 folds legacy employeePerms / employeeDirectEquipment into the technician role and adds departments', async () => {
  const { migrate } = await import('../../js/store/migrations.js');
  const f = await fixture();
  const { repo } = f;
  const org = repo.all('orgs')[0];
  const { roles, ...rest } = org.settings;
  repo.put('orgs', { ...org, settings: { ...rest, employeePerms: { uploadDocs: true, managePOs: false }, employeeDirectEquipment: true } });
  for (const d of repo.all('departments')) repo.remove('departments', d.id);
  repo.put('meta', { id: 'schemaVersion', value: 2 });
  repo.put('users', { ...repo.get('users', 'usr_e2'), role: 'employee', siteIds: undefined });
  assert.deepEqual(migrate(repo), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  const s = repo.all('orgs')[0].settings;
  assert.ok(!s.roles.technician.caps.includes('uploadDocs'), 'v22 removes documentation management from the technician');
  assert.ok(s.roles.technician.caps.includes('directEquipment'), 'legacy fold still applied (a stored legacy flag)');
  assert.equal(s.roles.technician.caps.includes('managePOs'), false);
  assert.equal('employeePerms' in s, false);
  assert.equal(repo.count('departments'), 3);
  assert.equal(repo.get('users', 'usr_e2').role, 'technician');
});
