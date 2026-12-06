import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, readyToComplete } from './fixture.js';
import * as H from '../../js/domain/hierarchy.js';
import { commonAncestor, assetHistory, latestCondition } from '../../js/domain/faults.js';
import { can } from '../../js/domain/permissions.js';

const NOTE = 'Replaced three cracked panels; IV curve of the string normal afterwards.';
const string = (repo) => repo.all('positions').find((p) => p.kind === 'string' && p.code.startsWith('SK01-A-INV01-S04'));
const panels = (repo, s) => H.childrenOf(repo, s.id).filter((p) => p.kind === 'module').sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
const report = (f, pos, extra = {}, actor = f.emp) => f.d.dispatch('fault.report', { positionId: pos.id, title: 'Cracked glass', description: 'After hail', severity: 'major', category: 'mechanical', ...extra }, actor);

test('panel-level fault records the unit in that slot; viewers cannot report; validation', async () => {
  const f = await fixture();
  const { repo } = f;
  const p = panels(repo, string(repo))[2];
  const r = report(f, p);
  assert.ok(r.ok, r.error);
  const flt = repo.get('faults', r.result.id);
  assert.equal(flt.number.startsWith('FLT-'), true);
  assert.deepEqual([flt.positionId, flt.equipmentId, flt.siteId, flt.status, flt.source], [p.id, H.currentEquipment(repo, p.id).id, H.siteOf(repo, p.id).id, 'new', 'manual']);
  const viewer = repo.get('users', 'usr_v1');
  assert.equal(can(viewer, 'reportFault', repo.all('orgs')[0].settings), false);
  assert.equal(report(f, p, {}, viewer).error, 'forbidden');
  assert.equal(report(f, p, { severity: 'huge' }).error, 'invalid_severity');
  assert.equal(report(f, p, { category: undefined }).error, 'category_required');
  assert.ok(report(f, p, { category: undefined, problemCode: 'P09' }).ok, 'category from the problem code');
  assert.equal(report(f, p, { createWo: true }).error, 'forbidden', 'only dispatchers create the WO at report time');
  assert.ok(report(f, repo.get('positions', H.siteOf(repo, p.id).id)).ok, 'plant-level fault');
});

test('three panel faults → one WO on their string, priority floored by severity; closing the WO resolves them', async () => {
  const f = await fixture();
  const { repo, d, admin, emp } = f;
  const s = string(repo);
  const ps = panels(repo, s).slice(0, 3);
  const ids = ps.map((p, i) => report(f, p, { severity: i === 1 ? 'critical' : 'major' }).result.id);
  assert.equal(commonAncestor(repo, ps.map((p) => p.id)), s.id);
  assert.ok(repo.all('notifications').some((n) => n.event === 'fault.critical' && n.userId === 'usr_admin'));
  assert.equal(d.dispatch('fault.createWo', { faultIds: ids }, repo.get('users', 'usr_v1')).error, 'forbidden');
  const r = d.dispatch('fault.createWo', { faultIds: ids, assigneeId: emp.id }, admin);
  assert.ok(r.ok, r.error);
  const wo = repo.get('workOrders', r.result.id);
  assert.equal(wo.positionId, s.id);
  assert.equal(wo.priority, 'high', 'critical fault → at least high');
  assert.deepEqual(wo.faultIds, ids);
  assert.ok(ids.every((id) => repo.get('faults', id).status === 'wo_created'));
  assert.equal(d.dispatch('fault.createWo', { faultIds: ids }, admin).error, 'fault_closed');
  // Work it and close it.
  d.dispatch('wo.accept', { woId: wo.id }, emp);
  for (const item of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) d.dispatch('wo.permit', { woId: wo.id, item, done: true }, emp);
  assert.ok(d.dispatch('wo.transition', { woId: wo.id, to: 'in_progress' }, emp).ok);
  d.dispatch('wo.update', { woId: wo.id, changes: { problemCode: 'P09', causeCode: 'C14', remedyCode: 'R01', findings: 'Three cracked panels.' } }, emp);
  d.dispatch('wo.addLabour', { woId: wo.id, userId: emp.id, hours: 3 }, emp);
  assert.ok(d.dispatch('wo.transition', { woId: wo.id, to: 'completed', completionNote: NOTE }, emp).ok);
  assert.ok(ids.every((id) => repo.get('faults', id).status === 'wo_created'), 'completed is not closed yet');
  assert.ok(d.dispatch('wo.verify', { woId: wo.id }, admin).ok);
  assert.ok(ids.every((id) => repo.get('faults', id).status === 'resolved' && repo.get('faults', id).resolvedAt));
});

