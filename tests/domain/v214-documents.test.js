import test from 'node:test';
import assert from 'node:assert/strict';
import { canSee, currentDocs, seriesOf, docExpiry, normaliseDoc, validDocFile, docsOf } from '../../js/domain/documents.js';
import { migrate } from '../../js/store/migrations.js';
import { createRepo } from '../../js/store/repo.js';
import { fixture } from './fixture.js';

const PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.4 test').toString('base64')}`;
const DXF = `data:application/octet-stream;base64,${Buffer.from('0\nSECTION\n').toString('base64')}`;
const U = (f, id) => f.repo.get('users', id);

test('seed v17: categories, SK01 SLD with two versions, model manuals, company procedures, expiring certificate, restricted contracts', async () => {
  const f = await fixture();
  const { repo } = f;
  const sld = repo.get('documents', 'doc_sk01_layout');
  const series = seriesOf(repo, sld);
  assert.deepEqual(series.map((d) => [d.version, d.revision, d.current]), [[2, 'B', true], [1, 'A', false]]);
  assert.equal(sld.kind, 'single_line');
  assert.ok(repo.where('documents', (d) => d.ownerType === 'model' && d.kind === 'manual').length >= 3);
  assert.equal(repo.where('documents', (d) => d.ownerType === 'org' && d.kind === 'procedure').length, 2);
  assert.equal(docExpiry(repo.get('documents', 'doc_sk01_tr1_cert'), '2026-12-03'), 'expiring');
  for (const c of repo.where('documents', (d) => d.kind === 'contract')) assert.deepEqual(c.roles, ['admin', 'management']);
  assert.equal(docsOf(repo, 'position', sld.ownerId).filter((d) => d.seriesId === sld.id).length, 1, 'panels list the current version only');
});

test('access: restricted contracts hidden from technicians; actions refuse them', async () => {
  const f = await fixture();
  const { d, repo, admin, emp } = f;
  const contract = repo.where('documents', (x) => x.kind === 'contract')[0];
  assert.equal(canSee(contract, admin), true);
  assert.equal(canSee(contract, U(f, 'usr_mg1') || { role: 'management' }), true);
  assert.equal(canSee(contract, emp), false);
  assert.ok(!currentDocs(repo, emp).some((x) => x.id === contract.id));
  assert.equal(d.dispatch('doc.update', { docId: contract.id, changes: { title: 'x' } }, emp).error, 'forbidden', 'technicians cannot edit documents at all');
  const coord = { ...emp, id: 'usr_coord_t', role: 'maintenance_coordinator' };
  assert.equal(d.dispatch('doc.update', { docId: contract.id, changes: { title: 'x' } }, coord).error, 'not_found', 'can edit documents, but not this restricted one');
  assert.equal(d.dispatch('doc.newVersion', { docId: contract.id, name: 'c.pdf', dataUrl: PDF }, emp).error, 'not_found');
});

test('upload with metadata to a model and to the company library; contracts default restricted; DXF accepted by name', async () => {
  const f = await fixture();
  const { d, repo, admin } = f;
  const model = repo.all('models').find((m) => m.typeId === 'type_inverter');
  const r = d.dispatch('doc.upload', { ownerType: 'model', ownerId: model.id, kind: 'electrical_diagram', name: 'wiring.pdf', dataUrl: PDF, number: 'EL-9', revision: 'C', tags: ['Wiring', ' AC '], validUntil: '2027-01-01' }, admin);
  assert.equal(r.ok, true);
  const doc = repo.get('documents', r.result.id);
  assert.deepEqual([doc.title, doc.number, doc.revision, doc.tags, doc.version, doc.current, doc.seriesId], ['wiring', 'EL-9', 'C', ['wiring', 'ac'], 1, true, doc.id]);
  const org = repo.all('orgs')[0];
  const c = d.dispatch('doc.upload', { ownerType: 'org', ownerId: org.id, kind: 'contract', name: 'insurance.pdf', dataUrl: PDF }, admin);
  assert.deepEqual(repo.get('documents', c.result.id).roles, ['admin', 'management'].filter((x) => x !== 'admin'));
  assert.equal(d.dispatch('doc.upload', { ownerType: 'org', ownerId: org.id, kind: 'drawing', name: 'plan.dxf', dataUrl: DXF }, admin).ok, true);
  assert.equal(d.dispatch('doc.upload', { ownerType: 'org', ownerId: org.id, kind: 'drawing', name: 'plan.exe', dataUrl: DXF }, admin).error, 'invalid_doc');
  assert.equal(d.dispatch('doc.upload', { ownerType: 'org', ownerId: org.id, kind: 'drawing', name: 'x.pdf', dataUrl: PDF, roles: ['nobody'] }, admin).error, 'invalid_role');
  assert.equal(validDocFile(DXF, 'a.DXF'), true);
});

