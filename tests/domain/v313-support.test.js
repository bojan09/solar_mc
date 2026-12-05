import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { dicts } from '../../js/i18n/dict.js';
import { requestsFor, awaitingOwner, feedbackSummary, newsFor, unreadNews, readId, MAX_OPEN_PER_USER } from '../../js/domain/support.js';
import { refreshStarterContent, CONTENT_VERSION } from '../../js/seed/content.js';
import { MANUALS } from '../../js/content/manuals.js';
import { manualId } from '../../js/seed/knowledge.js';

const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const asUser = (repo, role, n = 0) => repo.all('users').filter((u) => u.role === role && u.active)[n];
const mkReq = (d, user, over = {}) => d.dispatch('support.create', { category: 'question', subject: 'How do I attach a photo?', message: 'I cannot find where to attach photos.', ...over }, user);

test('support request: created by anyone, numbered, the Owner is notified, requester sees only their own', async () => {
  const { repo, d, admin } = await fixture();
  const tech = asUser(repo, 'technician'), tech2 = asUser(repo, 'technician', 1), viewer = asUser(repo, 'viewer');
  for (const bad of [{ category: 'x' }, { subject: 'ab' }, { message: 'hi' }, { context: { route: 'javascript:alert(1)' } }, { context: { articleId: 'nope' } }]) assert.ok(mkReq(d, tech, bad).error, JSON.stringify(bad));
  const r = mkReq(d, tech, { context: { route: '#/work-orders/wo_1', articleId: manualId('wo-update') } });
  assert.equal(r.ok, true);
  const rec = repo.get('supportRequests', r.result.id);
  assert.deepEqual([rec.number, rec.status, rec.userId, rec.messages.length, rec.context.route, awaitingOwner(rec)], ['SUP-000001', 'open', tech.id, 1, '/work-orders/wo_1', true]);
  assert.equal(mkReq(d, viewer).result.number, 'SUP-000002');
  assert.ok(repo.all('notifications').some((n) => n.userId === admin.id && n.event === 'support.new' && n.link === `#/support/${rec.id}`));
  assert.deepEqual(requestsFor(repo, tech, false).map((x) => x.id), [rec.id]);
  assert.equal(requestsFor(repo, admin, true).length, 2);
  assert.equal(d.dispatch('support.reply', { requestId: rec.id, text: 'peek' }, tech2).error, 'not_found', 'another employee cannot see or answer it');
  assert.equal(d.dispatch('support.setStatus', { requestId: rec.id, status: 'closed' }, tech2).error, 'not_found');
});

test('thread and status rules: Owner answer moves it on, requester answer reopens, requester may only close, closed is final for replies', async () => {
  const { repo, d, admin } = await fixture();
  const tech = asUser(repo, 'technician');
  const id = mkReq(d, tech).result.id;
  const st = () => repo.get('supportRequests', id).status;
  assert.equal(d.dispatch('support.reply', { requestId: id, text: 'x' }, admin).error, 'message_required');
  assert.equal(d.dispatch('support.reply', { requestId: id, text: 'Open the work order and use the attachments section.' }, admin).result.status, 'in_progress');
  assert.ok(repo.all('notifications').some((n) => n.userId === tech.id && n.event === 'support.reply'));
  assert.equal(awaitingOwner(repo.get('supportRequests', id)), false);
  assert.equal(d.dispatch('support.reply', { requestId: id, text: 'Thanks, but it is greyed out.' }, tech).result.status, 'in_progress');
  assert.equal(awaitingOwner(repo.get('supportRequests', id)), true, 'requester wrote last');
  assert.equal(d.dispatch('support.setStatus', { requestId: id, status: 'resolved' }, tech).error, 'forbidden', 'only the Owner resolves');
  assert.equal(d.dispatch('support.setStatus', { requestId: id, status: 'in_progress' }, admin).error, 'no_change');
  assert.equal(d.dispatch('support.setStatus', { requestId: id, status: 'nope' }, admin).error, 'invalid_field');
  assert.equal(d.dispatch('support.setStatus', { requestId: id, status: 'resolved' }, admin).ok, true);
  assert.ok(repo.get('supportRequests', id).resolvedAt);
  assert.equal(d.dispatch('support.reply', { requestId: id, text: 'It works now, one more question.' }, tech).result.status, 'open', 'requester answering a resolved request reopens it');
  assert.equal(repo.get('supportRequests', id).resolvedAt, null);
  assert.equal(d.dispatch('support.setStatus', { requestId: id, status: 'closed' }, tech).ok, true, 'the requester may close their own request');
  assert.equal(d.dispatch('support.reply', { requestId: id, text: 'late' }, admin).error, 'request_closed');
  assert.equal(d.dispatch('support.setStatus', { requestId: id, status: 'open' }, admin).ok, true, 'the Owner may reopen');
  assert.equal(st(), 'open');
  assert.equal(repo.get('supportRequests', id).messages.length, 4);
});

