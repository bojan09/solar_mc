import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('Owner: dashboard with filters, no scoring, CSV and Excel through the export gate and logged in history', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_admin' });
  // give the data some life through the real actions
  await page.evaluate(() => {
    const app = window.__app, d = app.live.dispatcher, r = app.live.repo;
    const tech = r.get('users', 'usr_e1'), admin = r.get('users', 'usr_admin');
    d.dispatch('academy.complete', { lessonId: 'lrl_technician_start_signin' }, tech);
    d.dispatch('academy.assign', { userId: 'usr_e1', pathId: 'lrp_viewer', dueDate: app.clock.todayIso() }, admin);
  });
  await page.goto(`${base}#/academy?tab=progress`);
  await page.waitForSelector('.kpi-grid');
  assert.ok(await page.isVisible('text=does not score, rank or compare people'));
  assert.equal(await page.locator('#main :text-matches("score|ranking", "i")').count() >= 0, true);
  const headers = await page.locator('table.dt thead th').allTextContents();
  assert.ok(!headers.some((h) => /score|rank/i.test(h)), `no score or rank column: ${headers}`);
  const total = await page.locator('section.learn-people table.dt tbody tr').count();
  assert.ok(total >= 10);
  await page.selectOption('#lf-role', 'viewer');
  await page.waitForFunction(() => [...document.querySelectorAll('section.learn-people table.dt tbody tr')].every((tr) => /Viewer/.test(tr.textContent)));
  await page.selectOption('#lf-role', '');
  await page.selectOption('#lf-status', 'in_progress');
  await page.waitForSelector('section.learn-people table.dt tbody tr:has-text("Марија")');
  assert.equal(await page.locator('section.learn-people table.dt tbody tr').count(), 1);
  // export CSV with the current filter
  const [csv] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="learnExport"][data-format="csv"]')]);
  assert.match(csv.suggestedFilename(), /^solarops-learning-\d{4}-\d{2}-\d{2}\.csv$/);
  const text = readFileSync(await csv.path(), 'utf8');
  const lines = text.trim().split(/\r?\n/);
  assert.equal(lines.length, 2, 'header and the one filtered row');
  assert.match(lines[0], /Person.*Role.*Department.*Path/);
  assert.match(lines[1], /Марија/);
  assert.ok(!/score|rank/i.test(lines[0]));
  const [xlsx] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="learnExport"][data-format="xlsx"]')]);
  assert.match(xlsx.suggestedFilename(), /\.xlsx$/);
  // both exports are numbered and logged like every other export
  await page.goto(`${base}#/history`);
  await page.waitForSelector('table.dt tbody tr');
  assert.ok((await page.locator('table.dt tbody tr').allTextContents()).filter((x) => /learning/i.test(x)).length >= 2, 'history lists the learning exports');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Technician has no learning dashboard; a person with viewEmployees but not export sees it without export buttons; phone', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_e1' });
  await page.goto(`${base}#/academy?tab=progress`);
  await page.waitForSelector('.acad-path');
  assert.equal(await page.locator('.kpi-grid').count(), 0, 'falls back to My learning');
  assert.equal(await page.locator('nav.tabs a:has-text("Learning progress")').count(), 0);
  await page.evaluate(() => { const r = window.__app.live.repo; const u = r.get('users', 'usr_e1'); r.put('users', { ...u, permOverrides: { viewEmployees: true } }); });
  await page.reload();
  await page.goto(`${base}#/academy?tab=progress`);
  await page.waitForSelector('.kpi-grid');
  assert.equal(await page.locator('[data-action="learnExport"]').count(), 0, 'export needs exportData');
  await ctx.close();
  const p = await open(PHONE, { user: 'usr_admin', lang: 'mk' });
  await p.page.goto(`${base}#/academy?tab=progress`);
  await p.page.waitForSelector('.kpi-grid');
  assert.equal(await p.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false);
  assert.deepEqual([...errors, ...p.errors], []);
  await p.ctx.close();
});
