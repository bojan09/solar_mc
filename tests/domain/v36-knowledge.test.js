import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { dicts } from '../../js/i18n/dict.js';
import { renderMarkdown, plainText } from '../../js/domain/markdown.js';
import { FEATURES, FEATURE_VERSIONS, needsUpdate, staleFeatures, canRead, localized, revisionsOf, publishedRevision, normAudience } from '../../js/domain/knowledge.js';
import { ALL_CAPS, DEFAULT_ROLES, can } from '../../js/domain/permissions.js';
import { migrate } from '../../js/store/migrations.js';
import { createRepo } from '../../js/store/repo.js';

const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const PNG = `data:image/png;base64,${Buffer.from('x'.repeat(40)).toString('base64')}`;
const content = (t = 'Наслов', b = 'Текст') => ({ mk: { title: t, summary: 's', body: b }, en: { title: 'Title', summary: '', body: 'Body' } });
async function setup() {
  const f = await fixture();
  const create = (over = {}) => f.d.dispatch('kb.create', { categoryId: 'kbc_start', kind: 'guide', audience: ['admin', 'technician', 'viewer'], tags: [' Inverter ', 'inverter', 'Fault'], features: ['workOrders'], content: content(), ...over }, f.admin);
  return { ...f, create };
}

test('markdown: escapes everything, allows only safe links and own images', () => {
  const html = renderMarkdown('## T\n\n<script>alert(1)</script> **b** *i* `c`\n\n- a\n- b\n\n1. one\n2. two\n\n> note\n\n[ok](#/work-orders) [ext](https://example.com/a?b=1&c=2) [bad](javascript:alert(1)) ![x](img:abc) ![y](img:nope)', { image: (id) => (id === 'abc' ? 'data:image/png;base64,AAAA' : null) });
  assert.ok(!html.includes('<script'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('<h2>T</h2>') && html.includes('<ul>') && html.includes('<ol>') && html.includes('<blockquote>'));
  assert.ok(html.includes('href="#/work-orders"') && html.includes('rel="noopener noreferrer"'));
  assert.ok(!html.includes('javascript:'), 'unsafe link becomes plain text');
  assert.equal((html.match(/<img /g) || []).length, 1, 'unknown image dropped');
  assert.ok(!renderMarkdown('![a](img:z)', { image: () => 'data:text/html;base64,AAAA' }).includes('<img'), 'only png, jpeg, webp data URLs');
  assert.ok(!renderMarkdown('![a" onerror="x](img:z)', { image: () => 'data:image/png;base64,AAAA' }).includes('onerror="x'));
  assert.equal(plainText('## Hi **there** [a](#/x)'), 'Hi there a');
});

test('lifecycle: draft, publish, edit makes a new draft, republish, unpublish, restore; published revisions are immutable', async () => {
  const { d, repo, admin, create } = await setup();
  const c = create();
  assert.equal(c.ok, true, c.error);
  const id = c.result.id;
  let a = repo.get('kbArticles', id);
  assert.deepEqual([a.status, a.draftRev, a.publishedRev, a.tags], ['draft', 1, null, ['inverter', 'fault']]);
  assert.equal(d.dispatch('kb.publish', { articleId: id }, admin).result.rev, 1);
  a = repo.get('kbArticles', id);
  assert.deepEqual([a.status, a.draftRev, a.publishedRev], ['published', null, 1]);
  const v1 = repo.get('kbRevisions', 'kbr_' + id + '_1');
  assert.ok(v1.publishedAt);
  // editing a published article creates draft v2 and leaves v1 exactly as published
  assert.equal(d.dispatch('kb.save', { articleId: id, content: { mk: { title: 'Нов', body: 'Нов текст' } } }, admin).result.draftRev, 2);
  assert.deepEqual(repo.get('kbRevisions', `kbr_${id}_1`).content.mk.title, 'Наслов');
  assert.equal(publishedRevision(repo, repo.get('kbArticles', id)).n, 1, 'readers still see v1');
  assert.equal(d.dispatch('kb.save', { articleId: id, content: { mk: { body: 'Уште' } } }, admin).result.draftRev, 2, 'the draft is edited in place');
  assert.equal(d.dispatch('kb.restore', { articleId: id, rev: 1 }, admin).error, 'draft_exists');
  assert.equal(d.dispatch('kb.discardDraft', { articleId: id }, admin).ok, true);
  assert.equal(repo.get('kbRevisions', `kbr_${id}_2`), null);
  assert.equal(d.dispatch('kb.restore', { articleId: id, rev: 1 }, admin).result.draftRev, 3);
  assert.equal(d.dispatch('kb.publish', { articleId: id }, admin).result.rev, 3);
  assert.deepEqual(revisionsOf(repo, id).map((r) => r.n), [3, 1]);
  assert.equal(d.dispatch('kb.unpublish', { articleId: id }, admin).ok, true);
  assert.equal(repo.get('kbArticles', id).status, 'unpublished');
  assert.equal(d.dispatch('kb.unpublish', { articleId: id }, admin).error, 'not_published');
  assert.equal(d.dispatch('kb.publish', { articleId: id }, admin).result.rev, 3, 'republish without a draft');
  assert.equal(d.dispatch('kb.remove', { articleId: id }, admin).error, 'was_published');
  const never = create().result.id;
  assert.equal(d.dispatch('kb.discardDraft', { articleId: never }, admin).error, 'use_delete');
  assert.equal(d.dispatch('kb.remove', { articleId: never }, admin).ok, true);
  assert.equal(repo.get('kbArticles', never), null);
  assert.equal(repo.where('kbRevisions', (r) => r.articleId === never).length, 0);
});

test('publishing needs the default language; translations optional with a visible fallback; validation', async () => {
  const { d, repo, admin, create } = await setup();
  assert.equal(create({ content: { en: { title: 'Only English', body: 'x' } } }).ok, true);
  const id = create({ content: { en: { title: 'Only English', body: 'x' } } }).result.id;
  assert.equal(d.dispatch('kb.publish', { articleId: id }, admin).error, 'default_language_required');
  assert.equal(create({ content: {} }).error, 'title_required');
  assert.equal(create({ categoryId: 'nope' }).error, 'not_found');
  assert.equal(create({ kind: 'novel' }).error, 'invalid_kind');
  assert.equal(create({ audience: [] }).error, 'invalid_role');
  assert.equal(create({ audience: ['boss'] }).error, 'invalid_role');
  assert.equal(create({ features: ['nope'] }).error, 'invalid_feature');
  assert.equal(create({ content: { mk: { title: 'x', body: 'y'.repeat(70000) } } }).error, 'too_long');
  const mkOnly = create({ content: { mk: { title: 'Само МК', body: 'т' } } }).result.id;
  d.dispatch('kb.publish', { articleId: mkOnly }, admin);
  const l = localized(publishedRevision(repo, repo.get('kbArticles', mkOnly)), 'en');
  assert.deepEqual([l.title, l.fallback, l.lang], ['Само МК', true, 'mk']);
  assert.deepEqual(normAudience(['admin', 'technician']), ['technician']);
});

test('reading rules: only published articles for the audience; the Owner-only article stays hidden; drafts never leak', async () => {
  const { d, repo, admin, emp, create } = await setup();
  const viewer = repo.get('users', 'usr_v1');
  const pub = create().result.id; d.dispatch('kb.publish', { articleId: pub }, admin);
  const ownerOnly = create({ audience: ['admin'] }).result.id; d.dispatch('kb.publish', { articleId: ownerOnly }, admin);
  const draft = create().result.id;
  const a = (id) => repo.get('kbArticles', id);
  for (const u of [emp, viewer]) {
    assert.equal(canRead(u, a(pub), false), true);
    assert.equal(canRead(u, a(ownerOnly), false), false);
    assert.equal(canRead(u, a(draft), false), false);
  }
  assert.equal(canRead(admin, a(ownerOnly), true), true);
  d.dispatch('kb.unpublish', { articleId: pub }, admin);
  assert.equal(canRead(emp, a(pub), false), false);
});

test('Owner only: technician, viewer and a per-person override cannot manage documentation', async () => {
  const { d, repo, admin, emp, create } = await setup();
  const viewer = repo.get('users', 'usr_v1');
  const id = create().result.id;
  const calls = [['kb.create', { categoryId: 'kbc_start', kind: 'guide', audience: ['admin'], content: content() }], ['kb.save', { articleId: id, content: content() }], ['kb.publish', { articleId: id }], ['kb.unpublish', { articleId: id }], ['kb.restore', { articleId: id, rev: 1 }], ['kb.discardDraft', { articleId: id }], ['kb.remove', { articleId: id }], ['kb.reviewed', { articleId: id }], ['kb.imageAdd', { articleId: id, name: 'a.png', dataUrl: PNG }], ['kb.imageRemove', { imageId: 'x' }], ['kb.categorySave', { name: { mk: 'а', en: 'a' }, audience: ['admin'] }], ['kb.categoryDelete', { id: 'kbc_start' }]];
  for (const u of [emp, viewer]) for (const [n, p] of calls) assert.equal(d.dispatch(n, p, u).error, 'forbidden', `${u.role} ${n}`);
  assert.equal(can({ ...emp, permOverrides: { manageKnowledge: true } }, 'manageKnowledge', {}), false, 'not delegable');
  assert.ok(ALL_CAPS.includes('manageKnowledge') && !DEFAULT_ROLES.technician.caps.includes('manageKnowledge'));
  for (const [n] of calls) assert.ok(d.dispatch(n, {}, admin).error !== 'forbidden', `${n}: the Owner is allowed (fails on payload, not permission)`);
});

test('"may need updating": a feature version bump flags articles; publish or review clears it', async () => {
  const { d, repo, admin, create } = await setup();
  const id = create({ features: ['workOrders', 'equipment'] }).result.id;
  d.dispatch('kb.publish', { articleId: id }, admin);
  assert.equal(needsUpdate(repo.get('kbArticles', id)), false);
  FEATURE_VERSIONS.workOrders += 1;
  try {
    assert.deepEqual(staleFeatures(repo.get('kbArticles', id)), ['workOrders']);
    assert.equal(needsUpdate(repo.get('kbArticles', id)), true);
    assert.equal(d.dispatch('kb.reviewed', { articleId: id }, admin).ok, true);
    assert.equal(needsUpdate(repo.get('kbArticles', id)), false);
    FEATURE_VERSIONS.equipment += 1;
    assert.equal(needsUpdate(repo.get('kbArticles', id)), true);
    d.dispatch('kb.save', { articleId: id, content: { mk: { body: 'нов' } } }, admin);
    d.dispatch('kb.publish', { articleId: id }, admin);
    assert.equal(needsUpdate(repo.get('kbArticles', id)), false, 'publishing is a review');
  } finally { FEATURE_VERSIONS.workOrders -= 1; FEATURE_VERSIONS.equipment -= 1; }
});

test('images: type, size and ownership; removed with the article; tags normalised', async () => {
  const { d, repo, admin, create } = await setup();
  const id = create().result.id;
  assert.equal(d.dispatch('kb.imageAdd', { articleId: id, name: 'x.gif', dataUrl: 'data:image/gif;base64,AAAA' }, admin).error, 'invalid_doc');
  assert.equal(d.dispatch('kb.imageAdd', { articleId: id, name: 'x.svg', dataUrl: 'data:image/svg+xml;base64,AAAA' }, admin).error, 'invalid_doc');
  assert.equal(d.dispatch('kb.imageAdd', { articleId: id, name: 'big.png', dataUrl: `data:image/png;base64,${'A'.repeat(2_100_000)}` }, admin).error, 'file_too_large');
  assert.equal(d.dispatch('kb.imageAdd', { articleId: 'nope', name: 'x.png', dataUrl: PNG }, admin).error, 'not_found');
  const img = d.dispatch('kb.imageAdd', { articleId: id, name: 'x.png', dataUrl: PNG }, admin).result.id;
  assert.equal(repo.get('kbImages', img).articleId, id);
  d.dispatch('kb.remove', { articleId: id }, admin);
  assert.equal(repo.get('kbImages', img), null);
});

test('categories: seeded, renamable, deletable only when empty; i18n complete for features, kinds and audit keys', async () => {
  const { d, repo, admin, create } = await setup();
  assert.equal(repo.all('kbCategories').length, 9);
  create();
  assert.equal(d.dispatch('kb.categoryDelete', { id: 'kbc_start' }, admin).error, 'category_in_use');
  const n = d.dispatch('kb.categorySave', { name: { mk: 'Нова', en: 'New' }, audience: ['admin', 'viewer'] }, admin).result.id;
  assert.equal(d.dispatch('kb.categorySave', { id: n, name: { mk: '', en: 'x' }, audience: ['admin'] }, admin).error, 'title_required');
  assert.equal(d.dispatch('kb.categoryDelete', { id: n }, admin).ok, true);
  for (const l of ['en', 'mk']) {
    for (const f of FEATURES) assert.ok(get(dicts[l], `kb.feature.${f}`), `${l} feature ${f}`);
    for (const k of ['manual', 'guide', 'faq', 'troubleshooting']) assert.ok(get(dicts[l], `kb.kinds.${k}`));
    for (const k of ['categorySave', 'categoryDelete', 'create', 'save', 'publish', 'unpublish', 'restore', 'discard', 'delete', 'reviewed', 'imageAdd', 'imageRemove']) assert.ok(get(dicts[l], `audit.kb.${k}`), `${l} audit.kb.${k}`);
    for (const k of ['category_in_use', 'nothing_to_publish', 'default_language_required', 'draft_exists', 'no_draft', 'use_delete', 'was_published', 'not_published', 'invalid_feature']) assert.ok(get(dicts[l], `err.${k}`), `${l} err.${k}`);
  }
});

test('migration v23: categories and the capability appear on an older store, idempotently; the technician never gets it', () => {
  const repo = createRepo();
  repo.put('meta', { id: 'schemaVersion', value: 22 });
  repo.put('orgs', { id: 'o', settings: { roles: { admin: { caps: ['view'] }, technician: { caps: ['view', 'manageKnowledge'] } } } });
  assert.deepEqual(migrate(repo), [23, 24, 25, 26, 27, 28, 29, 30, 31]);
  const roles = repo.get('orgs', 'o').settings.roles;
  assert.ok(roles.admin.caps.includes('manageKnowledge'));
  assert.ok(!roles.technician.caps.includes('manageKnowledge'));
  assert.equal(repo.all('kbCategories').length, 9);
  assert.deepEqual(migrate(repo), []);
});
