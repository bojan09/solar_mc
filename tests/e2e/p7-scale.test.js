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
// V2.5 P7: the interface stays usable on a large plant (60 inverters × 190 panels = 11,400 panels, about 15,900 units in the register).
test('large plant: station, block, topology, register, export and search stay responsive and paginated', async () => {
  const { page, ctx, errors } = await open();
  const ids = await ev(page, () => {
    const a = window.__app, r = a.repo;
    const site = a.run('plant.create', { code: 'BIG1', name: 'Large plant', city: 'Скопје', lat: 42, lng: 21.4, commissionedAt: '2026-01-01', status: 'operational' }).result.id;
    const blk = a.run('position.create', { parentId: site, kind: 'block', name: 'Block A' }).result.id;
    const st = a.run('station.register', { parentId: blk, name: 'Big station', modelId: 'mdl_trf_35', serial: 'TRF-BIG-1', date: '2026-01-02' }).result.id;
    const inv = [];
    for (let i = 1; i <= 60; i++) inv.push(a.run('position.create', { parentId: blk, kind: 'inverter', name: `INV ${i}`, ratedKw: 110 }).result.id);
    const org = r.all('orgs')[0].id, at = '2026-01-02T09:00:00Z';
    const meta = { orgId: org, createdAt: at, createdBy: 'usr_admin', updatedAt: at, updatedBy: 'usr_admin' };
    const pos = [], eq = [], ins = [];
    let n = 0;
    for (const iid of inv) for (let m = 1; m <= 2; m++) {
      const mid = `pos_bigm_${iid}_${m}`;
      pos.push({ id: mid, kind: 'mppt', parentId: iid, code: `${iid.slice(-6).toUpperCase()}-M${m}`, name: `MPPT ${m}`, decommissioned: false, notes: '', ...meta });
      for (let s = 1; s <= 5; s++) {
        const sid = `${mid}_s${s}`;
        pos.push({ id: sid, kind: 'string', parentId: mid, code: `${iid.slice(-6).toUpperCase()}-M${m}-S${s}`, name: `S${s}`, decommissioned: false, notes: '', ...meta });
        for (let p = 1; p <= 19; p++, n++) {
          pos.push({ id: `pos_bigp_${n}`, kind: 'module', parentId: sid, code: `BIGP-${n}`, name: `P${n}`, decommissioned: false, notes: '', ...meta });
          eq.push({ id: `eq_bigp_${n}`, assetCode: `MOD-B${n}`, modelId: 'mdl_ja550', serial: `BIG-${n}`, status: 'operational', lifecycle: 'installed', purchaseDate: '2026-01-02', purchaseCost: 1, warrantyEnd: '2036-01-02', commissionedAt: '2026-01-02', replacesId: null, replacedById: null, specs: {}, ...meta });
          ins.push({ id: `ins_bigp_${n}`, equipmentId: `eq_bigp_${n}`, positionId: `pos_bigp_${n}`, from: at, to: null, reason: 'new', endReason: null, ...meta });
        }
      }
    }
    r.putMany('positions', pos); r.putMany('equipment', eq); r.putMany('installations', ins);
    a.run('station.associate', { stationId: st, inverterIds: inv, reason: 'All inverters' });
    return { site, blk, st, inv: inv[0], panels: n };
  });
  assert.equal(ids.panels, 11400);
  const time = async (hash, selector) => {
    const t0 = Date.now();
    await page.goto(`${base}${hash}`);
    await page.waitForSelector(selector, { timeout: 30000 });
    return Date.now() - t0;
  };
  const t = {};
  t.station = await time(`#/stations/${ids.st}?tab=equipment`, 'h2:has-text("Inverters (60)")');
  assert.ok((await page.locator('main table.dt tbody tr').count()) >= 60, 'all 60 inverters are linked');
  t.stationOverview = await time(`#/stations/${ids.st}`, 'h1:has-text("TR1")');
  t.block = await time(`#/blocks/${ids.blk}`, 'h1');
  t.topology = await time(`#/positions/${ids.inv}?tab=topology`, 'h1');
  t.register = await time('#/equipment?tab=register', '#register table.dt, table.dt');
  const rows = await page.locator('table.dt tbody tr').count();
  assert.ok(rows <= 100, `the register is paginated (${rows} rows on the page)`);
  t.search = await time('#/search?q=BIG-1500', 'main');
  for (const [k, ms] of Object.entries(t)) assert.ok(ms < 8000, `${k} took ${ms} ms`);
  // Export of the whole large plant still works (xlsx with ~15,900 equipment rows and 11,400 panel rows).
  await page.goto(`${base}#/export`);
  await page.waitForSelector('button[data-action="exDownload"]');
  await page.check('input[data-key="panels"]');
  await page.selectOption('#ex-site', ids.site);
  const t0 = Date.now();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('button[data-action="exDownload"]')]);
  assert.ok((await dl.path()), 'file produced');
  assert.ok(Date.now() - t0 < 60000, `export took ${Date.now() - t0} ms`);
  assert.deepEqual(errors, []);
  await ctx.close();
});
