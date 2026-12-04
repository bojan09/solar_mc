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
const go = async (page, hash, sel = '.page-head') => { await page.goto(`${base}${hash}`); await page.waitForSelector(sel); };
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);
const submitDialog = (page) => page.click('dialog[open] button[type="submit"]');
const status = (page, s) => page.waitForSelector(`.wo-head-meta .badge:has-text("${s}")`);

// A fresh corrective WO on an operational SK01 inverter, assigned to Марија (usr_e1).
const newWo = (page) => page.evaluate(() => {
  const a = window.__app, r = a.repo;
  const busy = new Set(r.all('workOrders').filter((w) => !['completed', 'closed', 'cancelled'].includes(w.status)).map((w) => w.positionId));
  const p = r.all('positions').find((x) => x.kind === 'inverter' && x.code.startsWith('SK01') && !busy.has(x.id));
  const res = a.dispatcher.dispatch('wo.create', { positionId: p.id, title: 'Fan noise and high heatsink temperature', description: 'Loud fan', problemCode: 'P11', assigneeId: 'usr_e1' }, r.get('users', 'usr_admin'));
  return res.result.id;
});

test('full lifecycle: accept → permit → start → required part → wait for parts → resume → issue → complete → rework → complete → verify & close', async () => {
  const { page, ctx, errors } = await open();
  const id = await newWo(page);
  await switchUser(page, 'usr_e1', 'Марија Трајковска');
  await go(page, `#/work-orders/${id}`, '.wo-head');
  await status(page, 'Assigned');
  assert.ok(await page.isVisible('.wo-head-meta:has-text("Mechanical")'), 'fault category from the problem code');
  await page.click('button[data-action="accept"]');
  await status(page, 'Accepted');
  for (const k of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) { await page.check(`#permit-${k}`); await page.waitForSelector(`#permit-${k}:checked`); }
  await page.click('button[data-action="start"]');
  await status(page, 'In progress');
  // Required part → reserved.
  await page.click('button[data-action="addRequired"]');
  await page.selectOption('#f-partId', 'part_hua_fan_01');
  await page.fill('#f-qty', '1');
  await submitDialog(page);
  await page.waitForSelector('td:has-text("Надворешен вентилатор Huawei SUN2000")');
  // Wait for parts, then resume.
  await page.click('button[data-action="waitParts"]');
  await page.selectOption('#f-partId', 'part_hua_fan_01');
  await page.fill('#f-reason', 'Fan on order from supplier');
  await submitDialog(page);
  await status(page, 'Waiting for parts');
  assert.ok(await page.isVisible('.warn-note:has-text("Fan on order from supplier")'));
  await page.click('button[data-action="start"]');
  await status(page, 'In progress');
  await page.click('button[data-action="issueRequired"]');
  await page.waitForSelector('dialog[open] #f-warehouseId');
  await submitDialog(page);
  await page.waitForSelector('.badge:has-text("Issued")');
  await page.selectOption('#dg-causeCode', 'C01');
  await page.selectOption('#dg-remedyCode', 'R01');
  await page.fill('#dg-findings', 'Fan bearing worn.');
  await page.click('form[data-submit="diagnosis"] button[type="submit"]');
  await toast(page, 'Saved');
  await page.click('button[data-action="addLabour"]');
  await page.fill('#f-hours', '2');
  await submitDialog(page);
  await page.waitForSelector('td:has-text("2 h")');
  const complete = async () => {
    await page.click('button[data-action="complete"]');
    await page.fill('#f-completionNote', 'Replaced the worn fan, cleaned the air path and ran 30 minutes at full load; temperatures normal.');
    await submitDialog(page);
    await status(page, 'Completed');
  };
  await complete();
  assert.equal(await page.locator('button[data-action="verify"]').count(), 0, 'the assignee cannot verify their own work');
  // Coordinator sends it back.
  await switchUser(page, 'usr_mc1');
  await go(page, '#/work-orders?filter=toVerify', 'table.dt');
  await page.click('.chips button:has-text("To verify")');
  await page.click(`a.mono:has-text("${await page.evaluate((x) => window.__app.repo.get('workOrders', x).number, id)}")`);
  await page.waitForSelector('button[data-action="verify"]');
  await page.click('button[data-action="rework"]');
  await page.fill('#f-reason', 'Fan cover screws missing');
  await submitDialog(page);
  await status(page, 'In progress');
  await switchUser(page, 'usr_e1', 'Марија Трајковска');
  await go(page, `#/work-orders/${id}`, '.wo-head');
  assert.ok(await page.isVisible('.warn-note:has-text("Fan cover screws missing")'));
  assert.ok(await page.isVisible('.wo-head-meta:has-text("Rework ×1")'));
  await complete();
  await switchUser(page, 'usr_mc1');
  await go(page, `#/work-orders/${id}`, '.wo-head');
  await page.click('button[data-action="verify"]');
  await page.fill('#f-note', 'Checked on site');
  await submitDialog(page);
  await toast(page, 'Work order closed');
  await status(page, 'Closed');
  assert.ok(await page.isVisible('h2:has-text("Verification")'));
  const feed = await page.textContent('.feed');
  for (const s of ['accepted', 'sent back for rework', 'verified and closed', 'waiting for parts']) assert.ok(feed.includes(s), s);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('decline returns the WO to New with the reason; inventory shows reserved stock', async () => {
  const { page, ctx, errors } = await open();
  const id = await newWo(page);
  await page.evaluate((x) => {
    const a = window.__app;
    a.dispatcher.dispatch('wo.requireParts', { woId: x, parts: [{ partId: 'part_sma_fan_01', qty: 1 }] }, a.repo.get('users', 'usr_admin'));
  }, id);
  await go(page, '#/parts/part_sma_fan_01', '.kpi-grid');
  assert.ok(await page.isVisible('h2:has-text("Reserved for work orders")'));
  await switchUser(page, 'usr_e1', 'Марија Трајковска');
  await go(page, `#/work-orders/${id}`, '.wo-head');
  await page.click('button[data-action="decline"]');
  await page.fill('#f-reason', 'On leave this week');
  await submitDialog(page);
  await status(page, 'New');
  assert.ok(await page.isVisible('.warn-note:has-text("On leave this week")'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('list filters by fault category; unit profile creates a WO; mobile Macedonian WO page fits 390 px', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/work-orders', 'table.dt');
  await page.selectOption('#wo-cat', 'communication');
  await page.waitForURL(/category=communication/);
  const unit = await page.evaluate(() => { const r = window.__app.repo; return r.all('equipment').find((e) => e.lifecycle === 'installed').id; });
  await go(page, `#/units/${unit}`);
  await page.click('a:has-text("Create work order")');
  await page.waitForSelector('#wo-form');
  assert.deepEqual(errors, []);
  await ctx.close();
  const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { lang: null });
  const id = await m.page.evaluate(() => window.__app.repo.all('workOrders').find((w) => w.status === 'waiting_parts').id);
  await go(m.page, `#/work-orders/${id}`, '.wo-head');
  assert.ok(await m.page.isVisible('.wo-head-meta:has-text("Чека делови")'));
  const over = await m.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(over <= 0, `overflow ${over}px`);
  await m.ctx.close();
});
