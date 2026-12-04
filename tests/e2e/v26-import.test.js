import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';
import { prepareContext, signIn } from './helpers.js';
import { xlsx } from '../fixtures/xlsxgen.js';
import { plantDxf } from '../fixtures/dxfgen.js';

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
const go = async (page, hash, sel = '.page-head') => { await page.goto(`${base}${hash}`); await page.waitForSelector(sel, { state: 'attached' }); };
const file = (name, data, mimeType = 'text/csv') => ({ name, mimeType, buffer: Buffer.from(data) });
const toast = (page, text) => page.waitForSelector(`.toast:has-text("${text}")`);

test('unit import: CSV with errors → fix inline, exclude, confirm → units installed / in stock, history', async () => {
  const { page, ctx, errors } = await open();
  const info = await page.evaluate(() => {
    const a = window.__app, r = a.repo;
    const used = new Set(r.all('installations').filter((i) => !i.to).map((i) => i.positionId));
    const free = r.all('positions').find((p) => p.kind === 'module' && !used.has(p.id));
    const occ = r.all('positions').find((p) => p.kind === 'module' && used.has(p.id));
    return { free: free?.code, occ: occ.code, taken: r.all('equipment')[0].serial, n: r.count('equipment') };
  });
  assert.ok(info.free, 'seed has an empty module slot');
  const csv = ['Сериски број;Модел;Позиција;Стара ознака', `E2E-JA-0001;JAM72S30-550/MR;${info.free};OLD-77`, 'E2E-HV-0001;SUN2000-100KTL-M2;;', 'E2E-HV-0001;SG110CX;;', 'E2E-X-0001;Turbo 9000;;', `E2E-Y-0001;JAM72S30-550/MR;${info.occ};`].join('\r\n');
  await go(page, '#/imports');
  await page.click('a[href="#/imports/new?kind=units"]');
  await page.waitForSelector('#imp-file', { state: 'attached' });
  await page.setInputFiles('#imp-file', file('units.csv', csv));
  await page.waitForSelector('#map-serial');
  assert.equal(await page.inputValue('#map-serial'), '0');
  assert.equal(await page.inputValue('#map-externalId'), '3');
  await page.click('[data-action="impToPreview"]');
  await page.waitForSelector('.imp-table');
  assert.ok(await page.isDisabled('[data-action="impConfirm"]'));
  assert.equal(await page.locator('.imp-table tr.row-err').count(), 4);
  // Fix the unknown model, exclude one duplicate and the occupied slot.
  await page.fill('tr[data-row="5"] input[data-f="model"]', 'SG110CX');
  await page.press('tr[data-row="5"] input[data-f="model"]', 'Tab');
  await page.waitForSelector('tr[data-row="5"]:not(.row-err)');
  await page.uncheck('tr[data-row="4"] input[data-change="impExclude"]');
  await page.uncheck('tr[data-row="6"] input[data-change="impExclude"]');
  await page.waitForSelector('[data-action="impConfirm"]:not([disabled])');
  await page.click('[data-action="impConfirm"]');
  await toast(page, 'Import IMP-000001 completed');
  await page.waitForSelector('h1:has-text("IMP-000001")');
  assert.ok(await page.isVisible('text=Excluded rows'));
  const after = await page.evaluate((free) => {
    const r = window.__app.repo;
    const u = r.all('equipment').find((e) => e.serial === 'E2E-JA-0001');
    const pos = r.all('positions').find((p) => p.code === free);
    return { n: r.count('equipment'), life: u.lifecycle, ext: u.externalId, at: r.all('installations').some((i) => i.equipmentId === u.id && i.positionId === pos.id && !i.to), id: u.id };
  }, info.free);
  assert.equal(after.n, info.n + 3);
  assert.equal(after.life, 'installed');
  assert.equal(after.ext, 'OLD-77');
  assert.ok(after.at);
  await go(page, `#/units/${after.id}`);
  assert.ok(await page.isVisible('text=E2E-JA-0001'));
  await go(page, '#/imports', 'table.dt');
  assert.ok(await page.isVisible('a:has-text("IMP-000001")'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('structure import from .xlsx: new inverter with strings, panels, DC links and tables; relationship error blocks', async () => {
  const { page, ctx, errors } = await open();
  const head = ['Plant', 'Block', 'Inverter', 'Rated kW', 'MPPT', 'String', 'Panels per string', 'Table', 'Zone'];
  const rows = [head,
    ['SK01', 'SK01-E', 'SK01-E-INV21', 100, 1, 'SK01-E-INV21-S01', 20, 'SK01-E-T01', 'SK01-E-Z'],
    ['SK01', 'SK01-E', 'SK01-E-INV21', 100, 2, 'SK01-E-INV21-S02', 20, 'SK01-E-T02', 'SK01-E-Z'],
    ['SK01', 'SK01-B', 'SK01-A-INV01', '', 1, 'SK01-BAD-S01', 20, '', '']];
  await go(page, '#/imports/new?kind=structure', '#imp-file');
  await page.setInputFiles('#imp-file', file('structure.xlsx', xlsx(rows), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));
  await page.waitForSelector('#map-modules');
  await page.click('[data-action="impToPreview"]');
  await page.waitForSelector('tr.row-err');
  assert.ok(await page.isVisible('tr[data-row="4"] .err:has-text("belongs to a different parent")'));
  await page.uncheck('tr[data-row="4"] input[data-change="impExclude"]');
  await page.click('[data-action="impConfirm"]:not([disabled])');
  await page.waitForSelector('h1:has-text("IMP-")');
  const r = await page.evaluate(() => {
    const repo = window.__app.repo;
    const inv = repo.all('positions').find((p) => p.code === 'SK01-E-INV21');
    return { inv: !!inv, modules: repo.all('positions').filter((p) => p.code.startsWith('SK01-E-INV21-S') && p.kind === 'module').length, dc: repo.all('connections').filter((c) => c.kind === 'dc' && repo.get('positions', c.toId)?.code.startsWith('SK01-E-INV21-M')).length, invId: inv?.id };
  });
  assert.deepEqual([r.inv, r.modules, r.dc], [true, 40, 2]);
  await go(page, `#/positions/${r.invId}`);
  assert.ok(await page.isVisible('h1:has-text("SK01-E-INV21")'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('DXF layout: layers → tables → confirm; plant physical view shows the plan; layout document stored', async () => {
  const { page, ctx, errors } = await open();
  const { site, strings } = await page.evaluate(() => {
    const r = window.__app.repo;
    const s = r.all('positions').find((p) => p.kind === 'site' && p.code === 'SK01');
    const ids = new Set([s.id]);
    let grew = true;
    while (grew) { grew = false; for (const p of r.all('positions')) if (!ids.has(p.id) && ids.has(p.parentId)) { ids.add(p.id); grew = true; } }
    return { site: s.id, strings: r.all('positions').filter((p) => p.kind === 'string' && ids.has(p.id)).map((p) => p.code).sort() };
  });
  const text = plantDxf('SK01', strings.slice(0, 24), { extra: [{ x: 900, y: 900, label: '' }] });
  await go(page, '#/imports/new?kind=dxf', '#imp-site');
  assert.ok(await page.isDisabled('#imp-file'));
  await page.selectOption('#imp-site', site);
  await page.setInputFiles('#imp-file', file('sk01-layout.dxf', text, 'application/dxf'));
  await page.waitForSelector('#dx-table');
  assert.equal(await page.inputValue('#dx-table'), 'TABLES');
  assert.equal(await page.inputValue('#dx-label'), 'attrib:ID');
  assert.equal(await page.inputValue('#dx-zone'), 'ZONES');
  assert.ok(await page.isVisible('.dxf-preview svg'));
  await page.click('[data-action="dxExtract"]');
  await page.waitForSelector('.imp-table');
  assert.equal(await page.locator('tr.row-err').count(), 1);
  await page.click('tr.row-err input[data-change="impExclude"]');
  await page.waitForSelector('tr.row-excluded');
  await page.click('[data-action="impConfirm"]:not([disabled])');
  await page.waitForSelector('h1:has-text("IMP-")');
  await page.click(`a[href="#/sites/${site}?tab=topology&view=physical"]`);
  await page.waitForSelector('.plan svg polygon.pt');
  assert.ok(await page.locator('.plan svg polygon.pt').count() >= 24);
  await page.locator('.plan svg a').first().click();
  await page.waitForSelector('.plan polygon.sel');
  assert.ok(await page.locator('.plain-list li').count() > 0);
  await page.click('a:has-text("Schematic")');
  await page.waitForSelector('.loc-zones');
  const doc = await page.evaluate((s) => window.__app.repo.all('documents').some((d) => d.ownerId === s && d.kind === 'layout' && d.mime === 'image/svg+xml'), site);
  assert.ok(doc);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('wrong files are rejected with a clear message', async () => {
  const { page, ctx } = await open();
  await go(page, '#/imports/new?kind=units', '#imp-file');
  await page.setInputFiles('#imp-file', file('old.xls', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]), 'application/vnd.ms-excel'));
  await toast(page, 'Old .xls format');
  await go(page, '#/imports/new?kind=dxf', '#imp-site');
  await page.selectOption('#imp-site', { index: 1 });
  await page.setInputFiles('#imp-file', file('plan.dwg', 'AC1032xxxx', 'application/acad'));
  await toast(page, 'DWG is not supported');
  await ctx.close();
});

test('module access: technician has no import; warehouse manager may import stock (Macedonian)', async () => {
  const t = await open({}, { user: 'usr_e1' });
  assert.equal(await t.page.locator('nav a[href="#/imports"]').count(), 0);
  await go(t.page, '#/imports', '.empty-state, .forbidden, h1');
  assert.equal(await t.page.locator('a[href="#/imports/new?kind=units"]').count(), 0);
  await t.ctx.close();
  const w = await open({}, { lang: null, user: 'usr_admin' });
  await w.page.click('nav a[href="#/imports"]');
  await w.page.waitForSelector('h1:has-text("Увоз")');
  assert.ok(await w.page.isVisible('text=Историја на увози'));
  await w.ctx.close();
});

test('mobile 390 px: wizard and preview without horizontal overflow', async () => {
  const { page, ctx, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await go(page, '#/imports');
  await page.goto(`${base}#/imports/new?kind=units`);
  await page.waitForSelector('#imp-file', { state: 'attached' });
  await page.setInputFiles('#imp-file', file('u.csv', 'serial,model\nMOB-0001,SG110CX\nbad,x\n'));
  await page.waitForSelector('#map-serial');
  await page.click('[data-action="impToPreview"]');
  await page.waitForSelector('.imp-table');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(over <= 0, `overflow ${over}px`);
  assert.deepEqual(errors, []);
  await ctx.close();
});
