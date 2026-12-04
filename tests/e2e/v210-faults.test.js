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
// 1×1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('technician reports a panel fault by code with a photo; dispatcher groups panel faults into one WO on the string', async () => {
  const { page, ctx, errors } = await open();
  const panels = await page.evaluate(() => {
    const r = window.__app.repo;
    const s = r.all('positions').find((p) => p.kind === 'string' && p.code.startsWith('SK01-A-INV01-S05'));
    return { string: s.code, stringId: s.id, codes: r.all('positions').filter((p) => p.parentId === s.id).map((p) => p.code).sort().slice(0, 2) };
  });
  await switchUser(page, 'usr_e1', 'Марија Трајковска');
  for (const code of panels.codes) {
    await go(page, '#/faults/new', '#fault-form');
    await page.fill('#fr-code', code);
    await page.press('#fr-code', 'Tab');
    await page.waitForSelector(`#fault-form .mono:text-is("${code}")`);
    await page.fill('#fr-title', 'Cracked glass after hail');
    await page.check('input[name="severity"][value="major"]');
    await page.selectOption('#fr-cat', 'mechanical');
    await page.fill('#fr-rec', 'Replace panel');
    await page.setInputFiles('input[data-change="fPhoto"]', { name: 'crack.png', mimeType: 'image/png', buffer: PNG });
    await page.waitForSelector('#fault-form .thumb img');
    await page.click('#fault-form button[type="submit"]');
    await page.waitForSelector('.page-head .sub:has-text("FLT-")');
    assert.ok(await page.isVisible('td:has-text("crack.png"), button:has-text("crack.png")'));
  }
  await switchUser(page, 'usr_admin');
  await go(page, '#/faults?status=new', '#faults');
  for (const code of panels.codes) await page.check(`#faults tr:has(td:text-is("${code}")) input[data-change="fqSel"]`);
  await page.waitForSelector('text=2 selected');
  await page.click('button[data-action="fqCreateWo"]');
  await submitDialog(page);
  await page.waitForSelector('.wo-head');
  assert.ok(await page.isVisible(`.wo-head-asset a:text-is("${panels.string}")`), 'WO sits on the common string');
  const st = await page.evaluate((s) => window.__app.repo.where('faults', (f) => f.positionId && window.__app.repo.get('positions', f.positionId).parentId === s).map((f) => f.status), panels.stringId);
  assert.ok(st.length === 2 && st.every((x) => x === 'wo_created'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('condition report on a unit raises a fault; the history tab and dashboard tile show it', async () => {
  const { page, ctx, errors } = await open();
  const eq = await page.evaluate(() => window.__app.repo.all('equipment').find((e) => e.lifecycle === 'installed' && e.assetCode.startsWith('INV')).id);
  await go(page, `#/units/${eq}?tab=condition`, '.feed, .empty-state');
  await page.click('button[data-action="conditionReport"]');
  await page.selectOption('#f-rating', '2');
  await page.fill('#f-observations', 'Corroded AC terminals and a damaged door seal.');
  await submitDialog(page);
  await toast(page, 'fault FLT-');
  await page.waitForSelector('.feed li:has-text("Condition report")');
  assert.ok(await page.isVisible('.page-head .sub .badge:has-text("Poor")'));
  await go(page, '#/', '.kpi');
  await page.click('.attn:has-text("Faults to triage")');
  await page.waitForSelector('#faults');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('templates are Routine/Preventive with fail severity and recommendation; viewer sees faults read-only', async () => {
  const { page, ctx, errors } = await open();
  const tpl = await page.evaluate(() => window.__app.repo.all('inspectionTemplates')[0].id);
  await go(page, `#/inspections/templates/${tpl}`);
  assert.ok(await page.isVisible('.page-head .sub .badge:has-text("Routine"), .page-head .sub .badge:has-text("Preventive")'));
  await page.fill('#it-text', 'Cable trays closed');
  await page.selectOption('#it-sev', 'minor');
  await page.fill('#it-rec', 'Close and fix the cover');
  await page.click('form[data-submit="addItem"] button[type="submit"]');
  await page.waitForSelector('td:has-text("Close and fix the cover")');
  await ctx.close();
  const v = await open({}, { user: 'usr_v1' });
  await go(v.page, '#/faults?status=all', '#faults');
  assert.equal(await v.page.locator('a:has-text("Report fault")').count(), 0);
  assert.equal(await v.page.locator('input[data-change="fqSel"]').count(), 0);
  assert.deepEqual(errors, []);
  await v.ctx.close();
});

test('Macedonian mobile: fault form and queue fit 390 px', async () => {
  const { page, ctx, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { lang: null, user: 'usr_e1' });
  await page.click('.bottomnav a[href="#/faults/new"]');
  await page.waitForSelector('h1:has-text("Пријави дефект")');
  for (const hash of ['#/faults/new', '#/faults?status=all']) {
    await go(page, hash, '.page-head');
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(over <= 0, `${hash}: overflow ${over}px`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});
