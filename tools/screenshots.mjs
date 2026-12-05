// Generates the interface previews used by the landing page, manuals and PDFs from the real application.
// Run: node tools/screenshots.mjs   (needs Playwright). Output: assets/shots/<key>-<lang>.jpg (1280×800 JPEG).
// Re-run after interface changes; the manuals flag articles whose feature version moved.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { startServer } from './serve.mjs';
import { prepareContext, signIn } from '../tests/e2e/helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = 'assets/shots';
mkdirSync(OUT, { recursive: true });

const IDS = (r) => {
  const site = r.all('positions').find((p) => p.code === 'SK01');
  const inv = r.all('positions').find((p) => p.kind === 'inverter' && p.code.startsWith('SK01'));
  const unit = r.all('equipment').find((e) => e.assetCode && r.all('workOrders').some((w) => w.equipmentId === e.id));
  const wo = r.all('workOrders').find((w) => r.all('costLines').some((c) => c.workOrderId === w.id));
  return { site: site.id, inv: inv.id, unit: unit.id, wo: wo.id, st: r.all('positions').find((p) => p.code === 'SK01-TR1').id, ins: r.all('inspections')[0].id, doc: r.all('documents').find((d) => d.kind === 'single_line' && d.current !== false).id };
};
const LIST = [
  ['dashboard', () => '#/', 'usr_admin', '.page-head'],
  ['plants', () => '#/sites', 'usr_admin', 'table.dt'],
  ['plant', (i) => `#/sites/${i.site}`, 'usr_admin', '.kpi'],
  ['topology', (i) => `#/positions/${i.inv}?tab=topology`, 'usr_admin', '.page-head'],
  ['equipment', () => '#/equipment', 'usr_admin', 'table.dt'],
  ['unit', (i) => `#/units/${i.unit}`, 'usr_admin', '.page-head'],
  ['station', (i) => `#/stations/${i.st}`, 'usr_admin', '.page-head'],
  ['workorders', () => '#/work-orders', 'usr_admin', 'table.dt'],
  ['workorder', (i) => `#/work-orders/${i.wo}`, 'usr_admin', '.wo-head'],
  ['mywork', () => '#/my', 'usr_e1', '.page-head'],
  ['maintenance', () => '#/maintenance', 'usr_admin', '.page-head'],
  ['inspection', (i) => `#/inspections/${i.ins}`, 'usr_admin', '.page-head'],
  ['faults', () => '#/faults', 'usr_admin', '.page-head'],
  ['inventory', () => '#/inventory', 'usr_admin', 'table.dt'],
  ['documents', () => '#/documents', 'usr_admin', 'table.dt'],
  ['diagram', (i) => `#/documents/${i.doc}`, 'usr_admin', '.page-head'],
  ['reliability', () => '#/reliability', 'usr_admin', '.page-head'],
  ['costs', () => '#/costs', 'usr_admin', '.cost-cards'],
  ['export', () => '#/export', 'usr_admin', '.page-head'],
  ['backups', () => '#/backups', 'usr_admin', '.page-head'],
  ['help', () => '#/kb', 'usr_e1', '.kb-list'],
  ['academy', () => '#/academy', 'usr_e1', '.acad-path'],
];
export async function run({ langs = ['mk', 'en'], only = null } = {}) {
  const server = await startServer({ root: process.cwd(), port: 0 });
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  for (const lang of langs) {
    const users = new Map();
    for (const [key, route, user, wait] of LIST) {
      if (only && !only.includes(key)) continue;
      let s = users.get(user);
      if (!s) {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: lang === 'mk' ? 'mk-MK' : 'en-GB' });
        await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
        await prepareContext(ctx, lang);
        const page = await ctx.newPage();
        await page.goto(base);
        await signIn(page, user);
        s = { ctx, page, ids: await page.evaluate(`(${IDS.toString()})(window.__app.repo)`) };
        users.set(user, s);
      }
      await s.page.goto(`${base}${route(s.ids)}`);
      await s.page.waitForSelector(wait, { timeout: 20000 });
      await s.page.waitForTimeout(400);
      await s.page.evaluate(() => document.getElementById('toasts')?.replaceChildren()); // no transient messages in previews
      await s.page.screenshot({ path: `${OUT}/${key}-${lang}.jpg`, type: 'jpeg', quality: 78 });
      console.log(`${key}-${lang}`);
    }
    for (const s of users.values()) await s.ctx.close();
  }
  await browser.close(); server.close();
}
if (process.argv[1] && process.argv[1].endsWith('screenshots.mjs')) await run({ langs: process.argv[2] ? process.argv[2].split(',') : undefined, only: process.argv[3] ? process.argv[3].split(',') : null });
