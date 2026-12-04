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

async function open(user = 'usr_admin', opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', ...opts });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await prepareContext(ctx, 'en');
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
const navKeys = (page) => page.$$eval('.sidebar a[data-nav]', (a) => a.map((x) => x.dataset.nav));

test('module access: technician menu hides purchasing, employees and activity; URLs show No access', async () => {
  const { page, ctx, errors } = await open('usr_e1');
  const keys = await navKeys(page);
  for (const k of ['suppliers', 'purchaseOrders', 'employees', 'roles', 'activity']) assert.equal(keys.includes(k), false, k);
  // V2.11: technicians are a field role — a short menu (other pages stay reachable by link).
  for (const k of ['myWork', 'workOrders', 'inspections', 'equipment', 'scan', 'report']) assert.ok(keys.includes(k), k);
  for (const k of ['pm', 'inventory']) assert.equal(keys.includes(k), false, k);
  for (const h of ['#/suppliers', '#/purchase-orders', '#/employees', '#/roles', '#/activity']) {
    await go(page, h, '.empty-state[role="alert"]');
    assert.match(await page.textContent('main'), /No access/, h);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('employee lifecycle: create → change role → deactivate with reason → cannot sign in; history keeps the name', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/employees', 'table.dt');
  await page.click('button[data-action="newEmployee"]');
  await page.fill('#f-name', 'Петар Тестовски');
  await page.fill('#f-email', 'not-an-email');
  await submitDialog(page);
  await page.waitForSelector('#f-email-err:has-text("valid email")');
  await page.fill('#f-email', 'p.testovski@sonce.example');
  await page.fill('#f-employeeNo', 'E-077');
  await page.selectOption('#f-departmentId', 'dep_om');
  await submitDialog(page);
  await toast(page, 'Employee created');
  await page.waitForSelector('h1:text-is("Петар Тестовски")');
  await page.click('button[data-action="role"]');
  await page.selectOption('#f-role', 'maintenance_coordinator');
  await submitDialog(page);
  await page.waitForSelector('.page-head .sub:has-text("Maintenance coordinator")');
  await page.click('button[data-action="toggleActive"]');
  await page.fill('#f-reason', 'Probationary period ended');
  await submitDialog(page);
  await toast(page, 'Employee deactivated');
  await page.waitForSelector('.page-head .sub:has-text("Inactive")');
  assert.ok((await page.textContent('main')).includes('Probationary period ended'));

  // Deactivate a technician with work history: they disappear from sign-in, their name stays on WOs.
  const wo = await page.evaluate(() => window.__app.repo.all('workOrders').find((w) => w.assigneeId === 'usr_e2' && ['completed', 'closed'].includes(w.status)));
  await go(page, '#/employees/usr_e2');
  await page.click('button[data-action="toggleActive"]');
  await page.fill('#f-reason', 'Moved to another company');
  await submitDialog(page);
  await toast(page, 'Employee deactivated');
  await go(page, `#/work-orders/${wo.id}`, '.wo-head');
  assert.ok((await page.textContent('main')).includes('Горан Николовски'));
  await page.click('[data-menu="user"]');
  await page.click('[data-action="signOut"]');
  await page.waitForSelector('#login-user');
  const options = await page.$$eval('#login-user option', (o) => o.map((x) => x.value));
  assert.equal(options.includes('usr_e2'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('self-protection: no deactivate or role change on your own profile', async () => {
  const { page, ctx } = await open();
  await go(page, '#/employees/usr_admin');
  assert.equal(await page.isVisible('button[data-action="toggleActive"]'), false);
  assert.equal(await page.isVisible('button[data-action="role"]'), false);
  await ctx.close();
});

test('role matrix change applies at once: granting "View activity log" to technicians shows the menu item', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/roles', 'table.matrix');
  assert.equal(await page.isDisabled('#rc-admin-viewAudit'), true, 'admin column locked');
  await page.check('#rc-technician-viewAudit');
  await toast(page, 'Permission updated');
  await page.uncheck('#rf-technician'); // full menu (field mode shows a fixed short list)
  await page.waitForFunction(() => window.__app.repo.all('orgs')[0].settings.roles.technician.field === false);
  await switchUser(page, 'usr_e1', 'Марија Трајковска');
  assert.ok((await navKeys(page)).includes('activity'));
  await go(page, '#/activity', 'select');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('per-employee override: deny "Create work orders" for one technician', async () => {
  const { page, ctx } = await open();
  await go(page, '#/employees/usr_e3?tab=permissions', 'table.perm');
  await page.selectOption('#ov-createWO', '0');
  await toast(page, 'Saved');
  await switchUser(page, 'usr_e3', 'Елена Димитрова');
  await go(page, '#/work-orders');
  assert.equal(await page.isVisible('.page-actions a[href="#/work-orders/new"]'), false);
  await ctx.close();
});

test('departments and mobile list', async () => {
  const { page, ctx } = await open();
  await go(page, '#/employees?tab=departments', 'table.dt');
  await page.click('button[data-action="newDept"]');
  await page.fill('#f-name', 'Безбедност');
  await page.selectOption('#f-headId', 'usr_mm1');
  await submitDialog(page);
  await page.waitForSelector('td:text-is("Безбедност")');
  await ctx.close();
  const m = await open('usr_admin', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const h of ['#/employees', '#/roles', '#/employees/usr_e1?tab=permissions']) {
    await go(m.page, h);
    assert.ok(await m.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), h);
  }
  await m.ctx.close();
});
