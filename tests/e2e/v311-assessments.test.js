import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, switchUser } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let server, browser, base;
test.before(async () => {
  server = await startServer({ root: process.cwd(), port: 0 });
  base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
async function open(opts = {}, { lang = 'en', user = 'usr_admin' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', acceptDownloads: true, ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  await signIn(page, user);
  return { page, ctx, errors };
}
test('Technician: fails the assessment first, reviews, retakes, passes, gets a certificate, downloads the PDF; Owner sees and revokes it', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  // prerequisites via real dispatch inside the page (exercise results need each exercise's check ids)
  await page.evaluate(async () => {
    const { EXERCISES } = await import('./js/training/exercises.js');
    const app = window.__app, u = app.user, d = app.live.dispatcher;
    const path = app.live.repo.all('lrnPaths').find((p) => p.roles.includes(u.role));
    const lessons = app.live.repo.where('lrnLessons', (l) => l.pathId === path.id);
    for (const l of lessons.filter((x) => x.kind === 'tour')) { d.dispatch('tour.progress', { tourId: l.ref, event: 'start' }, u); d.dispatch('tour.progress', { tourId: l.ref, event: 'complete' }, u); }
    for (let i = 0; i < 8; i++) {
      for (const l of lessons.filter((x) => x.kind === 'read')) d.dispatch('academy.complete', { lessonId: l.id }, u);
      for (const l of lessons.filter((x) => x.kind === 'exercise')) d.dispatch('academy.exerciseResult', { lessonId: l.id, checks: EXERCISES.find((e) => e.id === l.ref).checks.map((c) => ({ id: c.id, ok: true })) }, u);
    }
  });
  const correct = await page.evaluate(() => Object.fromEntries(window.__app.live.repo.all('lrnAssessments').find((a) => a.key === 'technician').questions.map((q) => [q.id, q.correct])));
  const lessonId = 'lrl_technician_assessment_quiz';
  await page.goto(`${base}#/academy/lesson/${lessonId}`);
  await page.waitForSelector('form.quiz');
  assert.equal(await page.locator('fieldset[data-q]').count(), 12);
  // wrong attempt: pick the first option of every question
  for (const fs of await page.locator('fieldset[data-q]').all()) await fs.locator('input').first().check();
  await page.click('form.quiz button[type="submit"]');
  await page.waitForSelector('[data-result]');
  const first = await page.getAttribute('[data-result]', 'data-result');
  assert.equal(first, 'failed');
  assert.ok(await page.locator('.quiz-review li').count() > 0, 'wrong questions are reviewed with the correct answer');
  assert.equal(await page.locator('[data-action="acadCertIssue"]').count(), 0, 'no certificate without passing');
  await page.click('a:has-text("Take it again")');
  await page.waitForSelector('form.quiz');
  for (const fs of await page.locator('fieldset[data-q]').all()) {
    const q = await fs.getAttribute('data-q');
    for (const v of correct[q]) await fs.locator(`input[value="${v}"]`).check();
  }
  await page.click('form.quiz button[type="submit"]');
  await page.waitForSelector('[data-result="passed"]');
  await page.click('[data-action="acadCertIssue"]');
  await page.waitForSelector('article.cert');
  const number = await page.getAttribute('article.cert', 'data-cert');
  assert.match(number, /^CRT-\d{6}$/);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="certPdf"]')]);
  assert.equal(dl.suggestedFilename(), `solarops-certificate-${number}.pdf`);
  await page.goto(`${base}#/academy`);
  await page.waitForSelector(`[data-cert-row="${number}"]`);
  // reload keeps everything
  await page.reload();
  await page.waitForSelector(`[data-cert-row="${number}"]`);
  // other people cannot open it by address; the Owner can and may revoke
  await switchUser(page, 'usr_v1');
  await page.goto(`${base}#/academy`);
  await page.waitForSelector('.acad-path');
  assert.equal(await page.locator('[data-cert-row]').count(), 0);
  await page.goto(`${base}#/academy/certificate/${await page.evaluate((n) => window.__app.live.repo.all('lrnCertificates').find((c) => c.number === n).id, number)}`);
  await page.waitForSelector('.empty-state, [role="alert"]');
  assert.equal(await page.locator('article.cert').count(), 0);
  await switchUser(page, 'usr_admin', 'Александар');
  await page.goto(`${base}#/academy?tab=manage`);
  await page.waitForSelector(`a:has-text("${number}")`);
  await page.click(`a:has-text("${number}")`);
  await page.waitForSelector('[data-action="certRevoke"]');
  await page.click('[data-action="certRevoke"]');
  await page.fill('#f-reason', 'Issued by mistake');
  await page.click('dialog button[type="submit"]');
  await page.waitForSelector('.badge:has-text("Revoked")');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Technician cannot reach the assessment before finishing the path; Macedonian phone shows the quiz without overflow', async () => {
  const { page, ctx, errors } = await open(PHONE, { user: 'usr_e1', lang: 'mk' });
  await page.goto(`${base}#/academy/lesson/lrl_technician_assessment_quiz`);
  await page.waitForSelector('.notice');
  assert.equal(await page.locator('form.quiz').count(), 0, 'locked');
  await page.evaluate(async () => {
    const { EXERCISES } = await import('./js/training/exercises.js');
    const app = window.__app, u = app.user, d = app.live.dispatcher;
    const path = app.live.repo.all('lrnPaths').find((p) => p.roles.includes(u.role));
    const lessons = app.live.repo.where('lrnLessons', (l) => l.pathId === path.id);
    for (const l of lessons.filter((x) => x.kind === 'tour')) { d.dispatch('tour.progress', { tourId: l.ref, event: 'start' }, u); d.dispatch('tour.progress', { tourId: l.ref, event: 'complete' }, u); }
    for (let i = 0; i < 8; i++) {
      for (const l of lessons.filter((x) => x.kind === 'read')) d.dispatch('academy.complete', { lessonId: l.id }, u);
      for (const l of lessons.filter((x) => x.kind === 'exercise')) d.dispatch('academy.exerciseResult', { lessonId: l.id, checks: EXERCISES.find((e) => e.id === l.ref).checks.map((c) => ({ id: c.id, ok: true })) }, u);
    }
  });
  await page.waitForTimeout(800); // let the background writes to IndexedDB finish before reloading
  await page.reload();
  await page.waitForSelector('form.quiz');
  assert.match(await page.textContent('form.quiz'), /Праг за положување/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});
