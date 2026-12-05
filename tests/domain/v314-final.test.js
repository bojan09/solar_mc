import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fixture } from './fixture.js';
import { registerCoreActions } from '../../js/domain/actions/index.js';
import { buildBackup, verifyBackup } from '../../js/domain/backup.js';
import { checkIntegrity, critical } from '../../js/domain/integrity.js';
import { createRepo } from '../../js/store/repo.js';
import { COLLECTIONS } from '../../js/store/collections.js';
import { BACKUP_COLLECTIONS, RESTORED } from '../../js/domain/backup.js';
import { dicts } from '../../js/i18n/dict.js';
import { MANUALS } from '../../js/content/manuals.js';
import { PATHS } from '../../js/content/academy.js';
import { ASSESSMENTS } from '../../js/content/assessments.js';
import { EXERCISES } from '../../js/training/exercises.js';
import { TOURS } from '../../js/domain/tours.js';
import { manualId } from '../../js/seed/knowledge.js';

const handlers = () => { const m = new Map(); registerCoreActions({ register: (n, h) => m.set(n, h) }); return m; };
const V3 = /^(kb|academy|support|news|tour|onboarding)\./;
const asUser = (repo, role) => repo.all('users').find((u) => u.role === role && u.active);
const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);

// Who may call each V3 action. 'owner' = manageKnowledge (not delegable); 'self' = any signed-in person, acting only on their own records.
const OWNER_ONLY = ['kb.categorySave', 'kb.categoryDelete', 'kb.create', 'kb.save', 'kb.publish', 'kb.unpublish', 'kb.restore', 'kb.discardDraft', 'kb.remove', 'kb.reviewed', 'kb.imageAdd', 'kb.imageRemove', 'academy.assign', 'academy.unassign', 'academy.lessonSave', 'academy.certificateRevoke', 'news.publish', 'news.withdraw'];
const SELF = ['onboarding.start', 'onboarding.step', 'onboarding.dismiss', 'onboarding.restart', 'tour.progress', 'academy.complete', 'academy.exerciseResult', 'academy.quizSubmit', 'academy.certificateIssue', 'support.create', 'support.reply', 'support.setStatus', 'kb.feedback', 'news.read'];

test('permission matrix: every V3 action is classified, has a capability, and the Owner-only ones refuse everyone else through dispatch', async () => {
  const h = handlers();
  const v3 = [...h.keys()].filter((n) => V3.test(n)).sort();
  assert.deepEqual(v3, [...OWNER_ONLY, ...SELF].sort(), 'a new V3 action must be added to this matrix');
  for (const n of OWNER_ONLY) assert.equal(h.get(n).cap, 'manageKnowledge', n);
  for (const n of SELF) assert.equal(h.get(n).cap, 'view', n);
  const { d, repo } = await fixture();
  const tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer'), admin = asUser(repo, 'admin');
  const delegated = { ...tech, permOverrides: { manageKnowledge: true, viewEmployees: true, exportData: true } };
  for (const n of OWNER_ONLY) {
    for (const u of [tech, viewer, delegated]) assert.equal(d.dispatch(n, {}, u).error, 'forbidden', `${u.role} ${n}`);
    assert.notEqual(d.dispatch(n, {}, admin).error, 'forbidden', `the Owner may call ${n}`);
  }
  for (const n of SELF) for (const u of [tech, viewer, admin]) assert.notEqual(d.dispatch(n, {}, u).error, 'forbidden', `${u.role} ${n}`);
  // a deactivated person can do nothing
  const gone = { ...tech, active: false };
  for (const n of [...OWNER_ONLY, ...SELF]) assert.equal(d.dispatch(n, {}, gone).error, 'forbidden', `deactivated ${n}`);
});

test('self-service actions only touch the caller’s own records', async () => {
  const { d, repo } = await fixture();
  const tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer');
  const before = (c) => repo.all(c).filter((r) => r.userId && r.userId !== tech.id).length;
  const snap = () => JSON.stringify(['onboarding', 'tourProgress', 'lrnProgress', 'kbFeedback', 'supportRequests'].map(before));
  const s0 = snap();
  d.dispatch('onboarding.start', {}, tech); d.dispatch('onboarding.step', { stepId: 'tech.navigation' }, tech);
  d.dispatch('tour.progress', { tourId: 'app', event: 'start' }, tech);
  d.dispatch('academy.complete', { lessonId: 'lrl_technician_start_signin' }, tech);
  d.dispatch('kb.feedback', { articleId: manualId('wo-update'), helpful: true }, tech);
  d.dispatch('support.create', { category: 'question', subject: 'A question', message: 'Please help me.' }, tech);
  assert.equal(snap(), s0, 'nobody else’s records changed');
  // a payload naming someone else's id is ignored: the record id comes from the actor
  d.dispatch('academy.complete', { lessonId: 'lrl_technician_start_signin', userId: viewer.id }, tech);
  assert.equal(repo.where('lrnProgress', (r) => r.userId === viewer.id).length, 0);
});

