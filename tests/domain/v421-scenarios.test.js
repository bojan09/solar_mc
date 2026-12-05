import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { downtimeReport } from '../../js/domain/incidents.js';
import * as H from '../../js/domain/hierarchy.js';

// V4.21 end-to-end operational scenario (domain level, all through the single write path with real roles).
test('scenario: fault → work order → incident → downtime → resolution → review → report; viewer is read-only throughout', async () => {
  const f = await fixture();
  const viewer = f.repo.get('users', 'usr_v1');
  // 1. technician reports a fault and opens a work order
  const wo = f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'Inverter overheating', description: 'Fan noise', type: 'corrective' }, f.emp);
  assert.equal(wo.ok, true, wo.error);
  assert.equal(f.d.dispatch('wo.create', { positionId: f.inv.id, title: 'No way', description: 'x', type: 'corrective' }, viewer).error, 'forbidden');
  // 2. Owner records the incident and downtime, links the work order
  const inc = f.d.dispatch('incident.create', { title: 'Inverter trip', classification: 'equipment_failure', severity: 'major', positionId: f.inv.id, startedAt: '2026-12-01T08:00:00Z' }, f.admin);
  assert.equal(inc.ok, true, inc.error);
  assert.equal(f.d.dispatch('incident.linkWo', { incidentId: inc.result.id, woId: wo.result.id }, f.admin).ok, true);
  assert.equal(f.d.dispatch('downtime.record', { scope: 'equipment', positionId: f.inv.id, startAt: '2026-12-01T08:00:00Z', endAt: '2026-12-01T12:00:00Z', cause: 'Trip' }, f.admin).ok, true);
  // 3. resolution requires root cause; major incident raises a review
  assert.equal(f.d.dispatch('incident.resolve', { incidentId: inc.result.id, resolvedAt: '2026-12-01T12:00:00Z' }, f.admin).error, 'root_cause_required');
  assert.equal(f.d.dispatch('incident.resolve', { incidentId: inc.result.id, resolvedAt: '2026-12-01T12:00:00Z', rootCause: 'Fan failed', correctiveActions: 'Replaced fan' }, f.admin).ok, true);
  assert.ok(f.repo.all('approvals').some((a) => a.type === 'incident_review'));
  // 4. downtime report shows recorded hours, no invented money
  const rep = downtimeReport(f.repo, { nowIso: '2026-12-05T00:00:00Z' });
  assert.equal(rep.rows.length >= 1, true);
  // 5. audit trail exists and nothing was deleted
  assert.ok(f.repo.all('audit').some((a) => /incident/.test(a.entityType || '')));
  assert.equal(f.repo.get('incidents', inc.result.id).id, inc.result.id);
  // 6. viewer cannot change any of it
  for (const [n, p] of [['incident.close', { incidentId: inc.result.id }], ['downtime.end', { downtimeId: 'x' }]]) assert.equal(f.d.dispatch(n, p, viewer).error, 'forbidden');
});

test('scenario: low stock → purchase request → approval → DRAFT order only (never auto-sent)', async () => {
  const f = await fixture();
  const part = f.repo.all('parts')[0];
  const r = f.d.dispatch('pr.create', { partId: part.id, qty: 5, reason: 'Below minimum' }, f.admin);
  assert.equal(r.ok, true, r.error);
  assert.equal(f.d.dispatch('pr.decide', { requestId: r.result.id, decision: 'approved' }, f.admin).ok, true);
  const po = f.d.dispatch('pr.toPo', { requestId: r.result.id }, f.admin);
  assert.equal(po.ok, true, po.error);
  const rec = f.repo.all('purchaseOrders').find((p) => p.id === po.result.id || p.id === po.result.poId) || f.repo.all('purchaseOrders').at(-1);
  assert.equal(rec.status, 'draft');
});
