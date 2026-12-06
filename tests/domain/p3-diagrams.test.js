import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { createRepo } from '../../js/store/repo.js';
import { migrate } from '../../js/store/migrations.js';
import * as H from '../../js/domain/hierarchy.js';
import { stations } from '../../js/domain/stations.js';
import { viewMode, markable, referencable, markerInfo, diagramsMarking, resolveTarget, MAX_MARKERS } from '../../js/domain/diagrams.js';
import { seriesOf } from '../../js/domain/documents.js';
import { checkIntegrity, critical } from '../../js/domain/integrity.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.4 test').toString('base64')}`;
const DXF = `data:application/dxf;base64,${Buffer.from('0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n0\n20\n0\n11\n10\n21\n10\n0\nENDSEC\n0\nEOF\n').toString('base64')}`;
const site = (repo) => repo.all('positions').find((p) => p.kind === 'site' && p.code === 'SK01');
const station = (repo) => stations(repo).find((p) => p.code === 'SK01-TR1');
const upload = (f, name, dataUrl, kind = 'electrical_diagram', extra = {}) => {
  const r = f.d.dispatch('doc.upload', { ownerType: 'position', ownerId: site(f.repo).id, kind, name, dataUrl, ...extra }, f.admin);
  assert.equal(r.ok, true, r.error);
  return r.result.id;
};
const viewer = (repo) => repo.get('users', 'usr_v1');

test('view modes: images and DXF take positioned markers; PDFs take references only', () => {
  assert.equal(viewMode({ mime: 'image/png', name: 'a.png' }), 'image');
  assert.equal(viewMode({ mime: 'application/octet-stream', name: 'plan.DXF' }), 'dxf');
  assert.equal(viewMode({ mime: 'application/pdf', name: 'a.pdf' }), 'pdf');
  assert.equal(viewMode({ mime: 'text/plain', name: 'a.txt' }), null);
  const png = { kind: 'single_line', mime: 'image/png', name: 'a.png' };
  assert.equal(markable(png), true);
  assert.equal(markable({ ...png, mime: 'application/pdf', name: 'a.pdf' }), false);
  assert.equal(referencable({ ...png, mime: 'application/pdf', name: 'a.pdf' }), true);
  assert.equal(referencable({ ...png, kind: 'manual' }), false, 'only diagram kinds');
});

test('markers: add, move, edit, remove; each references a real record and is audited', async () => {
  const f = await fixture();
  const { d, repo, admin, emp } = f;
  const doc = upload(f, 'SK01 single line.png', PNG, 'single_line');
  const st = station(repo);
  const inv = repo.all('positions').find((p) => p.kind === 'inverter' && p.code.startsWith('SK01'));
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: doc, x: 0.5, y: 0.5, targetType: 'position', targetId: st.id }, viewer(repo)).error, 'forbidden');
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: doc, x: 1.2, y: 0.5, targetType: 'position', targetId: st.id }, admin).error, 'invalid_point');
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: doc, x: 0.5, y: 0.5, targetType: 'position', targetId: 'nope' }, admin).error, 'not_found');
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: doc, x: 0.5, y: 0.5, targetType: 'workOrder', targetId: st.id }, admin).error, 'invalid_field');
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: 'nope', x: 0.5, y: 0.5, targetType: 'position', targetId: st.id }, admin).error, 'not_found');
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: doc, x: 0.25, y: 0.4, targetType: 'position', targetId: st.id, label: 'TR1' }, emp).error, 'forbidden', 'technicians do not mark equipment');
  const a = d.dispatch('doc.hotspotAdd', { docId: doc, x: 0.25, y: 0.4, targetType: 'position', targetId: st.id, label: 'TR1' }, admin);
  assert.equal(a.ok, true);
  const b = d.dispatch('doc.hotspotAdd', { docId: doc, x: 0.75, y: 0.4, targetType: 'position', targetId: inv.id }, admin);
  assert.equal(b.ok, true, b.error);
  assert.equal(repo.get('documents', doc).hotspots.length, 2);
  assert.equal(d.dispatch('doc.hotspotUpdate', { docId: doc, markerId: a.result.id, changes: { x: 0.3, y: 0.45, label: 'Transformer 1' } }, admin).ok, true);
  const m = repo.get('documents', doc).hotspots.find((h) => h.id === a.result.id);
  assert.deepEqual([m.x, m.y, m.label], [0.3, 0.45, 'Transformer 1']);
  assert.equal(d.dispatch('doc.hotspotUpdate', { docId: doc, markerId: a.result.id, changes: { x: 9 } }, admin).error, 'invalid_point');
  assert.equal(d.dispatch('doc.hotspotUpdate', { docId: doc, markerId: a.result.id, changes: { color: 'red' } }, admin).error, 'invalid_field');
  assert.equal(d.dispatch('doc.hotspotUpdate', { docId: doc, markerId: 'nope', changes: { x: 0.1 } }, admin).error, 'not_found');
  assert.equal(d.dispatch('doc.hotspotRemove', { docId: doc, markerId: b.result.id }, viewer(repo)).error, 'forbidden');
  assert.equal(d.dispatch('doc.hotspotRemove', { docId: doc, markerId: b.result.id }, admin).ok, true);
  assert.equal(repo.get('documents', doc).hotspots.length, 1);
  const keys = repo.all('audit').filter((x) => x.action.startsWith('doc.hotspot')).map((x) => x.summary.key);
  assert.deepEqual([...new Set(keys)].sort(), ['audit.doc.markerAdd', 'audit.doc.markerRemove', 'audit.doc.markerUpdate']);
  assert.deepEqual(critical(checkIntegrity(repo)).slice(0, 3), []);
});

test('marker info: identification, status, open work orders and faults come from live records; stations open their own page', async () => {
  const f = await fixture();
  const { d, repo, admin, emp } = f;
  const doc = upload(f, 'layout.png', PNG, 'layout');
  const st = station(repo);
  const hs = d.dispatch('doc.hotspotAdd', { docId: doc, x: 0.5, y: 0.5, targetType: 'position', targetId: st.id }, admin).result.id;
  const marker = () => repo.get('documents', doc).hotspots.find((h) => h.id === hs);
  let i = markerInfo(repo, marker(), '2026-12-03');
  assert.equal(i.missing, false);
  assert.equal(i.station, true);
  assert.equal(i.href, `#/stations/${st.id}`);
  assert.equal(i.code, 'SK01-TR1');
  const before = i.openWos.length;
  const wo = d.dispatch('wo.create', { positionId: st.id, title: 'Oil sample', description: 'Annual', type: 'preventive' }, emp);
  assert.equal(wo.ok, true, wo.error);
  const flt = d.dispatch('fault.report', { positionId: st.id, title: 'Oil level low', description: 'x', category: 'mechanical', severity: 'minor' }, emp);
  assert.equal(flt.ok, true, flt.error);
  i = markerInfo(repo, marker(), '2026-12-03');
  assert.equal(i.openWos.length, before + 1);
  assert.ok(i.openFaults.some((x) => x.id === flt.result.id));
  // A unit marker resolves to its current position and its unit page.
  const eq = H.currentEquipment(repo, st.id);
  const u = markerInfo(repo, { id: 'x', targetType: 'equipment', targetId: eq.id }, '2026-12-03');
  assert.equal(u.href, `#/units/${eq.id}`);
  assert.equal(u.serial, eq.serial);
  assert.equal(markerInfo(repo, { id: 'y', targetType: 'position', targetId: 'gone' }, '2026-12-03').missing, true);
  assert.deepEqual(resolveTarget(repo, 'sk01-tr1'), { targetType: 'position', targetId: st.id });
  assert.deepEqual(resolveTarget(repo, eq.assetCode.toLowerCase()), { targetType: 'equipment', targetId: eq.id });
  assert.equal(resolveTarget(repo, 'nothing-here'), null);
});