test('triage, dismiss, link to an existing WO; cancelling the WO sends faults back to triaged; cross-plant groups refused', async () => {
  const f = await fixture();
  const { repo, d, admin } = f;
  const p = panels(repo, string(repo))[0];
  const a = report(f, p).result.id, b = report(f, p).result.id, c = report(f, p).result.id;
  assert.equal(d.dispatch('fault.triage', { faultId: a, severity: 'minor' }, f.emp).error, 'forbidden');
  assert.ok(d.dispatch('fault.triage', { faultId: a, severity: 'minor', recommendedAction: 'Monitor' }, admin).ok);
  assert.deepEqual([repo.get('faults', a).status, repo.get('faults', a).severity], ['triaged', 'minor']);
  assert.equal(d.dispatch('fault.dismiss', { faultId: b }, admin).error, 'reason_required');
  assert.ok(d.dispatch('fault.dismiss', { faultId: b, reason: 'Duplicate of an earlier report' }, admin).ok);
  const wo = d.dispatch('wo.create', { positionId: p.id, title: 'Panel check', description: 'x' }, admin).result.id;
  assert.ok(d.dispatch('fault.linkWo', { faultIds: [a, c], woId: wo }, admin).ok);
  assert.deepEqual(repo.get('workOrders', wo).faultIds, [a, c]);
  assert.ok(d.dispatch('wo.transition', { woId: wo, to: 'cancelled', reason: 'Wrong plant' }, admin).ok);
  assert.deepEqual([a, c].map((x) => [repo.get('faults', x).status, repo.get('faults', x).woId]), [['triaged', null], ['triaged', null]]);
  const other = repo.all('positions').find((x) => x.kind === 'inverter' && x.code.startsWith('BT01'));
  const z = report(f, other).result.id;
  assert.equal(d.dispatch('fault.createWo', { faultIds: [a, z] }, admin).error, 'cross_site');
});

test('critical fault with faultRule auto creates its WO immediately; dispatcher can create it at report time', async () => {
  const f = await fixture({ settings: { faultRule: 'auto' } });
  const { repo } = f;
  const r = report(f, f.inv, { severity: 'critical', category: 'electrical', markNotWorking: true });
  assert.ok(r.result.woId);
  assert.equal(repo.get('workOrders', r.result.woId).priority, 'high');
  assert.equal(H.currentEquipment(repo, f.inv.id).status, 'not_working');
  const m = repo.get('users', 'usr_admin');
  const r2 = report(f, f.inv, { severity: 'minor', createWo: true, assigneeId: f.emp.id }, m);
  assert.ok(r2.result.woId);
  assert.equal(repo.get('workOrders', r2.result.woId).assigneeId, f.emp.id);
});

test('inspection submit: failed items become faults with severity and recommendation; auto_wo opens WOs', async () => {
  for (const rule of ['propose_wo', 'auto_wo']) {
    const f = await fixture({ settings: { failedInspectionRule: rule } });
    const { repo, d, admin, emp, inv } = f;
    const tpl = d.dispatch('insTemplate.create', { name: 'Inverter check', targetKind: 'inverter' }, admin).result.id;
    assert.equal(repo.get('inspectionTemplates', tpl).kind, 'preventive');
    d.dispatch('insTemplate.addItem', { templateId: tpl, text: 'Fans quiet', failProblemCode: 'P11', failSeverity: 'minor', recommendation: 'Replace the fan' }, admin);
    d.dispatch('insTemplate.addItem', { templateId: tpl, text: 'No error codes', failSeverity: 'critical' }, admin);
    const id = d.dispatch('inspection.create', { templateId: tpl, positionId: inv.id, assigneeId: emp.id, dueDate: '2026-12-10' }, admin).result.id;
    const ins = repo.get('inspections', id);
    for (const it of ins.items) d.dispatch('inspection.answer', { inspectionId: id, itemId: it.id, result: 'fail', comment: 'Seen on site' }, emp);
    const r = d.dispatch('inspection.submit', { inspectionId: id }, emp);
    assert.equal(r.result.faults, 2);
    const faults = repo.get('inspections', id).faultIds.map((x) => repo.get('faults', x));
    assert.deepEqual(faults.map((x) => [x.severity, x.recommendedAction, x.category]), [['minor', 'Replace the fan', 'mechanical'], ['critical', '', 'electrical']]);
    assert.equal(r.result.created, rule === 'auto_wo' ? 2 : 0, rule);
    if (rule === 'auto_wo') assert.equal(repo.get('workOrders', faults[1].woId).priority, 'high');
  }
});

