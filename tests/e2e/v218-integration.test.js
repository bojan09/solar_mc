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
const ROLES = [['usr_admin', 'admin'], ['usr_mm1', 'maintenance_manager'], ['usr_mc1', 'maintenance_coordinator'], ['usr_mg1', 'management'], ['usr_e1', 'technician'], ['usr_wh1', 'warehouse_manager'], ['usr_v1', 'viewer']];

// Visits every route with real sample ids and reports problems, entirely inside the page.
async function sweep(page, paths, mobile) {
  return ev(page, async ({ paths, mobile }) => {
    const app = window.__app;
    const r = app.repo;
    const first = (c, f = () => true) => r.all(c).find(f)?.id || 'x';
    const site = r.all('positions').find((p) => p.kind === 'site' && p.code === 'SK01');
    const ids = {
      '/sites/:id': site.id, '/blocks/:id': r.all('positions').find((p) => p.kind === 'block')?.id, '/positions/:id': r.all('positions').find((p) => p.kind === 'inverter')?.id,
      '/units/:id': first('equipment'), '/catalog/types/:id': first('equipmentTypes'), '/models/:id': first('models'), '/imports/:id': 'x',
      '/work-orders/:id': first('workOrders'), '/faults/:id': first('faults'), '/maintenance/plans/:id': first('pmTemplates'), '/inspections/templates/:id': first('inspectionTemplates'),
      '/inspections/:id': first('inspections'), '/documents/:id': first('documents', (d) => d.current !== false), '/q/:id': 'x', '/parts/:id': first('parts'),
      '/warehouses/:id': first('warehouses'), '/suppliers/:id': first('suppliers'), '/purchase-orders/:id': first('purchaseOrders'), '/employees/:id': first('users'),
    };
    const problems = [];
    let visited = 0;
    const renderErr = app.t('err.render');
    for (const { path, cap } of paths) {
      const url = path === '*' ? '#/no-such-page' : path === '/search' ? '#/search?q=inverter' : `#${path.replace(/:[a-zA-Z]+/, () => ids[path])}`;
      if (path === '/q/:id') continue; // opens the scanned asset (covered by its own tests)
      location.hash = url;
      visited++;
      await new Promise((res) => setTimeout(res, 60));
      const main = document.getElementById('main');
      const text = main.textContent || '';
      const forbiddenShown = !!main.querySelector('.empty-state[role="alert"] h1');
      const expectForbidden = !!cap && !app.can(cap);
      if (text.includes(renderErr)) problems.push(`${url}: render error`);
      else if (forbiddenShown !== expectForbidden) problems.push(`${url}: access ${forbiddenShown ? 'denied' : 'allowed'} but cap ${cap || 'none'} says ${expectForbidden ? 'deny' : 'allow'}`);
      else if (!forbiddenShown && !main.querySelector('h1, .empty-state')) problems.push(`${url}: nothing rendered`);
      if (document.documentElement.scrollWidth > window.innerWidth + 1) problems.push(`${url}: horizontal overflow (${document.documentElement.scrollWidth} > ${window.innerWidth})`);
    }
    void mobile;
    if (visited < 40) problems.push(`only ${visited} routes visited`);
    return problems;
  }, { paths, mobile });
}

const { ROUTES, NAV } = await import('../../js/ui/routes.js');
const PATHS = ROUTES.map((r) => ({ path: r.path, cap: r.cap || null }));