test('versions: a new version starts with carried copies; old versions keep their own markers; only the current version is editable', async () => {
  const f = await fixture();
  const { d, repo, admin } = f;
  const doc = upload(f, 'sld.png', PNG, 'single_line');
  const st = station(repo);
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: doc, x: 0.2, y: 0.2, targetType: 'position', targetId: st.id }, admin).ok, true);
  const v2 = d.dispatch('doc.newVersion', { docId: doc, name: 'sld-b.png', dataUrl: PNG, revision: 'B' }, admin);
  assert.equal(v2.ok, true, v2.error);
  const [cur, old] = seriesOf(repo, repo.get('documents', doc));
  assert.equal(cur.version, 2);
  assert.deepEqual([cur.hotspots.length, cur.hotspots[0].carried], [1, true]);
  assert.deepEqual([old.hotspots.length, old.hotspots[0].carried], [1, false], 'the earlier version is untouched');
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: old.id, x: 0.4, y: 0.4, targetType: 'position', targetId: st.id }, admin).error, 'not_current');
  const keep = d.dispatch('doc.hotspotUpdate', { docId: cur.id, markerId: cur.hotspots[0].id, changes: { x: 0.22 } }, admin);
  assert.equal(keep.ok, true);
  assert.equal(repo.get('documents', cur.id).hotspots[0].carried, false, 'editing confirms a carried marker');
});

