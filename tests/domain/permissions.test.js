import test from 'node:test';
import assert from 'node:assert/strict';
import { can } from '../../js/domain/permissions.js';
import { DEFAULT_SETTINGS as S } from '../../js/domain/settings.js';

const admin = { id: 'a', role: 'admin', active: true, permOverrides: {} };
const emp = { id: 'e', role: 'employee', active: true, permOverrides: {} };

test('admin can do everything', () => {
  for (const c of ['delete', 'configure', 'manageEmployees', 'uploadDocs', 'editRecords', 'directEquipment']) assert.ok(can(admin, c, S), c);
});

test('employee base capabilities yes; admin-only no, even with override', () => {
  for (const c of ['view', 'editRecords', 'createWO', 'updateWO', 'completeWO']) assert.ok(can(emp, c, S), c);
  for (const c of ['delete', 'configure', 'manageEmployees']) {
    assert.equal(can(emp, c, S), false, c);
    assert.equal(can({ ...emp, permOverrides: { [c]: true } }, c, S), false, c);
  }
});

test('org defaults and per-user overrides', () => {
  assert.equal(can(emp, 'uploadDocs', S), false);
  assert.equal(can(emp, 'uploadPhotos', S), true);
  assert.equal(can({ ...emp, permOverrides: { uploadDocs: true } }, 'uploadDocs', S), true);
  assert.equal(can({ ...emp, permOverrides: { uploadPhotos: false } }, 'uploadPhotos', S), false);
  assert.equal(can(emp, 'uploadDocs', { ...S, employeePerms: { ...S.employeePerms, uploadDocs: true } }), true);
});

test('direct equipment creation follows setting', () => {
  assert.equal(can(emp, 'directEquipment', S), false);
  assert.equal(can(emp, 'directEquipment', { ...S, employeeDirectEquipment: true }), true);
});

test('inactive or missing users can do nothing; unknown caps denied', () => {
  assert.equal(can({ ...admin, active: false }, 'view', S), false);
  assert.equal(can(null, 'view', S), false);
  assert.equal(can(emp, 'launchRockets', S), false);
});
