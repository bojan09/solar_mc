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
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const file = (name, data, mimeType = 'text/csv') => ({ name, mimeType, buffer: Buffer.from(data) });
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);

test('stations import through the wizard: errors block, fixing creates stations; the operation is logged', async () => {
  const { page, ctx, errors } = await open();
  const dup = await ev(page, () => { const r = window.__app.repo; return r.all('equipment').find((e) => r.get('models', e.modelId)?.typeId === 'type_transformer').serial; });
  const csv = ['Plant;Block;Station name;Station code;Model;Serial number;Installation date', 'SK01;;Wizard station;;Маслен трансформатор 2500 kVA 10/0,4 kV;WIZ-TRF-001;2026-06-01', `BT01;;Duplicate serial;;Маслен трансформатор 2500 kVA 10/0,4 kV;${dup};2026-06-01`].join('\n');
  await page.goto(`${base}#/imports`);
  await page.click('a[href="#/imports/new?kind=stations"]');
  await page.waitForSelector('#imp-file', { state: 'attached' });
  await page.setInputFiles('#imp-file', file('stations.csv', csv));
  await page.waitForSelector('#map-site');
  assert.equal(await page.inputValue('#map-serial'), '5');
  await page.click('[data-action="impToPreview"]');
  await page.waitForSelector('.imp-table');
  assert.ok(await page.isDisabled('[data-action="impConfirm"]'));
  assert.equal(await page.locator('.imp-table tr.row-err').count(), 1);
  // The rejected attempt is not logged until the user tries to confirm; exclude the bad row, then confirm.
  await page.uncheck('tr[data-row="3"] input[data-change="impExclude"]');
  await page.waitForSelector('[data-action="impConfirm"]:not([disabled])');
  await page.click('[data-action="impConfirm"]');
  await toast(page, 'completed');
  await page.waitForSelector('h1:has-text("IMP-")');
  const res = await ev(page, () => { const r = window.__app.repo; const op = r.all('operations').at(-1); return { op: [op.type, op.status, op.format, op.counts.processed, op.counts.created, op.counts.skipped], st: r.all('positions').some((p) => p.typeId === 'type_transformer' && p.name === 'Wizard station'), url: location.hash }; });
  assert.deepEqual(res.op, ['import', 'success', 'csv', 2, 1, 1]);
  assert.ok(res.st);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('updates and links imports work in the wizard; technicians cannot import', async () => {
  const { page, ctx, errors } = await open();
  const ids = await ev(page, () => { const r = window.__app.repo; const trf = r.all('equipment').find((e) => r.get('models', e.modelId)?.typeId === 'type_transformer'); return { asset: trf.assetCode }; });
  const csv = ['Asset ID or serial;Technical field;Value', `${ids.asset};oilTestDue;2027-09-01`].join('\n');
  await page.goto(`${base}#/imports/new?kind=updates`);
  await page.setInputFiles('#imp-file', file('updates.csv', csv));
  await page.waitForSelector('#map-asset');
  await page.click('[data-action="impToPreview"]');
  await page.waitForSelector('.imp-table');
  await page.click('[data-action="impConfirm"]');
  await toast(page, 'completed');
  assert.equal(await ev(page, (a) => window.__app.repo.all('equipment').find((e) => e.assetCode === a).specs.oilTestDue, ids.asset), '2027-09-01');
  const csv2 = 'Inverter;Station\nSK01-A-INV01;SK01-TR1\n';
  await page.goto(`${base}#/imports/new?kind=links`);
  await page.setInputFiles('#imp-file', file('links.csv', csv2));
  await page.waitForSelector('#map-inverter');
  await page.click('[data-action="impToPreview"]');
  await page.waitForSelector('.imp-table');
  assert.equal(await page.locator('.imp-table tr.row-err').count(), 0, 'an existing link is only a note');
  await page.click('[data-action="impConfirm"]');
  await toast(page, 'completed');
  const last = await ev(page, () => { const o = window.__app.repo.all('operations'); return [o.length, o.at(-1).counts.created, o.at(-1).counts.skipped]; });
  assert.deepEqual(last, [2, 0, 1]);
  assert.deepEqual(errors, []);
  await ctx.close();
  const t = await open({}, { user: 'usr_e1' });
  assert.equal(await t.page.locator('.sidebar a[href="#/imports"]').count(), 0);
  const r = await ev(t.page, () => window.__app.run('import.stations', { items: [{ row: 2, values: {}, excluded: false }], fileName: 'x.csv' }));
  assert.equal(r.error, 'forbidden');
  await t.ctx.close();
});

test('an import file with errors is logged as failed when its error report is downloaded', async () => {
  const { page, ctx, errors } = await open();
  await page.goto(`${base}#/imports/new?kind=links`);
  await page.setInputFiles('#imp-file', file('bad-links.csv', 'Inverter;Station\nNOPE-1;SK01-TR1\n'));
  await page.waitForSelector('#map-inverter');
  await page.click('[data-action="impToPreview"]');
  await page.waitForSelector('.imp-table tr.row-err');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="impReport"]')]);
  assert.match(dl.suggestedFilename(), /bad-links-report\.csv/);
  const op = await ev(page, () => { const o = window.__app.repo.all('operations'); return o.length === 1 ? { status: o[0].status, file: o[0].fileName, failed: o[0].counts.failed, errors: o[0].errors } : o.length; });
  assert.deepEqual([op.status, op.file, op.failed], ['failed', 'bad-links.csv', 1]);
  assert.equal(op.errors[0].row, 2);
  assert.match(op.errors[0].reason, /inverter/);
  const again = await Promise.all([page.waitForEvent('download'), page.click('[data-action="impReport"]')]);
  assert.ok(again);
  assert.equal(await ev(page, () => window.__app.repo.all('operations').length), 1, 'the same file is logged once');
  const r = await ev(page, () => window.__app.run('import.links', { items: [{ row: 2, values: { inverter: 'NOPE-1', station: 'SK01-TR1' }, excluded: false }], fileName: 'bad-links.csv' }));
  assert.equal(r.error, 'import_invalid');
  assert.deepEqual(errors, []);
  await ctx.close();
});
