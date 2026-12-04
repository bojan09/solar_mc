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

async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  await signIn(page);
  await page.waitForSelector('.kpi-value', { timeout: 30000 });
  return { page, ctx, errors };
}
const go = async (page, hash, sel = '.page-head') => { await page.goto(`${base}${hash}`); await page.waitForSelector(sel); };
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);
const submitDialog = (page) => page.click('dialog[open] button[type="submit"]');
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const asUser = (page, id, name) => switchUser(page, id, name);

test('scenario 9: simulated date makes PM due → preventive WO → checklist → complete → next occurrence', async () => {
  const { page, ctx, errors } = await open();
  const next = await ev(page, () => window.__app.repo.all('pmOccurrences').filter((o) => o.status === 'upcoming').sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]);
  const sim = new Date(Date.parse(`${next.dueDate}T00:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);
  await go(page, '#/maintenance');
  await page.click('button[data-action="simDate"]');
  await page.fill('#f-date', sim);
  await submitDialog(page);
  await toast(page, 'Simulated date set');
  await page.waitForSelector('.topbar .chip.warn:has-text("Simulated date")');
  const occ = await ev(page, (id) => window.__app.repo.get('pmOccurrences', id), next.id);
  assert.equal(occ.status, 'wo_created', 'evaluator ran after the date change');
  const wo = await ev(page, (id) => window.__app.repo.get('workOrders', id), occ.workOrderId);
  assert.equal(wo.type, 'preventive');

  await go(page, `#/work-orders/${wo.id}`, '[data-change="task"]');
  if (wo.assigneeId !== 'usr_admin') { await page.click('button[data-action="assign"]'); await page.selectOption('#f-assigneeId', 'usr_admin'); await submitDialog(page); await toast(page, 'Saved'); }
  await page.click('button[data-action="accept"]');
  await page.waitForSelector('button[data-action="start"]');
  if (await page.isVisible('#permit-ppe')) for (const k of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) await page.check(`#permit-${k}`);
  await page.click('button[data-action="start"]');
  await page.waitForSelector('button[data-action="complete"]');
  await page.click('button[data-action="addLabour"]');
  await page.fill('#f-hours', '2');
  await submitDialog(page);
  await page.waitForSelector('[data-role="wo-total"]');
  await page.click('button[data-action="complete"]');
  await page.fill('#f-completionNote', 'Planned service done per checklist; no defects found on site.');
  await submitDialog(page);
  await toast(page, 'unchecked tasks');
  const tasks = await page.$$eval('[data-change="task"]', (els) => els.map((e) => e.id));
  for (const id of tasks) { await page.check(`#${id}`); await page.waitForSelector(`#${id}:checked`); }
  await page.click('button[data-action="complete"]');
  await page.fill('#f-completionNote', 'Planned service done per checklist; no defects found on site.');
  await submitDialog(page);
  await page.waitForSelector('.wo-head-meta:has-text("Completed")');
  const after = await ev(page, (o) => {
    const r = window.__app.repo;
    return { done: r.get('pmOccurrences', o.id).status, next: r.all('pmOccurrences').find((x) => x.scheduleId === o.scheduleId && ['upcoming', 'due', 'overdue', 'wo_created'].includes(x.status))?.dueDate };
  }, occ);
  assert.equal(after.done, 'done');
  assert.ok(after.next > occ.dueDate, 'next occurrence scheduled');
  await go(page, '#/maintenance');
  await page.click('button[data-action="simClear"]');
  await toast(page, 'Back to the real date');
  assert.equal(await page.isVisible('.topbar .chip.warn'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('scenario 6: inspection fails → fault → admin creates follow-up WO with problem code → review', async () => {
  const { page, ctx, errors } = await open();
  const inv = await ev(page, () => window.__app.repo.all('positions').find((p) => p.code === 'SK01-A-INV01').id);
  await go(page, `#/positions/${inv}?tab=inspections`);
  await page.click('button[data-action="inspect"]');
  await page.selectOption('#f-templateId', 'ist_inv_q');
  await submitDialog(page);
  await page.waitForSelector('dialog[open] #f-assigneeId');
  await page.selectOption('#f-assigneeId', 'usr_e1');
  await submitDialog(page);
  await page.waitForSelector('.page-head h1:has-text("INS-")');
  const id = page.url().split('/').pop();

  await asUser(page, 'usr_e1', 'Марија Трајковска');
  await go(page, `#/inspections/${id}`, '.ins-items');
  const items = await ev(page, (x) => window.__app.repo.get('inspections', x).items.map((i) => i.id), id);
  for (const [i, it] of items.entries()) {
    await page.click(`label:has(#ans-${it}-${i === 0 ? 'fail' : 'pass'})`);
    await page.waitForSelector(`#ans-${it}-${i === 0 ? 'fail' : 'pass'}:checked`);
  }
  await page.click('button[data-action="submit"]');
  await submitDialog(page);
  await toast(page, 'failed items without a comment');
  await page.fill(`#cm-${items[0]}`, 'Door seal cracked at the bottom gland.');
  await page.press(`#cm-${items[0]}`, 'Tab');
  await page.waitForFunction((it) => !document.querySelector('.fail-note'), items[0]);
  await page.click('button[data-action="submit"]');
  await submitDialog(page);
  await toast(page, 'faults recorded');

  // V2.10: the failed item is a fault; the dispatcher creates its follow-up WO from the fault.
  await asUser(page, 'usr_admin', 'Александар Петровски');
  await go(page, `#/inspections/${id}`, 'a.mono:has-text("FLT-")');
  await page.click('a.mono:has-text("FLT-")');
  await page.click('button[data-action="fCreateWo"]');
  await submitDialog(page);
  await page.waitForSelector('.wo-head');
  const wo = await ev(page, (x) => { const r = window.__app.repo; const i = r.get('inspections', x); return r.get('workOrders', r.get('faults', i.faultIds[0]).woId); }, id);
  assert.equal(wo.type, 'inspection_followup');
  assert.equal(wo.problemCode, 'P09');
  await page.waitForSelector(`.wo-head:has-text("${wo.number}")`);
  assert.equal(await page.inputValue('#dg-problemCode'), 'P09');
  await go(page, `#/inspections/${id}`);
  await page.click('button[data-action="review"]');
  await submitDialog(page);
  await toast(page, 'Inspection reviewed');
  await page.waitForSelector('.page-head .sub:has-text("Reviewed")');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('templates and bulk apply: new PM template applied to three inverters with a default technician', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/maintenance?tab=templates', 'table.dt');
  await page.click('button[data-action="newTemplate"]');
  await submitDialog(page); // V2.8: plan type step (preventive)
  await page.waitForSelector('dialog[open] #f-intervalN');
  await page.fill('#f-name', 'Thermography of AC terminals');
  await page.fill('#f-intervalN', '6');
  await page.selectOption('#f-intervalUnit', 'month');
  await page.fill('#f-tasks', 'Thermal image of AC terminals\nCompare with last image');
  await submitDialog(page);
  await toast(page, 'Plan saved');
  await page.waitForSelector('h1:has-text("Thermography of AC terminals")');
  const tpl = await ev(page, () => window.__app.repo.all('pmTemplates').find((t) => t.name === 'Thermography of AC terminals').id);
  const site = await ev(page, () => window.__app.repo.all('positions').find((p) => p.code === 'KV01').id);
  await go(page, `#/maintenance/apply?template=${tpl}&site=${site}`, '#ap-form');
  const boxes = await page.$$('#ap-form input[name="pos"]:not(:disabled)');
  for (const b of boxes.slice(0, 3)) await b.check();
  await page.waitForSelector('[data-role="sel-count"]:has-text("3 selected")');
  await page.selectOption('#ap-tech', 'usr_e3');
  await page.click('#ap-form button[type="submit"]');
  await toast(page, '3 schedules created');
  const r = await ev(page, (t) => { const repo = window.__app.repo; const s = repo.where('pmSchedules', (x) => x.templateId === t); return { n: s.length, tech: s.every((x) => x.assigneeId === 'usr_e3'), occ: repo.where('pmOccurrences', (o) => o.templateId === t).length }; }, tpl);
  assert.deepEqual(r, { n: 3, tech: true, occ: 3 });
  await go(page, `#/maintenance/apply?template=${tpl}&site=${site}`, '#ap-form');
  assert.equal(await page.$$eval('#ap-form tbody .badge', (b) => b.length), 3, 'already scheduled marked');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('inspection template editor adds items; employees see PM read-only; mobile inspection has no overflow', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/inspections/templates/ist_string', 'form[data-submit="addItem"]');
  await page.fill('#it-text', 'String label present and legible');
  await page.selectOption('#it-code', 'P09');
  await page.click('form[data-submit="addItem"] button[type="submit"]');
  await page.waitForSelector('td:has-text("String label present and legible")');
  await asUser(page, 'usr_e2', 'Горан Николовски');
  await go(page, '#/maintenance');
  assert.equal(await page.isVisible('button[data-action="simDate"]'), false);
  assert.equal(await page.isVisible('a:has-text("Apply plan")'), false);
  assert.deepEqual(errors, []);
  await ctx.close();

  const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const id = await ev(m.page, () => window.__app.repo.all('inspections').find((i) => i.status === 'in_progress').id);
  await go(m.page, `#/inspections/${id}`, '.ins-items');
  const overflow = await m.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, `overflow ${overflow}`);
  const h = await m.page.$eval('.seg label', (l) => l.getBoundingClientRect().height);
  assert.ok(h >= 40, `tap target ${h}`);
  await m.ctx.close();
});