test('backup covers every V3 collection and a restore reproduces learning, documentation, support and news records', async () => {
  const { d, repo, admin } = await fixture();
  const tech = asUser(repo, 'technician');
  for (const c of ['kbCategories', 'kbArticles', 'kbRevisions', 'kbImages', 'kbFeedback', 'lrnPaths', 'lrnModules', 'lrnLessons', 'lrnProgress', 'lrnAssignments', 'lrnAttempts', 'lrnAssessments', 'lrnQuizAttempts', 'lrnCertificates', 'supportRequests', 'announcements', 'announcementReads', 'onboarding', 'tourProgress']) {
    assert.ok(BACKUP_COLLECTIONS.includes(c) && RESTORED.includes(c), `${c} is backed up and restored`);
  }
  d.dispatch('academy.complete', { lessonId: 'lrl_technician_start_signin' }, tech);
  d.dispatch('support.create', { category: 'suggestion', subject: 'An idea', message: 'Add a night theme.' }, tech);
  d.dispatch('kb.feedback', { articleId: manualId('signin'), helpful: true }, tech);
  d.dispatch('news.publish', { kind: 'announcement', title: { mk: 'Тест', en: 'Test' }, body: { mk: 'Текст', en: 'Text' }, audience: ['admin', 'technician'] }, admin);
  d.dispatch('onboarding.start', {}, tech);
  d.dispatch('tour.progress', { tourId: 'app', event: 'start' }, tech);
  const b = await buildBackup(repo, { user: admin, orgName: 'Test', now: '2026-12-05T10:00:00Z' });
  const v = await verifyBackup(b.bytes);
  assert.equal(v.ok, true, JSON.stringify(v.checks.filter((c) => !c.ok)));
  const fresh = createRepo();
  for (const [c, rows] of v.data) await fresh.bulkPut(c, rows);
  for (const c of BACKUP_COLLECTIONS) assert.equal(fresh.count(c), repo.count(c), c);
  assert.deepEqual(critical(checkIntegrity(fresh)), [], 'the restored data passes the integrity checker, V3 included');
  assert.equal(fresh.get('lrnProgress', `lrn_${tech.id}_lrl_technician_start_signin`)?.userId, tech.id);
  assert.equal(fresh.all('supportRequests')[0].subject, 'An idea');
  assert.equal(fresh.all('kbFeedback').length, 1);
  assert.equal(fresh.all('announcements').length, repo.all('announcements').length);
  assert.equal(fresh.get('kbRevisions', `kbr_${manualId('wo-update')}_1`).content.mk.title, repo.get('kbRevisions', `kbr_${manualId('wo-update')}_1`).content.mk.title);
});

test('integrity checker catches broken V3 references', async () => {
  const { repo } = await fixture();
  assert.deepEqual(critical(checkIntegrity(repo)), []);
  const a = repo.get('kbArticles', manualId('signin'));
  repo.put('kbArticles', { ...a, publishedRev: 9 });
  assert.ok(critical(checkIntegrity(repo)).some((v) => v.rule === 'missing-revision'));
  repo.put('kbArticles', a);
  repo.put('lrnModules', { ...repo.get('lrnModules', 'lrm_technician_workorders'), requires: ['lrm_gone'] });
  assert.ok(critical(checkIntegrity(repo)).some((v) => v.collection === 'lrnModules'));
});

test('content in numbers: manuals, paths, assessments, exercises and tours are all present in both languages', () => {
  assert.ok(MANUALS.length >= 30 && PATHS.length === 3 && ASSESSMENTS.length === 3 && EXERCISES.length >= 7 && TOURS.length >= 6);
  for (const l of ['en', 'mk']) {
    const words = MANUALS.map((m) => m[l].body.split(/\s+/).length).reduce((a, b) => a + b, 0);
    assert.ok(words > 2800, `${l} manuals have real content (${words} words)`);
  }
  // no leftover placeholder text in any content
  const all = JSON.stringify([MANUALS, PATHS, ASSESSMENTS]);
  assert.ok(!/TODO|FIXME|lorem ipsum|XXX/i.test(all));
});

// Every key in one language must exist in the other (V3 included), so no screen shows a raw key in either language.
function flatten(o, prefix = '', out = new Map()) {
  for (const [k, v] of Object.entries(o)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out); else out.set(key, v);
  }
  return out;
}
test('language parity: Macedonian and English dictionaries have the same keys, with no empty strings', () => {
  const en = flatten(dicts.en), mk = flatten(dicts.mk);
  const onlyEn = [...en.keys()].filter((k) => !mk.has(k)), onlyMk = [...mk.keys()].filter((k) => !en.has(k));
  assert.deepEqual(onlyEn.slice(0, 10), [], 'keys missing in Macedonian');
  assert.deepEqual(onlyMk.slice(0, 10), [], 'keys missing in English');
  for (const [k, v] of [...en, ...mk]) if (typeof v === 'string') assert.ok(v.trim().length > 0, `empty text for ${k}`);
  // placeholders {x} must match between the two languages
  const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
  const diff = [...en].filter(([k, v]) => typeof v === 'string' && typeof mk.get(k) === 'string' && ph(v) !== ph(mk.get(k)));
  assert.deepEqual(diff.slice(0, 5).map(([k]) => k), [], 'placeholders differ between languages');
});

test('quality guards: no console debugging or stray TODOs in V3 source', () => {
  const files = [];
  const walk = (dir) => { for (const f of readdirSync(dir)) { const p = `${dir}/${f}`; if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
  for (const dir of ['js/training', 'js/content', 'js/domain/actions', 'js/ui/views']) walk(new URL(`../../${dir}`, import.meta.url).pathname);
  const v3 = files.filter((f) => /(training|content|academy|knowledge|support|learning|news|kb|lesson|certificate|tours|onboarding)/.test(f));
  for (const f of v3) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!/console\.log\(/.test(src), `${f}: console.log`);
    assert.ok(!/\b(TODO|FIXME|HACK)\b/.test(src), `${f}: leftover marker`);
  }
  assert.ok(v3.length >= 20);
});
