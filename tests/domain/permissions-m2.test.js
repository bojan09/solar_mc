import test from 'node:test';
import assert from 'node:assert/strict';
import { can } from '../../js/domain/permissions.js';
import { DEFAULT_SETTINGS as S } from '../../js/domain/settings.js';

const emp = { id: 'e', role: 'employee', active: true, permOverrides: { cancelWO: true, approveEquipment: true } };

test('cancelWO and approveEquipment are admin-only even with overrides', () => {
  assert.equal(can(emp, 'cancelWO', S), false);
  assert.equal(can(emp, 'approveEquipment', S), false);
  assert.equal(can({ ...emp, role: 'admin' }, 'cancelWO', S), true);
});

test('assignWO and woAttachments follow org defaults', () => {
  const e = { ...emp, permOverrides: {} };
  assert.equal(can(e, 'assignWO', S), false);
  assert.equal(can(e, 'woAttachments', S), true);
  assert.equal(can({ ...e, permOverrides: { assignWO: true } }, 'assignWO', S), true);
});