test('condition report: Poor with "raise fault" creates a major fault; latest rating; history timeline', async () => {
  const f = await fixture();
  const { repo, d, emp, inv } = f;
  const eq = H.currentEquipment(repo, inv.id);
  assert.equal(d.dispatch('condition.create', { equipmentId: eq.id, rating: 7, observations: 'x' }, emp).error, 'invalid_rating');
  assert.equal(d.dispatch('condition.create', { equipmentId: eq.id, rating: 3, observations: ' ' }, emp).error, 'observations_required');
  const r = d.dispatch('condition.create', { equipmentId: eq.id, rating: 2, observations: 'Corroded AC terminals', recommendedAction: 'Replace terminals', raiseFault: true, category: 'electrical' }, emp);
  assert.ok(r.ok, r.error);
  const flt = repo.get('faults', r.result.faultId);
  assert.deepEqual([flt.severity, flt.source, flt.conditionReportId, flt.equipmentId], ['major', 'condition', r.result.id, eq.id]);
  assert.equal(latestCondition(repo, eq.id).rating, 2);
  const ev = assetHistory(repo, inv.id, eq.id).map((e) => e.kind);
  assert.ok(ev.includes('fault') && ev.includes('condition'));
  assert.ok(d.dispatch('condition.create', { equipmentId: eq.id, rating: 4, observations: 'Fixed', raiseFault: true }, emp).ok);
  assert.equal(latestCondition(repo, eq.id).rating, 4);
});

test('seed and migration v11: historic failed inspection items are faults linked to their follow-up WOs; demo faults exist', async () => {
  const { migrate } = await import('../../js/store/migrations.js');
  const f = await fixture();
  const { repo } = f;
  const fromIns = repo.where('faults', (x) => x.source === 'inspection');
  assert.ok(fromIns.length > 0);
  for (const x of fromIns.filter((y) => y.woId)) assert.ok(repo.get('workOrders', x.woId).faultIds.includes(x.id));
  assert.ok(repo.where('faults', (x) => x.source === 'manual' && x.status === 'new' && repo.get('positions', x.positionId).kind === 'module').length >= 3);
  assert.ok(repo.count('conditionReports') >= 3);
  assert.ok(repo.all('inspectionTemplates').every((t) => ['routine', 'preventive'].includes(t.kind)));
  // Migration on a pre-V2.10 store.
  for (const x of repo.all('faults')) repo.remove('faults', x.id);
  for (const i of repo.all('inspections')) { const { faultIds: _f, ...rest } = i; repo.put('inspections', rest); }
  const org = repo.all('orgs')[0];
  const roles = structuredClone(org.settings.roles);
  for (const r of Object.values(roles)) r.caps = r.caps.filter((c) => c !== 'reportFault');
  repo.put('orgs', { ...org, settings: { ...org.settings, roles } });
  repo.put('meta', { id: 'schemaVersion', value: 10 });
  assert.deepEqual(migrate(repo), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  assert.equal(repo.where('faults', (x) => x.source === 'inspection').length, fromIns.length);
  assert.ok(repo.all('orgs')[0].settings.roles.technician.caps.includes('reportFault'));
  assert.ok(!repo.all('orgs')[0].settings.roles.viewer.caps.includes('reportFault'));
  assert.deepEqual(migrate(repo), []);
});