for (const [user, role] of ROLES) {
  test(`sweep · ${role}: every route renders (English, desktop), access matches capabilities`, async () => {
    const { page, ctx, errors } = await open({}, { user });
    assert.deepEqual(await sweep(page, PATHS, false), []);
    // The menu lists only what the role may open.
    const menu = await ev(page, (nav) => [...document.querySelectorAll('.sidebar .nav-item')].map((a) => a.getAttribute('href')).filter((h) => nav.includes(h)), NAV.flatMap((g) => g.items).map((i) => i.href));
    const allowed = await ev(page, (items) => items.filter((i) => !i.cap || window.__app.can(i.cap)).map((i) => i.href), NAV.flatMap((g) => g.items).map((i) => ({ href: i.href, cap: i.cap || null })));
    for (const href of menu) assert.ok(allowed.includes(href), `${role} sees ${href} without the capability`);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
  test(`sweep · ${role}: every route fits a phone (Macedonian)`, async () => {
    const { page, ctx, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { user, lang: 'mk' });
    assert.deepEqual(await sweep(page, PATHS, true), []);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test('data survives a reload; invalid links show a not-found page; dark theme renders key pages', async () => {
  const { page, ctx, errors } = await open();
  const wo = await ev(page, () => { const app = window.__app; const w = app.repo.all('workOrders').find((x) => x.status === 'open' || x.status === 'assigned'); app.run('wo.update', { woId: w.id, changes: { title: 'Persisted title' } }); return w.id; });
  await page.reload();
  await page.waitForSelector('.userbtn');
  assert.equal(await ev(page, (id) => window.__app.repo.get('workOrders', id).title, wo), 'Persisted title', 'IndexedDB keeps the change');
  await page.goto(`${base}#/work-orders/does-not-exist`);
  await page.waitForSelector('h1:has-text("not found"), h1:has-text("Not found")');
  await page.goto(`${base}#/documents/nope`);
  await page.waitForSelector('#main .empty-state');
  await page.click('[data-menu="prefs"]');
  await page.click('[data-action="setTheme"][data-theme="dark"]');
  for (const h of ['#/', '#/costs', '#/reliability', '#/notifications', '#/documents']) {
    await page.goto(`${base}${h}`);
    await page.waitForSelector('#main h1');
    assert.equal(await ev(page, () => document.documentElement.dataset.theme), 'dark');
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('cross-module journey: fault → work order → part → complete → notification → cost report', async () => {
  const { page, ctx, errors } = await open({}, { user: 'usr_admin' });
  const out = await ev(page, () => {
    const app = window.__app; const r = app.repo; const get = (id) => r.get('users', id);
    const run = (name, p, who) => { const x = app.dispatcher.dispatch(name, p, who); if (!x.ok) throw new Error(`${name}: ${x.error}`); return x; };
    const inv = r.all('positions').find((p) => p.kind === 'inverter' && r.where('installations', (i) => i.positionId === p.id && !i.to).length);
    const part = r.all('parts').find((p) => p.minQty >= 0);
    run('stock.receive', { partId: part.id, qty: 5, reason: 'Journey stock' }, get('usr_admin'));
    const f = run('fault.report', { positionId: inv.id, title: 'Journey fault', description: 'x', severity: 'major', category: 'mechanical' }, get('usr_e2'));
    const wo = run('fault.createWo', { faultIds: [f.result.id], assigneeId: 'usr_e2' }, get('usr_admin')).result.id;
    return { wo, part: part.id, inv: inv.id };
  });
  await page.goto(`${base}#/notifications`);
  await page.waitForSelector('.ntf-page');
  const net = await ev(page, () => { const app = window.__app; const r = app.repo; return r.all('costLines').filter((c) => c.workOrderId && c.kind !== 'purchase').reduce((s, c) => s + c.amount, 0); });
  await ev(page, ({ wo, part }) => {
    const app = window.__app; const get = (id) => app.repo.get('users', id);
    const run = (name, p, who) => { const x = app.dispatcher.dispatch(name, p, who); if (!x.ok) throw new Error(`${name}: ${x.error} ${JSON.stringify(x.details || '')}`); return x; };
    const e = get('usr_e2');
    run('wo.accept', { woId: wo }, e);
    for (const item of ['ppe', 'isolation_ac', 'isolation_dc', 'loto', 'voltage_absent', 'area_secured']) run('wo.permit', { woId: wo, item, done: true }, e);
    run('wo.transition', { woId: wo, to: 'in_progress' }, e);
    run('wo.update', { woId: wo, changes: { problemCode: 'P11', causeCode: 'C01', remedyCode: 'R01', findings: 'Fan bearing worn; fan replaced.' } }, e);
    run('wo.addLabour', { woId: wo, userId: e.id, hours: 2 }, e);
    run('wo.issuePart', { woId: wo, partId: part, qty: 1 }, e);
    run('wo.transition', { woId: wo, to: 'completed', completionNote: 'Fan replaced; ran 30 min test, temperatures normal.' }, e);
  }, out);
  assert.ok(await ev(page, () => window.__app.repo.all('notifications').some((n) => n.event === 'wo.completed' && n.userId === 'usr_admin' && !n.readAt)), 'dispatcher notified of completion');
  await page.goto(`${base}#/costs`);
  await page.waitForSelector('.cost-cards');
  const after = await ev(page, () => window.__app.repo.all('costLines').filter((c) => c.workOrderId && c.kind !== 'purchase').reduce((s, c) => s + c.amount, 0));
  assert.ok(after > net, 'the cost report picks up the new labour and part lines');
  await page.goto(`${base}#/work-orders/${out.wo}`);
  await page.waitForSelector('h1');
  assert.equal(await ev(page, () => { const r = window.__app.repo; return r.all('audit').filter((a) => a.entityId === location.hash.split('/').pop()).length > 3; }), true, 'audit trail recorded');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('documents: link a drawing to another asset from its page; the asset lists it, unlink removes it', async () => {
  const { page, ctx, errors } = await open();
  const d = await ev(page, () => { const r = window.__app.repo; const doc = r.get('documents', 'doc_sk01_layout_v2') || r.all('documents').find((x) => x.current !== false && x.ownerType === 'position'); const inv = r.all('positions').find((p) => p.kind === 'inverter'); return { id: doc.id, code: inv.code, inv: inv.id, series: doc.seriesId }; });
  await page.goto(`${base}#/documents/${d.id}`);
  await page.waitForSelector('h3:has-text("Also linked to")');
  await page.click('button[data-action="docLink"]');
  await page.waitForSelector('dialog[open] #f-code');
  await page.fill('#f-code', 'NOPE-1');
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("No asset with that code")');
  await page.click('button[data-action="docLink"]');
  await page.waitForSelector('dialog[open] #f-code');
  await page.fill('#f-code', d.code);
  await page.click('dialog[open] button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Document linked")');
  await page.goto(`${base}#/positions/${d.inv}?tab=documents`);
  await page.waitForSelector('.badge:has-text("Linked from")');
  await page.goto(`${base}#/documents/${d.id}`);
  await page.click('button[data-action="docUnlink"]');
  await page.waitForSelector('.toast:has-text("Link removed")');
  assert.equal(await ev(page, ({ inv, series }) => window.__app.repo.where('documents', (x) => (x.seriesId || x.id) === series && (x.links || []).some((l) => l.id === inv)).length, d), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
