import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { registerCoreActions } from '../../js/domain/actions/index.js';

const handlers = () => { const m = new Map(); registerCoreActions({ register: (n, h) => m.set(n, h) }); return m; };
const V4 = /^(incident|downtime|approval\.(requestReview|comment|setRules|escalate)|condition\.indicator|measurement|monitor|compat|pr\.|dq|integration|qr)\b/;
// Who may call each V4 action. owner = Owner-only capability; tech = Technician allowed (maintenance updates, new work orders, comments); self = any signed-in person.
const OWNER = ['incident.create', 'incident.update', 'incident.linkWo', 'incident.resolve', 'incident.close', 'downtime.record', 'downtime.end', 'approval.setRules', 'condition.indicatorSave', 'condition.indicatorActive', 'measurement.import', 'measurement.link', 'monitor.clear', 'compat.set', 'compat.remove', 'pr.create', 'pr.decide', 'pr.toPo', 'dq.scan', 'dq.setStatus', 'integration.save', 'integration.importFile', 'qr.generate'];
const TECH = ['approval.requestReview', 'measurement.record'];
const SELF = ['approval.comment', 'monitor.log', 'qr.download'];
const SYSTEM = ['approval.escalate']; // only the app’s own scheduler (actor 'system') may run it; no person can

test('V4 permission matrix: every V4 action is classified; technicians and viewers are refused where the Owner alone may act', async () => {
  const h = handlers();
  const names = [...h.keys()].filter((n) => V4.test(n) && n !== 'approval.request' && n !== 'approval.decide' && !n.startsWith('qr.set')).sort();
  const classified = [...OWNER, ...TECH, ...SELF, ...SYSTEM].sort();
  for (const n of names) assert.ok(classified.includes(n), `unclassified V4 action: ${n}`);
  const { d, repo } = await fixture();
  const tech = repo.all('users').find((u) => u.role === 'technician' && u.active);
  const viewer = repo.all('users').find((u) => u.role === 'viewer' && u.active);
  const admin = repo.all('users').find((u) => u.role === 'admin' && u.active);
  for (const n of OWNER) {
    assert.ok(h.has(n), n);
    for (const u of [tech, viewer]) assert.equal(d.dispatch(n, {}, u).error, 'forbidden', `${u.role} ${n}`);
    assert.notEqual(d.dispatch(n, {}, admin).error, 'forbidden', `Owner ${n}`);
  }
  for (const n of TECH) {
    assert.equal(d.dispatch(n, {}, viewer).error, 'forbidden', `viewer ${n}`);
    assert.notEqual(d.dispatch(n, {}, tech).error, 'forbidden', `tech ${n}`);
  }
  for (const n of SELF) for (const u of [tech, viewer, admin]) assert.notEqual(d.dispatch(n, {}, u).error, 'forbidden', `${u.role} ${n}`);
  for (const n of SYSTEM) for (const u of [tech, viewer, admin]) assert.equal(d.dispatch(n, {}, u).error, 'forbidden', `${u.role} ${n}`);
  const gone = { ...tech, active: false };
  for (const n of [...OWNER, ...TECH, ...SELF]) assert.equal(d.dispatch(n, {}, gone).error, 'forbidden', `deactivated ${n}`);
});

test('delegation cannot widen the Owner-only V4 caps for technicians without an explicit Owner override', async () => {
  const { d, repo } = await fixture();
  const tech = repo.all('users').find((u) => u.role === 'technician' && u.active);
  for (const n of ['integration.save', 'dq.scan', 'approval.setRules']) assert.equal(d.dispatch(n, {}, tech).error, 'forbidden', n);
});