test('formats: DXF takes markers, PDF takes references without a position, other kinds and files are refused', async () => {
  const f = await fixture();
  const { d, repo, admin } = f;
  const st = station(repo);
  const dxf = upload(f, 'plan.dxf', DXF, 'drawing');
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: dxf, x: 0.5, y: 0.5, targetType: 'position', targetId: st.id }, admin).ok, true);
  const pdf = upload(f, 'sld.pdf', PDF, 'single_line');
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: pdf, targetType: 'position', targetId: st.id }, admin).ok, true, 'reference without coordinates');
  const ref = repo.get('documents', pdf).hotspots[0];
  assert.deepEqual([ref.x, ref.y], [null, null]);
  assert.equal(d.dispatch('doc.hotspotUpdate', { docId: pdf, markerId: ref.id, changes: { x: 0.5, y: 0.5 } }, admin).error, 'invalid_point');
  const manual = upload(f, 'manual.pdf', PDF, 'manual');
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: manual, x: 0.5, y: 0.5, targetType: 'position', targetId: st.id }, admin).error, 'not_viewable');
});

test('limits: at most the maximum number of markers per version', async () => {
  const f = await fixture();
  const { d, repo, admin } = f;
  const st = station(repo);
  const doc = upload(f, 'big.png', PNG, 'layout');
  repo.put('documents', { ...repo.get('documents', doc), hotspots: Array.from({ length: MAX_MARKERS }, (_, i) => ({ id: `h${i}`, x: 0.1, y: 0.1, label: '', targetType: 'position', targetId: st.id, note: '', carried: false })) });
  assert.equal(d.dispatch('doc.hotspotAdd', { docId: doc, x: 0.5, y: 0.5, targetType: 'position', targetId: st.id }, admin).error, 'too_many_markers');
});

test('reverse view: diagrams that mark a station or unit; restricted documents stay hidden', async () => {
  const f = await fixture();
  const { d, repo, admin, emp } = f;
  const st = station(repo);
  const doc = upload(f, 'tr1.png', PNG, 'electrical_diagram');
  d.dispatch('doc.hotspotAdd', { docId: doc, x: 0.5, y: 0.5, targetType: 'position', targetId: st.id }, admin);
  assert.deepEqual(diagramsMarking(repo, 'position', st.id, emp).map((x) => x.doc.id), [doc]);
  d.dispatch('doc.update', { docId: doc, changes: { roles: ['admin'] } }, admin);
  assert.deepEqual(diagramsMarking(repo, 'position', st.id, emp), [], 'owner-only diagrams are not listed for a technician');
  assert.equal(diagramsMarking(repo, 'position', st.id, admin).length, 1);
});

test('migration v19 gives existing documents an empty marker list, idempotently', () => {
  const repo = createRepo();
  repo.put('meta', { id: 'schemaVersion', value: 18 });
  repo.put('documents', { id: 'a', ownerType: 'org', ownerId: 'o', kind: 'layout', name: 'a.png', dataUrl: PNG });
  assert.deepEqual(migrate(repo), [19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  assert.deepEqual(repo.get('documents', 'a').hotspots, []);
  assert.deepEqual(migrate(repo), []);
});
