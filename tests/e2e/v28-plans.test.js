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
const ev = (page, fn, arg) => page.evaluate(fn, arg);

test('new category plan for transformers → apply to all → plan page shows schedules and history', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/maintenance?tab=templates', 'table.dt');
  await page.click('button[data-action="newTemplate"]');
  await page.selectOption('#f-planType', 'preventive');
  await submitDialog(page);
  await page.waitForSelector('dialog[open] #f-intervalN');
  await page.fill('#f-name', 'Transformer oil analysis');
  await page.selectOption('#f-targetKind', 'device');
  await page.selectOption('#f-typeId', 'type_transformer');
  await page.fill('#f-intervalN', '2');
  await page.selectOption('#f-intervalUnit', 'year');
  await page.fill('#f-tasks', 'Take oil sample\nSend to laboratory');
  await submitDialog(page);
  await toast(page, 'Plan saved');
  await page.waitForSelector('h1:has-text("Transformer oil analysis")');
  assert.ok(await page.isVisible('.sub:has-text("Every 2 years")'));
  assert.ok(await page.isVisible('.banner:has-text("5 matching position(s)")'));
  await page.click('.banner a:has-text("Add them")');
  await page.waitForSelector('#ap-form');
  const boxes = await page.$$eval('#ap-form input[name="pos"]', (els) => els.map((e) => ({ v: e.value, c: e.checked })));
  assert.equal(boxes.length, 5);
  assert.ok(boxes.every((b) => b.c && b.v.startsWith('pos_dev_') && b.v.endsWith('_tr1')), JSON.stringify(boxes));
  await page.fill('#ap-anchor', '2027-02-01');
  await page.click('#ap-form button[type="submit"]');
  await toast(page, '5 schedules created');
  await page.waitForSelector('h1:has-text("Transformer oil analysis")');
  assert.equal(await page.isVisible('.banner'), false);
  const occ = await ev(page, () => { const t = window.__app.repo.all('pmTemplates').find((x) => x.name === 'Transformer oil analysis'); return window.__app.repo.where('pmOccurrences', (o) => o.templateId === t.id).length; });
  assert.equal(occ, 5, 'evaluator created the first occurrences');
  assert.equal(await page.locator('table.dt').nth(1).locator('tbody tr').count(), 5);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('calendar: month grid with planned dates, filters, day list; inspection plan issues an inspection', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/maintenance?tab=calendar', '.cal-grid');
  assert.ok(await page.isVisible('.cal-title:has-text("December 2026")') || await page.isVisible('.cal-title'));
  // Months ahead show projected (planned) items from recurring plans.
  await go(page, '#/maintenance?tab=calendar&month=2027-05', '.cal-grid');
  await page.click('a[aria-label="Next month"]');
  await page.waitForSelector('.cal-title:has-text("June 2027")');
  await page.waitForSelector('.cal-grid .cal-s-planned');
  await page.selectOption('select[data-key="type"]', 'inspection');
  await page.waitForFunction(() => location.hash.includes('type=inspection'));
  await page.waitForSelector('.cal-grid');
  const kinds = await page.$$eval('.cal-grid .cal-item', (els) => [...new Set(els.map((e) => [...e.classList].find((c) => c.startsWith('cal-k-'))))]);
  assert.deepEqual(kinds.filter(Boolean), kinds.length ? ['cal-k-inspection'] : []);
  // Day list for the first SK01 inverter inspection due date.
  const due = await ev(page, () => window.__app.repo.where('pmOccurrences', (o) => o.templateId === 'pmt_ins_inv_q').map((o) => o.dueDate).sort()[0]);
  await go(page, `#/maintenance?tab=calendar&month=${due.slice(0, 7)}&day=${due}`, '#cal-day');
  assert.ok(await page.isVisible('#cal-day .cal-row-kind:has-text("Inspection")'));
  // Issue the inspection from the plan page. The scheduler issues work 7 days ahead by itself, so depending on today's date
  // every occurrence of the plan may already have its inspection: then the issued one is checked instead.
  await go(page, '#/maintenance/plans/pmt_ins_inv_q');
  assert.ok(await page.isVisible('.sub .badge:has-text("Inspection")'));
  let number;
  if (await page.locator('button[data-action="planCreateWork"]').count()) {
    await page.click('button[data-action="planCreateWork"] >> nth=0');
    const t = await page.waitForSelector('.toast:has-text("Inspection INS-")');
    number = (await t.textContent()).match(/INS-\d+/)[0];
  } else {
    number = await ev(page, () => { const r = window.__app.repo; const o = r.where('pmOccurrences', (x) => x.templateId === 'pmt_ins_inv_q' && x.inspectionId)[0]; return r.get('inspections', o.inspectionId).number; });
  }
  await page.click(`a:has-text("${number}") >> nth=0`);
  await page.waitForSelector(`h1:has-text("${number}")`);
  assert.ok(await page.isVisible('a[href="#/maintenance/plans/pmt_ins_inv_q"]'), 'inspection links back to the plan');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('corrective plan dialog and per-plant compliance; Macedonian mobile calendar at 390 px', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/maintenance?tab=templates', 'table.dt');
  await page.click('button[data-action="newTemplate"]');
  await page.selectOption('#f-planType', 'corrective');
  await submitDialog(page);
  await page.waitForSelector('dialog[open] #f-priority');
  assert.equal(await page.isVisible('dialog[open] #f-intervalN'), false, 'one-off: no interval');
  await page.fill('#f-name', 'Replace fence section');
  await page.selectOption('#f-targetKind', 'site');
  await page.selectOption('#f-priority', 'high');
  await page.fill('#f-tasks', 'Remove damaged section\nInstall new section');
  await submitDialog(page);
  await page.waitForSelector('h1:has-text("Replace fence section")');
  assert.ok(await page.isVisible('.sub:has-text("One-off")'));
  await go(page, '#/maintenance', '.kpi-grid');
  assert.ok(await page.isVisible('h2:has-text("On-time rate by plant")'));
  await ctx.close();
  const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { lang: 'mk' });
  await go(m.page, '#/maintenance?tab=calendar', '.cal-agenda');
  assert.equal(await m.page.isVisible('.cal-grid'), false);
  assert.ok(await m.page.isVisible('.cal-agenda li'));
  assert.ok(await m.page.isVisible('.tabs a:has-text("Календар"), [role="tab"]:has-text("Календар"), a:has-text("Календар")'));
  const overflow = await m.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(overflow, false);
  assert.deepEqual([...errors, ...m.errors], []);
  await m.ctx.close();
});
