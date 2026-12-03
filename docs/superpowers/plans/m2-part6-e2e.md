# M2 Part 6 — Browser scenarios and close-out (Tasks 14–15)

### Task 14: Scenario tests (spec §9: scenarios 1–5 and 7)

**File:** `tests/e2e/m2-core-loop.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';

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
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  await page.waitForSelector('.kpi-value', { timeout: 30000 });
  return { page, ctx, errors };
}
async function asUser(page, id, name) {
  await page.click('[data-menu="user"]');
  await page.click(`[data-user="${id}"]`);
  await page.waitForSelector(`.userbtn:has-text("${name}")`);
}
const go = async (page, hash, sel = '.page-head') => { await page.goto(`${base}${hash}`); await page.waitForSelector(sel); };
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);
const submitDialog = (page) => page.click('dialog[open] button[type="submit"]');
const ev = (page, fn, arg) => page.evaluate(fn, arg);

// An operational SK01 inverter (Huawei) with no active work order.
const pickInverter = (page) => ev(page, () => {
  const a = window.__app;
  const active = new Set(a.repo.all('workOrders').filter((w) => ['open', 'assigned', 'in_progress', 'on_hold'].includes(w.status)).map((w) => w.positionId));
  const p = a.repo.all('positions').filter((x) => x.kind === 'inverter' && x.code.startsWith('SK01') && !active.has(x.id))
    .find((x) => { const i = a.repo.all('installations').find((n) => n.positionId === x.id && !n.to); return a.repo.get('equipment', i.equipmentId).status === 'operational'; });
  return { id: p.id, code: p.code };
});
const stockOf = (page, partId) => ev(page, (id) => window.__app.repo.all('stockMovements').filter((m) => m.partId === id).reduce((s, m) => s + m.qty, 0), partId);

test('scenarios 1–3 and 7: report → assign → permit → diagnose → parts → labour → complete', async () => {
  const { page, ctx, errors } = await open();
  const inv = await pickInverter(page);

  // 1. Employee scans the inverter label and reports the fault.
  await asUser(page, 'usr_e1', 'Marija Trajkovska');
  await go(page, `#/q/${inv.id}`, `h1:text-is("${inv.code}")`);
  await page.click('a:has-text("Report fault")');
  await page.waitForSelector('#wo-form');
  assert.equal(await page.inputValue('#nw-inv'), inv.id);
  assert.equal(await page.isVisible('#nw-assignee'), false, 'employees cannot assign by default');
  await page.fill('#nw-title', 'Inverter fan very loud, heatsink hot');
  await page.selectOption('#nw-problem', 'P11');
  await page.check('input[name="markNotWorking"]');
  await page.click('#wo-form button[type="submit"]');
  await page.waitForSelector('.stepper');
  const woUrl = page.url();
  const number = (await page.textContent('h1 .mono')).trim();
  assert.match(number, /^WO-\d{6}$/);
  assert.ok((await page.textContent('.page-head .sub')).includes('Open'));
  assert.equal(await page.isVisible('button[data-action="assign"]'), false);

  // 2. Admin assigns it.
  await asUser(page, 'usr_admin', 'Aleksandar Petrovski');
  await page.goto(woUrl);
  await page.waitForSelector('button[data-action="assign"]');
  await page.click('button[data-action="assign"]');
  await page.selectOption('#f-assigneeId', 'usr_e1');
  await submitDialog(page);
  await page.waitForSelector('.page-head .sub:has-text("Assigned")');

  // 3. Technician: permit, start, diagnosis, part, labour, completion.
  await asUser(page, 'usr_e1', 'Marija Trajkovska');
  await page.goto(woUrl);
  await page.waitForSelector('button[data-action="start"]');
  await page.click('button[data-action="start"]');
  await toast(page, 'Complete the permit-to-work checklist first.');
  for (const k of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) {
    await page.check(`#permit-${k}`);
    await page.waitForFunction((id) => document.getElementById(id)?.checked, `permit-${k}`);
  }
  await page.click('button[data-action="start"]');
  await page.waitForSelector('.page-head .sub:has-text("In progress")');

  await page.click('button[data-action="complete"]');
  await page.fill('#f-completionNote', 'Too early');
  await submitDialog(page);
  await toast(page, 'Cannot complete yet');

  await page.selectOption('#dg-causeCode', 'C01');
  await page.selectOption('#dg-remedyCode', 'R01');
  await page.fill('#dg-findings', 'Fan bearing worn, airflow reduced.');
  await page.click('form[data-submit="diagnosis"] button[type="submit"]');
  await toast(page, 'Saved');

  const before = await stockOf(page, 'part_hua_fan_01');
  await page.click('button[data-action="issuePart"]');
  await page.selectOption('#f-partId', 'part_hua_fan_01');
  await page.fill('#f-qty', '1');
  await submitDialog(page);
  await page.waitForSelector('td:has-text("Huawei SUN2000 external fan")');
  assert.equal(await stockOf(page, 'part_hua_fan_01'), before - 1);

  await page.click('button[data-action="addLabour"]');
  await page.fill('#f-hours', '1.5');
  await submitDialog(page);
  await page.waitForSelector('td:has-text("1.5 h")');
  assert.match(await page.textContent('[data-role="wo-total"]'), /6.?6|6,600|6\.600/);

  await page.click('button[data-action="complete"]');
  await page.fill('#f-completionNote', 'Replaced the worn fan, cleaned the air path and ran 30 minutes at full load; temperatures normal.');
  assert.equal(await page.inputValue('#f-restore'), 'yes');
  await submitDialog(page);
  await page.waitForSelector('.page-head .sub:has-text("Completed")');
  assert.ok(await page.isVisible('h2:has-text("Completion report")'));

  // Equipment back to operational; the repair shows in the unit lifecycle.
  await go(page, `#/positions/${inv.id}`);
  assert.ok((await page.textContent('.page-head .sub')).includes('Operational'));
  await page.click('dd a.mono');
  await page.waitForSelector('h1.mono');
  await page.click('.tabs a:text-is("Lifecycle")');
  await page.waitForSelector(`.timeline :text("${number}")`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('scenarios 4–5: employee requests replacement, admin approves, histories preserved, new QR identity', async () => {
  const { page, ctx, errors } = await open();
  const inv = await pickInverter(page);
  const oldUnit = await ev(page, (pid) => { const a = window.__app; const i = a.repo.all('installations').find((n) => n.positionId === pid && !n.to); return a.repo.get('equipment', i.equipmentId); }, inv.id);

  await asUser(page, 'usr_e2', 'Goran Nikolovski');
  await go(page, `#/positions/${inv.id}`);
  await page.click('button[data-action="replace"]');
  await page.waitForSelector('dialog[open] .warn-note');
  await page.fill('#f-serial', 'HV21E2E000001');
  await page.fill('#f-reason', 'Power stage failure confirmed');
  await submitDialog(page);
  await toast(page, 'Request sent for administrator approval');
  await go(page, '#/approvals');
  assert.ok(await page.isVisible('text=Waiting for an administrator decision'));
  assert.equal(await page.isVisible('button[data-action="approve"]'), false);

  await asUser(page, 'usr_admin', 'Aleksandar Petrovski');
  await go(page, '#/approvals');
  const cardSel = `.card:has(a.mono:text-is("${inv.code}"))`;
  await page.click(`${cardSel} button[data-action="approve"]`);
  await submitDialog(page);
  await toast(page, 'Request approved');

  await go(page, `#/positions/${inv.id}`);
  await page.waitForSelector('dd a.mono:text-is("HV21E2E000001")');
  const newUnitId = await ev(page, (pid) => { const a = window.__app; return a.repo.all('installations').find((n) => n.positionId === pid && !n.to).equipmentId; }, inv.id);
  assert.notEqual(newUnitId, oldUnit.id);

  await go(page, `#/units/${oldUnit.id}?tab=lifecycle`);
  await page.waitForSelector('.timeline :text("Replaced at")');
  assert.ok((await page.textContent('.page-head .sub')).includes('Under RMA'));
  await go(page, `#/units/${newUnitId}?tab=qr`);
  assert.ok((await page.textContent('.qr-panel')).includes(newUnitId));
  await go(page, `#/positions/${inv.id}?tab=qr`);
  assert.ok((await page.textContent('.qr-panel')).includes(inv.id), 'position QR is unchanged by the replacement');
  await go(page, '#/activity', 'table.dt');
  assert.ok((await page.textContent('table.dt')).includes('HV21E2E000001'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('fault rule "ask": marking Not working offers a prefilled work order', async () => {
  const { page, ctx } = await open();
  const inv = await pickInverter(page);
  await go(page, `#/positions/${inv.id}`);
  await page.click('button[data-action="changeStatus"]');
  await page.selectOption('#f-status', 'not_working');
  await page.fill('#f-reason', 'Offline since morning');
  await submitDialog(page);
  await page.waitForSelector('dialog[open] h2:has-text("Create a work order?")');
  await submitDialog(page);
  await page.waitForSelector('#wo-form');
  assert.equal(await page.inputValue('#nw-inv'), inv.id);
  assert.equal(await page.isChecked('input[name="markNotWorking"]'), true);
  await ctx.close();
});

test('QR scan page resolves codes; unknown codes are rejected; download controls present', async () => {
  const { page, ctx } = await open();
  await go(page, '#/scan');
  await page.fill('#scan-code', 'nope');
  await page.click('form[data-submit="manual"] button');
  await toast(page, 'No record matches this code.');
  await page.click('.demo-list button >> nth=0');
  await page.waitForSelector('.tabs');
  const inv = await pickInverter(page);
  await go(page, `#/positions/${inv.id}?tab=qr`);
  assert.ok(await page.isVisible('.qr-img svg'));
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('button[data-action="qrSvg"]')]);
  assert.match(download.suggestedFilename(), /^qr-SK01-.*\.svg$/);
  await ctx.close();
});

test('work order list chips, dashboard maintenance KPIs, mobile report form', async () => {
  const { page, ctx } = await open();
  const openCount = Number((await page.locator('.kpi', { hasText: 'Open work orders' }).locator('.kpi-value').textContent()).replace(/\D/g, ''));
  assert.ok(openCount >= 10);
  await page.click('.kpi:has-text("Overdue")');
  await page.waitForSelector('.chips button[aria-pressed="true"]:has-text("Overdue")');
  await page.click('.chips button:has-text("Completed")');
  await page.waitForSelector('[data-role="range"]');
  assert.match(await page.textContent('[data-role="range"]'), /of \d{2,}/);
  await ctx.close();

  const m = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await m.page.click('.bottomnav a[href="#/work-orders/new"]');
  await m.page.waitForSelector('#wo-form');
  const overflow = await m.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, `overflow ${overflow}`);
  await m.ctx.close();
});
```

- [ ] Run `npm run test:e2e`. Every scenario must pass; fix root causes and never weaken assertions.
- [ ] Take screenshots (WO detail at 1440, report form at 390, approvals, QR tab) and review them visually.
- [ ] Commit: `test(e2e): M2 core-loop scenarios`.

### Task 15: Docs and push
- [ ] Append "Deviations found during execution" to `2026-12-03-m2-core-loop.md`.
- [ ] Run `npm test` and `npm run test:e2e`; both must pass.
- [ ] `git push -u origin ccr-ea0799a0-7whc3n`.
