import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fixture } from './fixture.js';
import { ASSESSMENTS } from '../../js/content/assessments.js';
import { PATHS } from '../../js/content/academy.js';
import { exerciseById } from '../../js/training/exercises.js';
import { gradeQuiz, lessonDone, pathProgress, certificatesOf, activeCertificate, quizAttemptsOf, lessonAccess } from '../../js/domain/academy.js';
import { LOCK_ATTEMPTS } from '../../js/domain/auth.js';
import { MIN_NOTE } from '../../js/domain/workorders.js';
import { buildCertificatePdf } from '../../js/ui/certificatePdf.js';
import { loadFont } from '../../js/core/pdfDoc.js';
import { dicts } from '../../js/i18n/dict.js';
import { migrate } from '../../js/store/migrations.js';
import { createRepo } from '../../js/store/repo.js';

const asUser = (repo, role) => repo.all('users').find((u) => u.role === role && u.active);
const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const pathOf = (repo, key) => repo.all('lrnPaths').find((p) => p.key === key);
const perfect = (a) => Object.fromEntries(a.questions.map((q) => [q.id, q.correct]));

// Completes every lesson of a path except the final quiz, through the real actions.
function doAllButQuiz(d, repo, user, pathKey) {
  const path = pathOf(repo, pathKey);
  const lessons = repo.where('lrnLessons', (l) => l.pathId === path.id);
  for (const l of lessons.filter((x) => x.kind === 'tour')) { d.dispatch('tour.progress', { tourId: l.ref, event: 'start' }, user); d.dispatch('tour.progress', { tourId: l.ref, event: 'complete' }, user); }
  for (let pass = 0; pass < 8; pass++) {
    for (const l of lessons.filter((x) => x.kind === 'read')) d.dispatch('academy.complete', { lessonId: l.id }, user);
    for (const l of lessons.filter((x) => x.kind === 'exercise')) d.dispatch('academy.exerciseResult', { lessonId: l.id, checks: exerciseById(l.ref).checks.map((c) => ({ id: c.id, ok: true })) }, user);
  }
  return path;
}

test('content: every path has one assessment; questions are well formed and the facts match the product constants', () => {
  assert.deepEqual(ASSESSMENTS.map((a) => a.path).sort(), PATHS.map((p) => p.id).sort());
  for (const a of ASSESSMENTS) {
    assert.ok(a.passPct >= 50 && a.passPct <= 100 && a.title.mk && a.title.en && a.intro.mk && a.intro.en && a.questions.length >= 8, a.id);
    const ids = new Set();
    for (const q of a.questions) {
      assert.ok(!ids.has(q.id), `${a.id} duplicate ${q.id}`); ids.add(q.id);
      assert.ok(q.text.mk && q.text.en && q.explain.mk && q.explain.en);
      assert.ok(q.options.length >= 2 && new Set(q.options.map((o) => o.id)).size === q.options.length);
      assert.ok(q.correct.length >= 1 && q.correct.every((c) => q.options.some((o) => o.id === c)));
      if (q.type === 'single') assert.equal(q.correct.length, 1, `${a.id}/${q.id}`); else assert.ok(q.type === 'multi' && q.correct.length >= 2);
      assert.ok(q.options.length > q.correct.length || q.type === 'single', 'a multi question has a wrong option too');
      for (const o of q.options) assert.ok(o.text.mk && o.text.en);
    }
  }
  // guard: numbers quoted in questions must follow the product constants
  const tech = ASSESSMENTS.find((a) => a.id === 'technician');
  assert.ok(tech.questions.find((q) => q.id === 'q1').explain.en.includes(String(LOCK_ATTEMPTS)));
  assert.ok(tech.questions.find((q) => q.id === 'q3').explain.en.includes(String(MIN_NOTE)));
  assert.ok(tech.questions.find((q) => q.id === 'q3').correct[0] === 'c' && tech.questions.find((q) => q.id === 'q3').options.find((o) => o.id === 'c').text.en === String(MIN_NOTE));
});