test('versions: new version becomes current; update applies to the series; removing the current promotes the previous', async () => {
  const f = await fixture();
  const { d, repo, admin } = f;
  const id = 'doc_sk01_layout_v2';
  const v3 = d.dispatch('doc.newVersion', { docId: id, name: 'SLD Rev C.pdf', dataUrl: PDF, revision: 'C', note: 'New feeder' }, admin);
  assert.equal(v3.ok, true);
  const series = seriesOf(repo, repo.get('documents', id));
  assert.deepEqual(series.map((x) => [x.version, x.current]), [[3, true], [2, false], [1, false]]);
  assert.equal(repo.get('documents', v3.result.id).number, 'SK01-EL-001', 'metadata copied');
  assert.equal(d.dispatch('doc.update', { docId: id, changes: { tags: ['sld', 'feeder'] } }, admin).ok, true);
  assert.ok(seriesOf(repo, repo.get('documents', id)).every((x) => x.tags.includes('feeder')));
  const rm = d.dispatch('doc.remove', { docId: v3.result.id }, admin);
  assert.equal(rm.result.promoted, id);
  assert.equal(repo.get('documents', id).current, true);
  assert.equal(seriesOf(repo, repo.get('documents', id)).length, 2);
});

test('expiry thresholds and migration v14', () => {
  assert.equal(docExpiry({ validUntil: '2026-12-01' }, '2026-12-03'), 'expired');
  assert.equal(docExpiry({ validUntil: '2027-01-31' }, '2026-12-03'), 'expiring');
  assert.equal(docExpiry({ validUntil: '2027-03-01' }, '2026-12-03'), 'valid');
  assert.equal(docExpiry({}, '2026-12-03'), null);
  const repo = createRepo();
  repo.put('meta', { id: 'schemaVersion', value: 13 });
  repo.put('documents', { id: 'a', ownerType: 'position', ownerId: 'p', kind: 'report', name: 'Report 2024.pdf', dataUrl: PDF, createdAt: '2024-01-01' });
  repo.put('documents', { id: 'b', ownerType: 'workOrder', ownerId: 'w', kind: 'photo', name: 'p.jpg', dataUrl: 'data:image/jpeg;base64,AAAA', createdAt: '2024-01-01' });
  repo.put('documents', { id: 'c', ownerType: 'position', ownerId: 'p', kind: 'contract', name: 'C.pdf', dataUrl: PDF, createdAt: '2024-01-01' });
  assert.deepEqual(migrate(repo), [14, 15, 16]);
  const a = repo.get('documents', 'a');
  assert.deepEqual([a.kind, a.title, a.version, a.current, a.seriesId], ['maintenance_report', 'Report 2024', 1, true, 'a']);
  assert.equal(repo.get('documents', 'b').mime, 'image/jpeg');
  assert.deepEqual(repo.get('documents', 'c').roles, ['admin', 'management']);
  assert.deepEqual(normaliseDoc(a), a, 'idempotent');
});