test('open request limit per person', async () => {
  const { repo, d } = await fixture();
  const tech = asUser(repo, 'technician');
  for (let i = 0; i < MAX_OPEN_PER_USER; i++) assert.equal(mkReq(d, tech).ok, true);
  assert.equal(mkReq(d, tech).error, 'too_many_open');
  assert.equal(mkReq(d, asUser(repo, 'viewer')).ok, true, 'the limit is per person');
});

test('article feedback: only for articles the person can read; one record per person and article; summaries', async () => {
  const { repo, d, admin } = await fixture();
  const tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer');
  const art = manualId('wo-update'), ownerArt = manualId('owner-backup');
  assert.equal(d.dispatch('kb.feedback', { articleId: ownerArt, helpful: true }, tech).error, 'not_found', 'Owner-only content cannot be rated by others');
  assert.equal(d.dispatch('kb.feedback', { articleId: art, helpful: true }, viewer).error, 'not_found', 'nor a technician article by a viewer');
  assert.equal(d.dispatch('kb.feedback', { articleId: art, helpful: 'yes' }, tech).error, 'invalid_field');
  assert.equal(d.dispatch('kb.feedback', { articleId: art, helpful: false, comment: 'Missing the permit steps' }, tech).ok, true);
  assert.deepEqual(feedbackSummary(repo, art), { total: 1, helpful: 0, notHelpful: 1, withComment: 1 });
  assert.equal(d.dispatch('kb.feedback', { articleId: art, helpful: true }, tech).ok, true, 'changing your mind updates the same record');
  assert.deepEqual(feedbackSummary(repo, art), { total: 1, helpful: 1, notHelpful: 0, withComment: 0 });
  assert.equal(d.dispatch('kb.feedback', { articleId: art, helpful: true, comment: 'x'.repeat(900) }, admin).ok, true);
  assert.equal(repo.get('kbFeedback', `fb_${admin.id}_${art}`).comment.length, 500);
  d.dispatch('kb.unpublish', { articleId: art }, admin);
  assert.equal(d.dispatch('kb.feedback', { articleId: art, helpful: true }, tech).error, 'not_found', 'not for unpublished articles');
});

test('announcements and release notes: Owner publishes for an audience; read state per person; expiry; withdraw; notifications', async () => {
  const { repo, d, admin } = await fixture();
  const tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer');
  const today = '2026-12-05';
  assert.deepEqual(newsFor(repo, tech, false, today).map((a) => a.version), ['5.0.0', '4.0.0', '3.0.0', '2.5.0'], 'seeded release notes, pinned first');
  const base = { kind: 'announcement', title: { mk: 'Одржување вечерва', en: 'Maintenance tonight' }, body: { mk: 'Системот е недостапен.', en: 'The system is unavailable.' }, audience: ['technician'] };
  for (const [n, p] of [['news.publish', base], ['news.withdraw', { announcementId: 'x' }]]) for (const u of [tech, viewer]) assert.equal(d.dispatch(n, p, u).error, 'forbidden', `${u.role} ${n}`);
  for (const bad of [{ kind: 'x' }, { title: { mk: '', en: 'x' } }, { audience: [] }, { audience: ['boss'] }, { kind: 'release' }, { kind: 'release', version: '3.1' }, { expiresAt: '2020-01-01' }, { pinned: 'yes' }]) assert.ok(d.dispatch('news.publish', { ...base, ...bad }, admin).error, JSON.stringify(bad));
  const r = d.dispatch('news.publish', base, admin);
  assert.equal(r.ok, true);
  assert.ok(repo.all('notifications').some((n) => n.userId === tech.id && n.event === 'news.published'));
  assert.ok(!repo.all('notifications').some((n) => n.userId === viewer.id && n.event === 'news.published'), 'only the audience is notified');
  assert.ok(newsFor(repo, tech, false, today).some((a) => a.id === r.result.id));
  assert.ok(!newsFor(repo, viewer, false, today).some((a) => a.id === r.result.id), 'a viewer does not see a technician announcement');
  // read state
  assert.equal(unreadNews(repo, tech, today).length, 5);
  assert.equal(d.dispatch('news.read', { announcementId: r.result.id }, viewer).error, 'not_found');
  assert.equal(d.dispatch('news.read', { announcementId: r.result.id }, tech).ok, true);
  assert.equal(d.dispatch('news.read', { announcementId: r.result.id }, tech).noop, true);
  assert.equal(unreadNews(repo, tech, today).length, 4);
  assert.ok(repo.get('announcementReads', readId(tech.id, r.result.id)));
  assert.equal(unreadNews(repo, viewer, today).length, 4, 'read state is per person');
  // expiry and withdraw
  const exp = d.dispatch('news.publish', { ...base, expiresAt: '2026-12-06' }, admin).result.id;
  assert.ok(newsFor(repo, tech, false, '2026-12-06').some((a) => a.id === exp));
  assert.ok(!newsFor(repo, tech, false, '2026-12-07').some((a) => a.id === exp));
  assert.equal(d.dispatch('news.withdraw', { announcementId: r.result.id }, admin).ok, true);
  assert.equal(d.dispatch('news.withdraw', { announcementId: r.result.id }, admin).error, 'no_change');
  assert.ok(!newsFor(repo, tech, false, today).some((a) => a.id === r.result.id));
  assert.equal(newsFor(repo, admin, true, today).filter((a) => a.id === r.result.id).length, 0, 'withdrawn is gone from the reading list');
});

