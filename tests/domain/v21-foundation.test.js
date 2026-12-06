import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { sha256 } from '../../js/core/sha256.js';
import { rules, check, validateAll } from '../../js/core/validate.js';
import { verifyPin, sessionValid, newSession, registerFailure, lockedFor, LOCK_ATTEMPTS, LOCK_MS, SESSION_MS, DEMO_PIN } from '../../js/domain/auth.js';
import { migrate, schemaVersion, SCHEMA_VERSION } from '../../js/store/migrations.js';
import { search } from '../../js/domain/search.js';
import { access } from '../../js/ui/router.js';
import { createDispatcher } from '../../js/domain/dispatch.js';
import { createRepo } from '../../js/store/repo.js';
import { createClock } from '../../js/core/dates.js';
import { fixture } from './fixture.js';

test('sha256 matches NIST vectors and node:crypto (incl. multi-block and UTF-8)', () => {
  assert.equal(sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'), '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  for (const s of ['a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'Сонце 1234', 'x'.repeat(1000)]) assert.equal(sha256(s), createHash('sha256').update(s).digest('hex'), s.slice(0, 10));
});

test('validate: rules return codes; first failing rule wins', () => {
  assert.equal(check('', [rules.required()]), 'required');
  assert.equal(check('ab', [rules.minLen(3)]), 'too_short');
  assert.equal(check('2026-02-30', [rules.date()]), 'invalid_date');
  assert.equal(check('2026-02-28', [rules.date()]), null);
  assert.equal(check('x@y', [rules.email()]), 'invalid_email');
  assert.equal(check('5', [rules.number({ min: 0, max: 4 })]), 'invalid_number');
  assert.equal(check('1.5', [rules.int()]), 'invalid_number');
  assert.equal(check('12a4', [rules.pattern(/^\d{4}$/, 'invalid_pin_format')]), 'invalid_pin_format');
  assert.equal(check('', [rules.minLen(3), rules.email()]), null, 'optional when blank');
  assert.deepEqual(validateAll({ a: '', b: 'ok' }, { a: [rules.required()], b: [rules.minLen(2)] }), { a: 'required' });
});

test('auth: PIN verification, session validity (expiry, deactivation), lockout after 5 failures', async () => {
  const f = await fixture();
  const admin = f.repo.get('users', 'usr_admin');
  assert.ok(!('pin' in admin) && admin.pinHash.length === 64, 'only a hash is stored');
  assert.equal(verifyPin(admin, DEMO_PIN), true);
  assert.equal(verifyPin(admin, '0000'), false);
  const now = Date.parse('2026-12-03T08:00:00Z');
  const s = newSession(admin.id, now);
  assert.equal(sessionValid(s, admin, now + 1000), true);
  assert.equal(sessionValid(s, admin, now + SESSION_MS), false, 'expired');
  assert.equal(sessionValid(s, { ...admin, active: false }, now), false, 'deactivated');
  assert.equal(sessionValid(s, f.repo.get('users', 'usr_e1'), now), false, 'other user');
  let fails = {};
  for (let i = 0; i < LOCK_ATTEMPTS - 1; i++) fails = registerFailure(fails, 'u', now);
  assert.equal(lockedFor(fails, 'u', now), 0);
  fails = registerFailure(fails, 'u', now);
  assert.equal(lockedFor(fails, 'u', now), LOCK_MS);
  assert.equal(lockedFor(fails, 'u', now + LOCK_MS), 0, 'lock expires');
});

test('auth actions: login audited only on correct PIN; change PIN', async () => {
  const f = await fixture();
  const { d, admin, repo } = f;
  const before = repo.count('audit');
  assert.equal(d.dispatch('auth.login', { pin: '9999' }, admin).error, 'invalid_pin');
  assert.equal(repo.count('audit'), before);
  assert.equal(d.dispatch('auth.login', { pin: DEMO_PIN }, admin).ok, true);
  assert.equal(repo.all('audit').at(-1).summary.key, 'audit.auth.login');
  assert.equal(d.dispatch('auth.changePin', { current: '0000', next: '5678' }, admin).error, 'invalid_pin');
  assert.equal(d.dispatch('auth.changePin', { current: DEMO_PIN, next: '12' }, admin).error, 'invalid_pin_format');
  assert.equal(d.dispatch('auth.changePin', { current: DEMO_PIN, next: '5678' }, admin).ok, true);
  assert.equal(verifyPin(repo.get('users', admin.id), '5678'), true);
  assert.equal(verifyPin(repo.get('users', admin.id), DEMO_PIN), false);
});

test('migrations upgrade a v5 store in place without losing data, and are idempotent', async () => {
  const f = await fixture();
  const { repo } = f;
  // Simulate a store saved before V2.1: no schemaVersion, users without PIN hashes, plus user data.
  repo.put('meta', { id: 'schemaVersion', value: 1 });
  for (const u of repo.all('users')) { const { pinHash, pinSalt, ...rest } = u; repo.put('users', rest); }
  const wos = repo.count('workOrders');
  repo.put('parts', { id: 'part_user_added', partNumber: 'USER-1', name: 'Added by user', minQty: 0, unitCost: 1 });
  // v1 store: old admin/employee roles and employeePerms; migration folds them into roles.
  repo.put('users', { ...repo.get('users', 'usr_e1'), role: 'employee' });
  assert.deepEqual(migrate(repo), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  assert.equal(repo.get('users', 'usr_e1').role, 'technician');
  assert.equal(schemaVersion(repo), SCHEMA_VERSION);
  assert.ok(repo.all('users').every((u) => verifyPin(u, DEMO_PIN)));
  assert.equal(repo.count('workOrders'), wos);
  assert.ok(repo.get('parts', 'part_user_added'));
  assert.deepEqual(migrate(repo), [], 'idempotent');
});

test('search ranks exact identifiers first and covers all record types', async () => {
  const f = await fixture();
  const { repo } = f;
  const wo = repo.all('workOrders')[0];
  const r1 = search(repo, wo.number);
  assert.equal(r1[0].type, 'workOrder');
  assert.equal(r1[0].items[0].record.id, wo.id);
  const eq = repo.all('equipment')[5];
  assert.equal(search(repo, eq.serial)[0].items[0].record.id, eq.id);
  assert.equal(search(repo, 'FLT-AIR-01')[0].items[0].record.partNumber, 'FLT-AIR-01');
  const sk = search(repo, 'sk01-a-inv01');
  assert.equal(sk[0].type, 'position');
  assert.equal(sk[0].items[0].record.code, 'SK01-A-INV01', 'case-insensitive, exact before prefix');
  assert.ok(search(repo, 'марија').some((g) => g.type === 'user'), 'Cyrillic, case-insensitive');
  assert.ok(search(repo, 'INS-0001').some((g) => g.type === 'inspection'));
  assert.ok(search(repo, 'PO-0003').some((g) => g.type === 'purchaseOrder'));
  assert.ok(search(repo, 'Еднополна', { user: { role: 'admin' } }).some((g) => g.type === 'document'));
  assert.ok(!search(repo, 'Договор', { user: { role: 'technician' } }).some((g) => g.type === 'document'), 'restricted contracts hidden (V2.14)');
  assert.deepEqual(search(repo, 'a'), [], 'too short');
});

test('route guard: signed out → login; missing cap → forbidden', () => {
  const can = (c) => c !== 'configure';
  assert.equal(access({ cap: 'configure' }, null, can), 'login');
  assert.equal(access({ cap: 'configure' }, { id: 'u' }, can), 'forbidden');
  assert.equal(access({}, { id: 'u' }, can), 'ok');
});

test('dispatch: an exception inside an action writes nothing and returns internal_error', () => {
  const repo = createRepo();
  repo.put('orgs', { id: 'o', settings: {} });
  const d = createDispatcher({ repo, clock: createClock(() => '2026-12-03'), newId: (p) => `${p}_1` });
  d.register('boom', { apply() { throw new Error('bug'); } });
  const v = repo.version;
  const orig = console.error;
  console.error = () => {};
  const r = d.dispatch('boom', {}, { id: 'u', role: 'admin', active: true, orgId: 'o' });
  console.error = orig;
  assert.deepEqual(r, { ok: false, error: 'internal_error' });
  assert.equal(repo.version, v);
  assert.equal(repo.count('audit'), 0);
});
