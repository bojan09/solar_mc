import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { docsOf } from '../../js/domain/documents.js';
import { createI18n } from '../../js/i18n/index.js';
import { dicts } from '../../js/i18n/dict.js';

const PDF = `data:application/pdf;base64,${btoa('%PDF-1.4 test')}`;

test('upload: owner, kind, type and size checks; photos follow uploadPhotos, other kinds uploadDocs', async () => {
  const f = await fixture();
  const { d, admin, emp, repo, inv } = f;
  const site = repo.all('positions').find((p) => p.kind === 'site');
  const base = { ownerType: 'position', ownerId: site.id, kind: 'datasheet', name: 'Datasheet.pdf', dataUrl: PDF };
  assert.equal(d.dispatch('doc.upload', { ...base, ownerId: 'nope' }, admin).error, 'not_found');
  assert.equal(d.dispatch('doc.upload', { ...base, kind: 'video' }, admin).error, 'invalid_kind');
  assert.equal(d.dispatch('doc.upload', { ...base, dataUrl: 'data:text/html;base64,PGI+' }, admin).error, 'invalid_doc');
  assert.equal(d.dispatch('doc.upload', { ...base, dataUrl: `data:application/pdf;base64,${'A'.repeat(7_100_000)}` }, admin).error, 'file_too_large');
  assert.equal(d.dispatch('doc.upload', base, repo.get('users', 'usr_v1')).error, 'forbidden', 'viewers cannot upload');
  assert.equal(d.dispatch('doc.upload', base, emp).error, 'forbidden', 'technicians do not add library documents');
  const photo = d.dispatch('doc.upload', { ...base, ownerId: inv.id, kind: 'photo', name: 'p.jpg', dataUrl: 'data:image/jpeg;base64,/9j/' }, emp);
  assert.equal(photo.ok, true, 'uploadPhotos is on for employees');
  const r = d.dispatch('doc.upload', base, admin);
  const doc = repo.get('documents', r.result.id);
  assert.equal(doc.mime, 'application/pdf');
  assert.equal(doc.siteId, site.id);
  assert.ok(docsOf(repo, 'position', site.id).some((x) => x.id === doc.id));
  assert.equal(repo.all('audit').at(-1).summary.key, 'audit.doc.upload');
});

test('remove is admin-only and deletes the record; the audit entry stays', async () => {
  const f = await fixture();
  const { d, admin, emp, repo } = f;
  const doc = repo.all('documents')[0];
  assert.equal(d.dispatch('doc.remove', { docId: doc.id }, emp).error, 'forbidden');
  assert.equal(d.dispatch('doc.remove', { docId: doc.id }, admin).ok, true);
  assert.equal(repo.get('documents', doc.id), null);
  assert.ok(repo.all('audit').some((a) => a.summary.key === 'audit.doc.remove' && a.entityId === doc.ownerId));
});

test('seed: three placeholder PDFs per site, each a valid PDF', async () => {
  const f = await fixture();
  const sites = f.repo.all('positions').filter((p) => p.kind === 'site');
  for (const s of sites) {
    const docs = docsOf(f.repo, 'position', s.id).filter((d) => d.mime === 'application/pdf');
    assert.equal(docs.length, 3, s.code);
    for (const x of docs) assert.match(atob(x.dataUrl.split(',')[1]), /^%PDF-1\.4[\s\S]*%%EOF\n$/);
  }
});

test('macedonian formats are explicit, not browser-dependent', () => {
  const i = createI18n(dicts, 'mk');
  assert.equal(i.money(69700), '69.700 ден.');
  assert.equal(i.num(1234.5), '1.234,5');
  assert.equal(i.date('2025-06-04T15:00:00Z'), '04.06.2025');
  assert.equal(i.dateTime('2025-06-04T15:00:00Z'), '04.06.2025 17:00');
  assert.equal(i.money(12.5, 'EUR'), '12,50 €');
});