test('grading: exact sets, thresholds', () => {
  const a = ASSESSMENTS.find((x) => x.id === 'technician');
  assert.deepEqual([gradeQuiz(a, perfect(a)).pct, gradeQuiz(a, perfect(a)).passed], [100, true]);
  const one = { ...perfect(a), q1: ['a'] };
  assert.deepEqual([gradeQuiz(a, one).pct, gradeQuiz(a, one).passed, gradeQuiz(a, one).wrong], [92, true, ['q1']]);
  const three = { ...perfect(a), q1: ['a'], q2: ['b'], q3: ['a'] };
  assert.deepEqual([gradeQuiz(a, three).pct, gradeQuiz(a, three).passed], [75, false]);
  assert.equal(gradeQuiz(a, { ...perfect(a), q4: ['a', 'b'] }).wrong.includes('q4'), true, 'a multi question needs every correct option');
  assert.equal(gradeQuiz(a, { ...perfect(a), q4: ['a', 'b', 'c', 'd'] }).wrong.includes('q4'), true, 'and no wrong option');
  assert.deepEqual([gradeQuiz(a, {}).pct, gradeQuiz(a, {}).passed], [0, false]);
  assert.equal(gradeQuiz(a, { ...perfect(a), q4: ['c', 'a', 'b', 'a'] }).wrong.includes('q4'), false, 'order and duplicates do not matter');
});

test('assessment and certificate flow: locked until the path is done, graded in dispatch, certificate only for a complete path', async () => {
  const { repo, d, admin } = await fixture();
  const tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer');
  const a = repo.all('lrnAssessments').find((x) => x.key === 'technician');
  const quizLesson = repo.all('lrnLessons').find((l) => l.kind === 'quiz' && l.ref === a.id);
  assert.equal(d.dispatch('academy.quizSubmit', { assessmentId: a.id, answers: perfect(a) }, tech).error, 'locked');
  assert.equal(d.dispatch('academy.quizSubmit', { assessmentId: a.id, answers: perfect(a) }, viewer).error, 'forbidden');
  assert.equal(d.dispatch('academy.certificateIssue', { pathId: pathOf(repo, 'technician').id }, tech).error, 'path_incomplete');
  const path = doAllButQuiz(d, repo, tech, 'technician');
  assert.equal(lessonAccess(repo, tech, quizLesson), null);
  assert.equal(pathProgress(repo, tech.id, path).state, 'in_progress');
  for (const bad of [undefined, null, [], { qx: ['a'] }, { q1: 'a' }, { q1: ['zz'] }, { q1: ['a', 'b'] }]) assert.equal(d.dispatch('academy.quizSubmit', { assessmentId: a.id, answers: bad }, tech).error, 'invalid_field', JSON.stringify(bad));
  assert.equal(d.dispatch('academy.quizSubmit', { assessmentId: 'nope', answers: {} }, tech).error, 'not_found');
  assert.equal(d.dispatch('academy.quizSubmit', {}, tech).error, 'not_found');
  const fail = d.dispatch('academy.quizSubmit', { assessmentId: a.id, answers: { ...perfect(a), q1: ['a'], q2: ['b'], q3: ['a'] } }, tech);
  assert.deepEqual([fail.ok, fail.result.passed, fail.result.pct], [true, false, 75]);
  assert.equal(lessonDone(repo, tech.id, quizLesson), false);
  assert.equal(d.dispatch('academy.certificateIssue', { pathId: path.id }, tech).error, 'path_incomplete');
  assert.equal(d.dispatch('academy.complete', { lessonId: quizLesson.id }, tech).error, 'not_manual');
  const pass = d.dispatch('academy.quizSubmit', { assessmentId: a.id, answers: perfect(a) }, tech);
  assert.deepEqual([pass.result.passed, pass.result.pct], [true, 100]);
  assert.equal(repo.get('lrnProgress', `lrn_${tech.id}_${quizLesson.id}`).source, 'quiz');
  assert.deepEqual(quizAttemptsOf(repo, tech.id, a.id).map((x) => [x.number, x.passed]), [[2, true], [1, false]]);
  assert.equal(quizAttemptsOf(repo, viewer.id, a.id).length, 0, 'attempts are per person');
  assert.equal(pathProgress(repo, tech.id, path).state, 'completed');
  // certificate
  assert.equal(d.dispatch('academy.certificateIssue', { pathId: path.id }, viewer).error, 'forbidden', 'only for a path you may take');
  assert.equal(d.dispatch('academy.certificateIssue', { pathId: 'nope' }, tech).error, 'not_found');
  const c = d.dispatch('academy.certificateIssue', { pathId: path.id }, tech);
  assert.equal(c.ok, true);
  const rec = repo.get('lrnCertificates', c.result.id);
  assert.deepEqual([rec.number, rec.userId, rec.quizPct, rec.revokedAt, rec.lessons > 20], ['CRT-000001', tech.id, 100, null, true]);
  assert.equal(d.dispatch('academy.certificateIssue', { pathId: path.id }, tech).error, 'already_issued');
  // revocation: Owner only, reason required; then a new certificate may be issued with the next number
  assert.equal(d.dispatch('academy.certificateRevoke', { certificateId: rec.id, reason: 'x' }, tech).error, 'forbidden');
  assert.equal(d.dispatch('academy.certificateRevoke', { certificateId: rec.id, reason: 'x' }, admin).error, 'reason_required');
  assert.equal(d.dispatch('academy.certificateRevoke', { certificateId: rec.id, reason: 'Issued by mistake' }, admin).ok, true);
  assert.equal(d.dispatch('academy.certificateRevoke', { certificateId: rec.id, reason: 'again' }, admin).error, 'already_revoked');
  assert.equal(activeCertificate(repo, tech.id, path.id), null);
  assert.equal(repo.get('lrnCertificates', d.dispatch('academy.certificateIssue', { pathId: path.id }, tech).result.id).number, 'CRT-000002');
  assert.equal(certificatesOf(repo, tech.id).length, 2);
});

