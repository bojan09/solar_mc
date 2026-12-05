import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn, act } from './helpers.js';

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
const ev = (page, fn, arg) => page.evaluate(fn, arg);
import { readFile } from 'node:fs/promises';

const download = async (page, click) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: dl.suggestedFilename(), buf: await readFile(await dl.path()) };
};
const isPdf = (buf) => buf.slice(0, 5).toString('latin1') === '%PDF-' && buf.slice(-8).toString('latin1').includes('%%EOF');
const pages = (buf) => (buf.toString('latin1').match(/\/Type \/Page /g) || []).length;

test('owner: PDF profiles from the station, unit, work order and inspection pages', async () => {
  const { page, ctx, errors } = await open();
  const ids = await ev(page, () => { const r = window.__app.repo; return {
    st: r.all('positions').find((p) => p.code === 'SK01-TR1').id,
    unit: r.all('equipment').find((e) => e.assetCode && r.all('workOrders').some((w) => w.equipmentId === e.id)).id,
    wo: r.all('workOrders').find((w) => r.all('costLines').some((c) => c.workOrderId === w.id)).id,
    ins: r.all('inspections')[0].id }; });
  const seen = [];
  for (const [hash, selector] of [[`#/stations/${ids.st}`, 'h1:has-text("SK01-TR1")'], [`#/units/${ids.unit}`, 'h1'], [`#/work-orders/${ids.wo}`, '.wo-head'], [`#/inspections/${ids.ins}`, 'h1']]) {
    await page.goto(`${base}${hash}`);
    await page.waitForSelector(selector);
    const f = await download(page, () => act(page, 'button[data-action="pdfReport"]'));
    assert.ok(f.name.endsWith('.pdf'), f.name);
    assert.ok(isPdf(f.buf), `${hash} is a PDF`);
    assert.ok(f.buf.length > 20000 && pages(f.buf) >= 1);
    seen.push(f.name);
  }
  const ops = await ev(page, () => window.__app.repo.all('operations').map((o) => [o.format, o.generatedName, o.status]));
  assert.deepEqual(ops.map((o) => o[0]), ['pdf', 'pdf', 'pdf', 'pdf']);
  assert.deepEqual(ops.map((o) => o[1]), seen);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('export page: PDF equipment, maintenance and inventory reports respect the filters', async () => {
  const { page, ctx, errors } = await open({}, { lang: 'mk' });
  await page.goto(`${base}#/export`);
  await page.waitForSelector('h1:has-text("Извоз на податоци")');
  await page.selectOption('#ex-site', await ev(page, () => window.__app.repo.all('positions').find((p) => p.code === 'SK01').id));
  for (const kind of ['equipmentRegister', 'maintenance', 'inventory']) {
    await page.selectOption('#ex-pdf', kind);
    const f = await download(page, () => page.click('button[data-action="exPdf"]'));
    assert.ok(isPdf(f.buf), kind);
  }
  const op = await ev(page, () => window.__app.repo.all('operations').find((o) => o.generatedName.startsWith('equipment-register')));
  assert.deepEqual(op.scope.sites, ['SK01']);
  assert.ok(op.counts.processed > 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('PDF is its own permission: a technician with Excel export still cannot generate reports', async () => {
  const o = await open();
  await o.page.evaluate(() => window.__app.run('employee.setOverrides', { userId: 'usr_e1', overrides: { exportData: true } }));
  await o.page.click('[data-menu="user"]');
  await o.page.click('[data-action="signOut"]');
  await signIn(o.page, 'usr_e1');
  const st = await ev(o.page, () => window.__app.repo.all('positions').find((p) => p.code === 'SK01-TR1').id);
  await o.page.goto(`${base}#/stations/${st}`);
  await o.page.waitForSelector('h1:has-text("SK01-TR1")');
  assert.equal(await o.page.locator('button[data-action="pdfReport"]').count(), 0);
  await o.page.goto(`${base}#/export`);
  await o.page.waitForSelector('button[data-action="exPdf"][disabled]');
  const r = await ev(o.page, () => window.__app.run('export.record', { format: 'pdf', generatedName: 'x.pdf', dataUrl: 'data:application/pdf;base64,AA==' }));
  assert.equal(r.error, 'forbidden');
  assert.deepEqual(o.errors, []);
  await o.ctx.close();
});