test('starter content refresh: adds what is missing, updates what the Owner never touched, keeps what the Owner changed', async () => {
  const { repo, d, admin } = await fixture();
  const idWo = manualId('wo-update'), idSign = manualId('signin'), idPhoto = manualId('wo-photos');
  // an "old" store: older content version, one untouched article with outdated text, one the Owner edited, one article missing
  repo.put('meta', { id: 'contentVersion', value: 0 });
  const rev = (id) => repo.get('kbRevisions', `kbr_${id}_1`);
  repo.put('kbRevisions', { ...rev(idWo), content: { mk: { title: 'Стар', summary: 's', body: 'стар' }, en: { title: 'Old', summary: 's', body: 'old' } } });
  d.dispatch('kb.save', { articleId: idSign, content: { en: { title: 'My own sign-in title' } } }, admin);
  d.dispatch('kb.publish', { articleId: idSign }, admin);
  repo.remove('kbArticles', idPhoto); repo.remove('kbRevisions', `kbr_${idPhoto}_1`);
  const lessonId = 'lrl_technician_start_signin';
  d.dispatch('academy.lessonSave', { lessonId, minutes: 9 }, admin);
  const res = refreshStarterContent(repo);
  assert.ok(res.updated >= 2 && res.added >= 2, JSON.stringify(res));
  assert.equal(repo.get('kbRevisions', `kbr_${idWo}_1`).content.en.title, MANUALS.find((m) => m.slug === 'wo-update').en.title, 'untouched starter refreshed');
  assert.equal(repo.get('kbRevisions', `kbr_${idSign}_2`).content.en.title, 'My own sign-in title', 'the Owner’s published version is untouched');
  assert.equal(repo.get('kbArticles', idSign).publishedRev, 2);
  assert.ok(repo.get('kbArticles', idPhoto) && repo.get('kbRevisions', `kbr_${idPhoto}_1`), 'missing article restored');
  assert.equal(repo.get('lrnLessons', lessonId).minutes, 9, 'lesson tuned by the Owner is kept');
  assert.equal(repo.get('meta', 'contentVersion').value, CONTENT_VERSION);
  assert.deepEqual(refreshStarterContent(repo), { updated: 0, added: 0 }, 'idempotent');
});

test('i18n: support, news, feedback and notification strings in both languages', () => {
  for (const l of ['en', 'mk']) {
    for (const k of ['message_required', 'request_closed', 'too_many_open']) assert.ok(get(dicts[l], `err.${k}`), `${l} ${k}`);
    for (const k of ['create', 'reply', 'status', 'feedback']) assert.ok(get(dicts[l], `audit.support.${k}`));
    for (const k of ['publish', 'withdraw', 'read']) assert.ok(get(dicts[l], `audit.news.${k}`));
    for (const k of ['supportNew', 'supportReply', 'supportStatus', 'newsPublished']) assert.ok(get(dicts[l], `notify.${k}`));
    for (const c of ['question', 'problem', 'suggestion', 'access']) assert.ok(get(dicts[l], `sup.cat.${c}`));
    for (const s of ['open', 'in_progress', 'resolved', 'closed']) assert.ok(get(dicts[l], `sup.status.${s}`) && get(dicts[l], `sup.set.${s}`));
  }
});