test('Owner and viewer paths reach a certificate too; viewer cannot take the Owner assessment', async () => {
  const { repo, d, admin } = await fixture();
  const viewer = asUser(repo, 'viewer');
  const owner = pathOf(repo, 'owner'), vp = pathOf(repo, 'viewer');
  const ao = repo.all('lrnAssessments').find((x) => x.key === 'owner'), av = repo.all('lrnAssessments').find((x) => x.key === 'viewer');
  assert.equal(d.dispatch('academy.quizSubmit', { assessmentId: ao.id, answers: perfect(ao) }, viewer).error, 'forbidden');
  doAllButQuiz(d, repo, admin, 'owner');
  assert.equal(d.dispatch('academy.quizSubmit', { assessmentId: ao.id, answers: perfect(ao) }, admin).result.passed, true);
  assert.equal(d.dispatch('academy.certificateIssue', { pathId: owner.id }, admin).ok, true);
  doAllButQuiz(d, repo, viewer, 'viewer');
  assert.equal(d.dispatch('academy.quizSubmit', { assessmentId: av.id, answers: perfect(av) }, viewer).result.passed, true);
  assert.equal(d.dispatch('academy.certificateIssue', { pathId: vp.id }, viewer).ok, true);
});

test('certificate PDF builds in both languages (Cyrillic) for a real certificate', async () => {
  const { repo, d } = await fixture();
  const tech = asUser(repo, 'technician');
  const a = repo.all('lrnAssessments').find((x) => x.key === 'technician');
  const path = doAllButQuiz(d, repo, tech, 'technician');
  d.dispatch('academy.quizSubmit', { assessmentId: a.id, answers: perfect(a) }, tech);
  const cert = repo.get('lrnCertificates', d.dispatch('academy.certificateIssue', { pathId: path.id }, tech).result.id);
  const reg = readFileSync(new URL('../../fonts/LiberationSans-Regular.ttf', import.meta.url)), bold = readFileSync(new URL('../../fonts/LiberationSans-Bold.ttf', import.meta.url));
  const fonts = async () => ({ regular: loadFont(new Uint8Array(reg), 'Regular'), bold: loadFont(new Uint8Array(bold), 'Bold') });
  for (const lang of ['mk', 'en']) {
    const app = { org: () => repo.all('orgs')[0], t: (k, p) => { const v = get(dicts[lang], k); assert.ok(typeof v === 'string', `${lang} ${k}`); return v.replace(/\{(\w+)\}/g, (_, n) => p?.[n] ?? ''); }, i18n: { lang, date: (x) => String(x).slice(0, 10) } };
    const bytes = await buildCertificatePdf(app, cert, fonts);
    assert.ok(Buffer.from(bytes.subarray(0, 8)).toString('latin1').startsWith('%PDF-1.'));
    assert.ok(bytes.length > 3000);
  }
});

test('migration v27 adds assessments and the final-assessment modules to an older store, idempotently', () => {
  const r = createRepo();
  r.put('meta', { id: 'schemaVersion', value: 26 });
  r.put('orgs', { id: 'o', settings: { roles: {} } });
  assert.deepEqual(migrate(r), [27, 28, 29, 30, 31]);
  assert.equal(r.all('lrnAssessments').length, 3);
  assert.equal(r.all('lrnLessons').filter((l) => l.kind === 'quiz').length, 3);
  assert.deepEqual(migrate(r), []);
});

test('i18n for assessments, certificates and their errors', () => {
  for (const l of ['en', 'mk']) {
    for (const k of ['path_incomplete', 'already_issued', 'already_revoked']) assert.ok(get(dicts[l], `err.${k}`), `${l} ${k}`);
    for (const k of ['quizPassed', 'quizFailed', 'certificate', 'certificateRevoke']) assert.ok(get(dicts[l], `audit.academy.${k}`), `${l} ${k}`);
  }
});
