import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn } from './helpers.js';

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
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', ...opts });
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
// Prerequisites through the real actions (the learning itself is covered in v39): every non-practice lesson of the person's path.
const prereqs = (page) => page.evaluate(() => {
  const app = window.__app, u = app.user, d = app.live.dispatcher;
  const path = app.live.repo.all('lrnPaths').find((p) => p.roles.includes(u.role));
  for (const t of ['app', 'dashboard', 'workorders', 'equipment', 'access']) { d.dispatch('tour.progress', { tourId: t, event: 'start' }, u); d.dispatch('tour.progress', { tourId: t, event: 'complete' }, u); }
  for (let i = 0; i < 6; i++) for (const l of app.live.repo.where('lrnLessons', (x) => x.pathId === path.id && x.kind === 'read')) d.dispatch('academy.complete', { lessonId: l.id }, u);
  return path.key;
});
const liveCounts = (page) => page.evaluate(() => { const r = window.__app.live.repo; return [r.count('workOrders'), r.count('faults'), r.count('audit'), r.count('positions')]; });
const startFrom = async (page, lessonId) => { await page.goto(`${base}#/academy/lesson/${lessonId}`); await page.waitForSelector('[data-exercise]'); await page.click('[data-action="trainStart"]'); await page.waitForSelector('.train-banner'); };

test('Technician: sandbox banner, live checks, finish saves progress to the real store only; sandbox data never reaches it', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  await prereqs(page);
  const before = await liveCounts(page);
  await startFrom(page, 'lrl_technician_practice_ex-fault');
  assert.match(await page.textContent('.train-banner'), /TRAINING MODE/);
  assert.equal(await page.locator('#training-panel li[data-check]').count(), 2);
  assert.equal(await page.locator('#training-panel li.is-ok').count(), 0);
  assert.equal(await page.isDisabled('#train-finish'), true);
  // real screen inside the sandbox: report a fault through the app's own action
  await page.evaluate(() => { const app = window.__app; const pos = app.repo.all('positions').find((p) => p.kind === 'inverter'); const r = app.run('fault.report', { positionId: pos.id, title: 'Inverter error', description: 'The inverter shows error E12 on its display.', category: 'mechanical', severity: 'minor' }); if (!r.ok) throw new Error(r.error); });
  await page.waitForSelector('#training-panel li.is-ok[data-check="described"]');
  assert.equal(await page.isDisabled('#train-finish'), false);
  assert.equal(await page.isVisible('[data-action="resetData"]'), false);
  assert.deepEqual(await liveCounts(page), before, 'nothing written to the live store while training');
  await page.click('#train-finish');
  await page.waitForSelector('.train-banner', { state: 'detached' });
  await page.waitForSelector('[data-exercise] li:has-text("Passed")');
  assert.equal(await page.evaluate(() => window.__app.sandbox), null);
  const after = await liveCounts(page);
  assert.equal(after[1], before[1], 'the practice fault does not exist in the live store');
  assert.equal(after[0], before[0]);
  await page.reload();
  await page.waitForSelector('[data-exercise]');
  assert.ok(await page.isVisible('.badge:has-text("done")'), 'progress survives a reload');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Viewer: answers inside the panel; wrong answer keeps Finish disabled; exit without finishing saves nothing; reload leaves training', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_v1' });
  await prereqs(page);
  await startFrom(page, 'lrl_viewer_practice_ex-find');
  const data = await page.evaluate(() => window.__app.sandbox.training.data);
  await page.fill('#train-a-serial', 'WRONG');
  await page.fill('#train-a-plant', data.plant);
  await page.waitForSelector('li.is-ok[data-check="plant"]');
  assert.equal(await page.isDisabled('#train-finish'), true);
  await page.fill('#train-a-serial', data.serial);
  await page.waitForSelector('#train-finish:not([disabled])');
  assert.equal(await page.inputValue('#train-a-plant'), data.plant, 'typing is not wiped by refreshes');
  await page.click('[data-action="trainExit"] >> nth=0');
  await page.waitForSelector('.train-banner', { state: 'detached' });
  await page.waitForSelector('[data-exercise]');
  assert.equal(await page.locator('.badge:has-text("done")').count(), 0, 'exiting without finishing records no progress');
  // reload during training drops the sandbox
  await page.click('[data-action="trainStart"]');
  await page.waitForSelector('.train-banner');
  await page.reload();
  await page.waitForSelector('.userbtn');
  assert.equal(await page.locator('.train-banner').count(), 0);
  assert.equal(await page.evaluate(() => window.__app.sandbox), null);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Owner: verifies a technician-completed order through the real button inside training; phone layout', async () => {
  const { page, ctx, errors } = await open(PHONE, { user: 'usr_admin', lang: 'mk' });
  await prereqs(page);
  const before = await liveCounts(page);
  await startFrom(page, 'lrl_owner_practice_ex-verify');
  assert.match(await page.textContent('.train-banner'), /РЕЖИМ НА ОБУКА/);
  const woId = await page.evaluate(() => window.__app.sandbox.training.data.woId);
  await page.goto(`${base}#/work-orders/${woId}`);
  await page.waitForSelector('[data-action="verify"]');
  await page.click('[data-action="verify"]');
  await page.waitForSelector('dialog[open] button[type="submit"], #training-panel li.is-ok');
  if (await page.locator('dialog[open] button[type="submit"]').count()) await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('#training-panel li.is-ok[data-check="verified"]', { state: 'attached' });
  assert.equal(await page.locator('#training-panel .train-body').isHidden(), true, 'collapsed on a phone');
  await page.click('[data-action="trainToggle"]');
  const box = await page.locator('#training-panel').boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390 + 1, 'panel fits the phone');
  await page.click('#train-finish');
  await page.waitForSelector('.train-banner', { state: 'detached' });
  const end = await liveCounts(page);
  assert.deepEqual([end[0], end[1], end[3]], [before[0], before[1], before[3]], 'no orders, faults or positions reach the live store');
  assert.ok(end[2] > before[2], 'only the exercise result is audited live');
  assert.deepEqual(errors, []);
  await ctx.close();
});
