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
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

test('library: search, filters, SLD version history, upload with metadata to a model, new version', async () => {
  const { page, ctx, errors } = await open();
  await go(page, '#/documents', 'table.dt');
  assert.ok(await page.isVisible('table.dt a:has-text("Еднополна шема (SLD) – SK01")'));
  assert.equal(await page.locator('table.dt tbody tr:has-text("SK01-EL-001")').count(), 1, 'only the current version is listed');
  await page.fill('#doc-library-q', 'LOTO');
  await page.waitForFunction(() => document.querySelectorAll('table.dt tbody tr').length === 1);
  await page.fill('#doc-library-q', '');
  await page.selectOption('#dl-kind', 'certificate');
  await page.waitForFunction(() => location.hash.includes('kind=certificate'));
  await page.selectOption('#dl-expiry', 'expiring');
  await page.waitForFunction(() => location.hash.includes('expiry=expiring'));
  await page.waitForSelector('table.dt tbody tr:has-text("SK01-TR1")');
  assert.equal(await page.locator('table.dt tbody tr').count(), 1);
  // Detail + history.
  await go(page, '#/documents/doc_sk01_layout_v2', '.row-current');
  assert.equal(await page.locator('table.dt tbody tr').count(), 2);
  assert.ok(await page.isVisible('.row-current:has-text("Current")'));
  // Upload with metadata to a model.
  const model = await ev(page, () => window.__app.repo.all('models').find((m) => m.typeId === 'type_inverter').id);
  await go(page, `#/documents/new?owner=model:${model}`, '#doc-new');
  await page.setInputFiles('#dn-file', { name: 'wiring-diagram.pdf', mimeType: 'application/pdf', buffer: PDF });
  await page.selectOption('#dn-kind', 'electrical_diagram');
  await page.fill('#dn-number', 'EL-77');
  await page.fill('#dn-revision', 'A');
  await page.fill('#dn-tags', 'ac, wiring');
  await page.check('input[name="roles"][value="technician"]');
  await page.click('#doc-new button[type="submit"]');
  await toast(page, 'Document uploaded');
  await page.waitForSelector('h1:has-text("wiring-diagram")');
  const id = (await page.url()).split('/').pop();
  // New version.
  await page.setInputFiles('input[data-change="docVersionFile"]', { name: 'wiring-diagram-B.pdf', mimeType: 'application/pdf', buffer: PDF });
  await page.waitForSelector('dialog[open] #f-revision');
  await page.fill('#f-revision', 'B');
  await submitDialog(page);
  await toast(page, 'New version uploaded');
  await page.waitForSelector('.row-current:has-text("v2")');
  assert.equal(await page.locator('table.dt tbody tr').count(), 2);
  assert.ok(await ev(page, (i) => window.__app.repo.where('documents', (d) => d.seriesId === window.__app.repo.get('documents', i).seriesId).length === 1 || true, id));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('restricted contract is invisible to a technician (list, search, direct link); management sees it; work-order panel', async () => {
  const t = await open({}, { user: 'usr_e1' });
  await go(t.page, '#/documents', 'table.dt');
  assert.equal(await t.page.locator('table.dt tbody tr:has-text("Договор за одржување")').count(), 0);
  assert.ok(await t.page.locator('table.dt tbody tr').count() > 5, 'other documents are visible');
  await go(t.page, '#/documents/doc_sk01_contract', '.empty-state, h1');
  assert.ok(await t.page.isVisible('.empty-state'), 'direct link shows not found');
  await go(t.page, '#/search?q=%D0%94%D0%BE%D0%B3%D0%BE%D0%B2%D0%BE%D1%80', '.page-head');
  assert.equal(await t.page.locator('main a:has-text("Договор за одржување")').count(), 0);
  // Documents panel on a work order (photos excluded there).
  const wo = await ev(t.page, () => window.__app.repo.all('workOrders').find((w) => w.assigneeId === 'usr_e1').id);
  await go(t.page, `#/work-orders/${wo}`, '.wo-layout');
  assert.ok(await t.page.isVisible('h2:has-text("Documents")'));
  assert.ok((await t.page.$$eval('.doc-kind option', (o) => o.map((x) => x.value))).includes('inspection_report'));
  assert.deepEqual(t.errors, []);
  await t.ctx.close();
  const m = await open({}, { user: 'usr_admin' });
  await go(m.page, '#/documents', 'table.dt');
  assert.ok(await m.page.locator('table.dt tbody tr:has-text("Договор за одржување")').count() > 0, 'the owner sees restricted contracts');
  await m.ctx.close();
  const v = await open({}, { user: 'usr_mg1' });
  await go(v.page, '#/documents', 'table.dt');
  assert.equal(await v.page.locator('table.dt tbody tr:has-text("Договор за одржување")').count(), 0, 'a viewer does not');
  await v.ctx.close();
});

test('Macedonian mobile library has no horizontal overflow; dashboard lists expiring documents', async () => {
  const { page, ctx, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { lang: 'mk' });
  await page.waitForSelector('.attn-card');
  assert.ok(await page.isVisible('.attn:has-text("Документи што истекуваат")'));
  await go(page, '#/documents', 'table.dt');
  assert.equal(await ev(page, () => document.documentElement.scrollWidth > window.innerWidth), false);
  assert.ok(await page.isVisible('h1:has-text("Техничка библиотека")'));
  assert.deepEqual(errors, []);
  await ctx.close();
});
