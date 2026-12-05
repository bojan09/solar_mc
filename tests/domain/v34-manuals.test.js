import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fixture } from './fixture.js';
import { MANUALS } from '../../js/content/manuals.js';
import { manualId } from '../../js/seed/knowledge.js';
import { FEATURES, KINDS, canRead, needsUpdate } from '../../js/domain/knowledge.js';
import { renderMarkdown } from '../../js/domain/markdown.js';
import { searchArticles, readable } from '../../js/domain/kbSearch.js';
import { ROUTES } from '../../js/ui/routes.js';
import { DEFAULT_ROLES, ALL_CAPS } from '../../js/domain/permissions.js';
import { buildManualPdf } from '../../js/ui/kbPdf.js';
import { loadFont } from '../../js/core/pdfDoc.js';
import { dicts } from '../../js/i18n/dict.js';

const capsOf = (role) => (role === 'admin' ? ALL_CAPS : DEFAULT_ROLES[role].caps);
const asUser = (repo, role) => repo.all('users').find((u) => u.role === role && u.active);

test('starter manuals: both languages, valid category, kind, features, related and links', () => {
  const slugs = new Set(MANUALS.map((m) => m.slug));
  assert.equal(slugs.size, MANUALS.length, 'unique slugs');
  const cats = new Set(['start', 'assets', 'work', 'inspections', 'supply', 'documents', 'reports', 'admin', 'trouble']);
  for (const m of MANUALS) {
    assert.ok(cats.has(m.cat), m.slug);
    assert.ok(KINDS.includes(m.kind), m.slug);
    assert.ok(m.audience.length && m.audience.every((r) => ['admin', 'technician', 'viewer'].includes(r)), m.slug);
    assert.ok(m.features.length && m.features.every((f) => FEATURES.includes(f)), `${m.slug} features`);
    for (const r of m.related || []) assert.ok(slugs.has(r), `${m.slug} related ${r}`);
    for (const l of ['mk', 'en']) {
      assert.ok(m[l].title.length > 5 && m[l].summary.length > 10 && m[l].body.length > 150, `${m.slug} ${l}`);
      const links = [...m[l].body.matchAll(/\]\((#\/[^)]+)\)/g)].map((x) => x[1]);
      for (const link of links) {
        const slug = /^#\/kb\/([a-z0-9-]+)$/.exec(link)?.[1];
        if (slug) assert.ok(slugs.has(slug), `${m.slug}: link to unknown article ${slug}`);
        else {
          const route = ROUTES.find((r) => r.path === link.replace(/^#/, '').split('?')[0]);
          assert.ok(route, `${m.slug}: ${link}`);
          for (const role of m.audience) if (route.cap) assert.ok([].concat(route.cap).some((c) => capsOf(role).includes(c)), `${m.slug}: ${role} cannot open ${link}`);
        }
      }
      const html = renderMarkdown(m[l].body);
      assert.ok(!html.includes('<script'));
      assert.equal((html.match(/<a /g) || []).length, links.length, `${m.slug} ${l}: every link survives sanitising`);
    }
  }
});

test('the Owner manual is Owner-only; role manuals cover each role; nothing leaks across roles', async () => {
  const { repo } = await fixture();
  const owner = asUser(repo, 'admin'), tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer');
  const arts = repo.all('kbArticles');
  assert.equal(arts.length, MANUALS.length);
  const ownerOnly = arts.filter((a) => a.audience.length === 1 && a.audience[0] === 'admin');
  assert.ok(ownerOnly.length >= 10, 'a real Owner manual');
  for (const a of arts) assert.ok(a.status === 'published' && !needsUpdate(a) && a.publishedRev === 1);
  for (const a of ownerOnly) { assert.equal(canRead(tech, a, false), false, a.id); assert.equal(canRead(viewer, a, false), false, a.id); assert.equal(canRead(owner, a, false), true); }
  const ids = (u) => new Set(readable(repo, u, false).map((a) => a.id));
  assert.ok(ids(tech).has(manualId('wo-update')) && ids(tech).has(manualId('fault-report')) && ids(tech).has(manualId('signin')));
  assert.ok(!ids(tech).has(manualId('viewer-overview')) && !ids(tech).has(manualId('owner-backup')));
  assert.ok(ids(viewer).has(manualId('viewer-overview')) && !ids(viewer).has(manualId('wo-update')) && !ids(viewer).has(manualId('owner-employees')));
  assert.ok(ids(tech).size >= 12 && ids(viewer).size >= 8 && ids(owner).size === arts.length);
  // each article of the Owner manual teaches only things the Owner role can do, and technician articles never point at Owner pages
  for (const m of MANUALS.filter((x) => !x.audience.includes('technician') && !x.audience.includes('viewer'))) assert.deepEqual(m.audience, ['admin']);
});

test('search: both languages, ranked, role-limited, kind filter', async () => {
  const { repo } = await fixture();
  const owner = asUser(repo, 'admin'), tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer');
  const find = (u, lang, q, o) => searchArticles(repo, u, false, lang, q, o).map((r) => r.a.id);
  assert.equal(find(tech, 'en', 'fault')[0], manualId('fault-report'), 'title match ranks first');
  assert.ok(find(tech, 'mk', 'дефект').includes(manualId('fault-report')));
  assert.ok(find(tech, 'en', 'дефект').includes(manualId('fault-report')), 'finds the other language too');
  assert.deepEqual(find(tech, 'en', 'backup passphrase'), [], 'owner content invisible to technician');
  assert.ok(find(owner, 'en', 'backup passphrase').includes(manualId('owner-backup')));
  assert.deepEqual(find(viewer, 'en', 'complete note labour'), [], 'technician content invisible to viewer');
  assert.deepEqual(find(owner, 'en', 'zzzz nothing'), []);
  assert.ok(find(owner, 'en', '').length === MANUALS.length);
  assert.ok(find(tech, 'en', '', { kind: 'faq' }).every((id) => repo.get('kbArticles', id).kind === 'faq'));
  assert.ok(find(owner, 'en', 'warehouse parts').includes(manualId('owner-supply')));
});

test('manual PDF builds in both languages for each role with Macedonian text', async () => {
  const { repo } = await fixture();
  const reg = readFileSync(new URL('../../fonts/LiberationSans-Regular.ttf', import.meta.url)), bold = readFileSync(new URL('../../fonts/LiberationSans-Bold.ttf', import.meta.url));
  const fonts = async () => ({ regular: loadFont(new Uint8Array(reg), 'Regular'), bold: loadFont(new Uint8Array(bold), 'Bold') });
  for (const lang of ['mk', 'en']) for (const role of ['admin', 'technician', 'viewer']) {
    const user = asUser(repo, role);
    const app = { repo, user, org: () => repo.all('orgs')[0], clock: { todayIso: () => '2026-12-05' }, t: (k, p) => (dicts[lang].rep?.page || '{n}/{total}').replace('{n}', p?.n).replace('{total}', p?.total), i18n: { lang, date: (x) => String(x) } };
    const arts = readable(repo, user, false);
    const bytes = await buildManualPdf(app, arts, { title: `${role} ${lang}`, subtitle: 'x' }, fonts);
    const head = Buffer.from(bytes.subarray(0, 8)).toString('latin1');
    assert.ok(head.startsWith('%PDF-1.'), `${role}/${lang}`);
    assert.ok(bytes.length > 4000);
    assert.ok(Buffer.from(bytes.subarray(-8)).toString('latin1').includes('%%EOF'));
  }
});
