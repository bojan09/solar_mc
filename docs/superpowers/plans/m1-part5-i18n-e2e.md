# M1 Part 5 — Dictionaries, E2E, Docs (Tasks 17–19)

### Task 17: Dictionaries (en and mk with identical key sets)

**File:** `js/i18n/en.js`

```js
export default {
  app: { prototype: 'Prototype', synthetic: 'Synthetic data', syntheticHelp: 'All records are generated for demonstration and are not real company data.', loading: 'Preparing demo data…' },
  nav: {
    main: 'Main navigation', mobile: 'Mobile navigation', open: 'Open menu', more: 'More', skip: 'Skip to content',
    dashboard: 'Dashboard', sites: 'Sites & Blocks', equipment: 'Equipment', activity: 'Activity Log',
    group: { overview: 'Overview', assets: 'Assets', insights: 'Insights' },
  },
  common: {
    search: 'Search', searchTable: 'Search in table…', globalSearch: 'Search positions, serial numbers…',
    cancel: 'Cancel', save: 'Save', edit: 'Edit', reason: 'Reason', none: 'None', status: 'Status', code: 'Code',
    name: 'Name', city: 'City', site: 'Site', block: 'Block', model: 'Model', manufacturer: 'Manufacturer',
    serial: 'Serial number', position: 'Position', overview: 'Overview', history: 'History', contents: 'Contents',
    details: 'Details', viewAll: 'View all', rowsOf: '{from}–{to} of {total}', prev: 'Previous page', next: 'Next page',
    noResults: 'No matching records', breadcrumb: 'Breadcrumb', system: 'System', choose: 'Choose…',
    description: 'Description', notes: 'Notes', address: 'Address', commissioned: 'Commissioned', type: 'Type',
    from: 'From', to: 'To', current: 'Current', installed: 'Installed', warrantyUntil: 'Warranty until',
    inWarranty: 'In warranty', outOfWarranty: 'Out of warranty', purchaseCost: 'Purchase cost', lifecycle: 'Lifecycle',
    user: 'User', when: 'When', summary: 'Summary', kind: 'Kind', coordinates: 'Coordinates',
  },
  kind: { site: 'Site', block: 'Block', inverter: 'Inverter', mppt: 'MPPT', string: 'String', module: 'Module' },
  status: { operational: 'Operational', in_maintenance: 'In maintenance', not_working: 'Not working', out_of_service: 'Out of service', empty: 'Empty position', attention: 'Needs attention' },
  lifecycle: { in_stock: 'In stock', installed: 'Installed', removed: 'Removed', rma: 'Under RMA', scrapped: 'Scrapped', retired: 'Retired' },
  role: { admin: 'Administrator', employee: 'Employee' },
  prefs: { title: 'Language and theme', language: 'Language', theme: 'Theme' },
  lang: { mk: 'Македонски', en: 'English' },
  theme: { light: 'Light', dark: 'Dark', sunlight: 'Sunlight (high contrast)' },
  user: { switch: 'Switch user (demo)', switched: 'Now acting as {name}', reset: 'Reset demo data', resetConfirm: 'All changes will be discarded and the original demo data restored. Continue?', resetDone: 'Demo data restored.' },
  dash: {
    company: '{name} — all sites', allSites: 'All sites', assets: 'Assets', sites: 'Sites', blocks: 'Blocks',
    inverters: 'Inverters', modules: 'Modules', modulesSub: 'Individually tracked', capacity: 'Installed capacity',
    statusTitle: 'Inverter status', attention: 'Inverters needing attention', allOk: 'All inverters are operational.',
    bySite: 'Sites', recent: 'Recent activity',
  },
  sites: { sub: { one: '{n} site', other: '{n} sites' }, notTracked: 'Modules not tracked individually' },
  equipment: { sub: 'Inverters and modules at their current positions', allBlocks: 'All blocks', allStatuses: 'All statuses', allManufacturers: 'All manufacturers', allModels: 'All models' },
  profile: {
    changeStatus: 'Change status', newStatus: 'New status', statusChanged: 'Status updated', installedUnit: 'Installed unit',
    noUnit: 'No unit installed', specs: 'Specifications', ratedKw: 'Rated AC power', mppts: 'MPPT inputs', dcKwp: 'DC capacity',
    strings: 'Strings', modules: 'Modules', moduleWp: 'Module power', flashPmax: 'Flash-test Pmax',
    installHistory: 'Installation history', edit: 'Edit', saved: 'Changes saved', unit: 'Unit',
    currentPosition: 'Current position', notInstalled: 'Not installed', openPosition: 'Open position',
  },
  activity: { empty: 'No activity yet', allUsers: 'All users', sub: 'Protected audit history — entries cannot be edited or deleted' },
  search: { title: 'Results for “{q}”', positions: 'Positions', units: 'Units by serial number', none: 'No results.', hint: 'Up to 50 matches per group' },
  err: {
    unknown_action: 'Unknown action.', forbidden: 'You do not have permission for this action.', not_found: 'Record not found.',
    invalid_status: 'Invalid status.', same_status: 'The equipment already has this status.', reason_required: 'A reason is required.',
    required: 'This field is required.', render: 'This page could not be displayed.', invalid_field: 'This field cannot be edited.',
    name_required: 'Name is required.',
  },
  audit: { equipment: { setStatus: '{code}: status {from} → {to}' }, position: { update: '{code}: updated {fields}' }, seed: { import: 'Demo data loaded' }, unknown: 'Action' },
  notfound: { title: 'Page not found', body: 'The record or page does not exist.', home: 'Back to dashboard' },
};
```

**File:** `js/i18n/mk.js`

```js
export default {
  app: { prototype: 'Прототип', synthetic: 'Синтетички податоци', syntheticHelp: 'Сите записи се генерирани за демонстрација и не се реални податоци на компанијата.', loading: 'Се подготвуваат демо податоците…' },
  nav: {
    main: 'Главна навигација', mobile: 'Мобилна навигација', open: 'Отвори мени', more: 'Повеќе', skip: 'Скокни до содржината',
    dashboard: 'Контролна табла', sites: 'Локации и блокови', equipment: 'Опрема', activity: 'Дневник на активности',
    group: { overview: 'Преглед', assets: 'Средства', insights: 'Анализи' },
  },
  common: {
    search: 'Пребарај', searchTable: 'Пребарај во табелата…', globalSearch: 'Пребарај позиции, сериски броеви…',
    cancel: 'Откажи', save: 'Зачувај', edit: 'Уреди', reason: 'Причина', none: 'Нема', status: 'Статус', code: 'Шифра',
    name: 'Назив', city: 'Град', site: 'Локација', block: 'Блок', model: 'Модел', manufacturer: 'Производител',
    serial: 'Сериски број', position: 'Позиција', overview: 'Преглед', history: 'Историја', contents: 'Содржина',
    details: 'Детали', viewAll: 'Види сè', rowsOf: '{from}–{to} од {total}', prev: 'Претходна страница', next: 'Следна страница',
    noResults: 'Нема записи што одговараат', breadcrumb: 'Патека', system: 'Систем', choose: 'Избери…',
    description: 'Опис', notes: 'Белешки', address: 'Адреса', commissioned: 'Пуштено во работа', type: 'Тип',
    from: 'Од', to: 'До', current: 'Тековно', installed: 'Инсталирано', warrantyUntil: 'Гаранција до',
    inWarranty: 'Под гаранција', outOfWarranty: 'Без гаранција', purchaseCost: 'Набавна вредност', lifecycle: 'Животен циклус',
    user: 'Корисник', when: 'Кога', summary: 'Опис на настан', kind: 'Вид', coordinates: 'Координати',
  },
  kind: { site: 'Локација', block: 'Блок', inverter: 'Инвертор', mppt: 'MPPT', string: 'Стринг', module: 'Модул' },
  status: { operational: 'Оперативно', in_maintenance: 'Во одржување', not_working: 'Не работи', out_of_service: 'Надвор од употреба', empty: 'Празна позиција', attention: 'Бара внимание' },
  lifecycle: { in_stock: 'Во магацин', installed: 'Инсталирано', removed: 'Отстрането', rma: 'На гаранциска поправка (RMA)', scrapped: 'Отпишано', retired: 'Повлечено од употреба' },
  role: { admin: 'Администратор', employee: 'Вработен' },
  prefs: { title: 'Јазик и тема', language: 'Јазик', theme: 'Тема' },
  lang: { mk: 'Македонски', en: 'English' },
  theme: { light: 'Светла', dark: 'Темна', sunlight: 'За сонце (висок контраст)' },
  user: { switch: 'Промени корисник (демо)', switched: 'Сега работите како {name}', reset: 'Ресетирај демо податоци', resetConfirm: 'Сите промени ќе бидат отфрлени и ќе се вратат оригиналните демо податоци. Продолжи?', resetDone: 'Демо податоците се вратени.' },
  dash: {
    company: '{name} — сите локации', allSites: 'Сите локации', assets: 'Средства', sites: 'Локации', blocks: 'Блокови',
    inverters: 'Инвертори', modules: 'Модули', modulesSub: 'Следени поединечно', capacity: 'Инсталирана моќност',
    statusTitle: 'Статус на инвертори', attention: 'Инвертори што бараат внимание', allOk: 'Сите инвертори се оперативни.',
    bySite: 'Локации', recent: 'Последни активности',
  },
  sites: { sub: { one: '{n} локација', other: '{n} локации' }, notTracked: 'Модулите не се следат поединечно' },
  equipment: { sub: 'Инвертори и модули на нивните тековни позиции', allBlocks: 'Сите блокови', allStatuses: 'Сите статуси', allManufacturers: 'Сите производители', allModels: 'Сите модели' },
  profile: {
    changeStatus: 'Промени статус', newStatus: 'Нов статус', statusChanged: 'Статусот е ажуриран', installedUnit: 'Инсталирана единица',
    noUnit: 'Нема инсталирана единица', specs: 'Спецификации', ratedKw: 'Номинална AC моќност', mppts: 'MPPT влезови', dcKwp: 'DC моќност',
    strings: 'Стрингови', modules: 'Модули', moduleWp: 'Моќност на модул', flashPmax: 'Pmax од flash-тест',
    installHistory: 'Историја на инсталации', edit: 'Уреди', saved: 'Промените се зачувани', unit: 'Единица',
    currentPosition: 'Тековна позиција', notInstalled: 'Не е инсталирана', openPosition: 'Отвори позиција',
  },
  activity: { empty: 'Сè уште нема активности', allUsers: 'Сите корисници', sub: 'Заштитена ревизорска историја — записите не може да се менуваат или бришат' },
  search: { title: 'Резултати за „{q}“', positions: 'Позиции', units: 'Единици по сериски број', none: 'Нема резултати.', hint: 'До 50 резултати по група' },
  err: {
    unknown_action: 'Непозната акција.', forbidden: 'Немате дозвола за оваа акција.', not_found: 'Записот не е пронајден.',
    invalid_status: 'Невалиден статус.', same_status: 'Опремата веќе го има овој статус.', reason_required: 'Причината е задолжителна.',
    required: 'Ова поле е задолжително.', render: 'Страницата не може да се прикаже.', invalid_field: 'Ова поле не може да се уредува.',
    name_required: 'Називот е задолжителен.',
  },
  audit: { equipment: { setStatus: '{code}: статус {from} → {to}' }, position: { update: '{code}: ажурирано {fields}' }, seed: { import: 'Вчитани демо податоци' }, unknown: 'Акција' },
  notfound: { title: 'Страницата не е пронајдена', body: 'Записот или страницата не постои.', home: 'Назад на контролната табла' },
};
```

- [ ] Run `npm test` and expect the i18n key-parity test to PASS.
- [ ] Commit: `feat(i18n): English and Macedonian dictionaries`.

### Task 18: End-to-end smoke suite

**File:** `tests/e2e/smoke.test.js`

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
  // Block external fonts: tests must not depend on the network, and the app must work without them.
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  await page.waitForSelector('.kpi-value', { timeout: 30000 });
  return { page, ctx, errors };
}
const kpi = (page, label) => page.locator('.kpi', { hasText: label }).first().locator('.kpi-value');

test('dashboard shows counts derived from records, no console errors', async () => {
  const { page, ctx, errors } = await open();
  assert.equal((await kpi(page, 'Inverters').textContent()).trim(), '94');
  assert.equal((await kpi(page, 'Sites').textContent()).trim(), '5');
  assert.equal((await kpi(page, 'Modules').textContent()).trim(), '4,400');
  const statusTotal = (await Promise.all(['Operational', 'In maintenance', 'Not working', 'Out of service']
    .map(async (l) => Number((await page.locator('section[aria-label="Inverter status"] .kpi', { hasText: l }).locator('.kpi-value').textContent()).replace(/,/g, '')))))
    .reduce((a, b) => a + b, 0);
  assert.equal(statusTotal, 94);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('drill down to an inverter, change status, see it audited and persisted', async () => {
  const { page, ctx, errors } = await open();
  await page.click('.sidebar a[data-nav="sites"]');
  await page.click('a.mono:text-is("SK01")');
  await page.click('.tabs a:text-is("Blocks")');
  await page.click('a.mono:text-is("SK01-A")');
  await page.click('a.mono:text-is("SK01-A-INV01")');
  await page.click('button:has-text("Change status")');
  await page.selectOption('#f-status', { index: 1 });
  const chosen = await page.$eval('#f-status', (s) => s.options[s.selectedIndex].text);
  await page.fill('#f-reason', 'E2E check: fan noise');
  await page.click('dialog button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Status updated")');
  assert.ok((await page.textContent('.page-head .sub')).includes(chosen));
  await page.click('.tabs a:text-is("History")');
  assert.ok((await page.textContent('.timeline')).includes('E2E check: fan noise'));
  await page.reload();
  await page.waitForSelector('.page-head');
  assert.ok((await page.textContent('.page-head .sub')).includes(chosen));
  await page.goto(`${base}#/activity`);
  await page.waitForSelector('table.dt');
  assert.ok((await page.textContent('table.dt')).includes('SK01-A-INV01'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('required fields are validated in the dialog', async () => {
  const { page, ctx } = await open();
  await page.goto(`${base}#/equipment`);
  await page.click('table.dt tbody tr:first-child a.mono >> nth=0');
  await page.click('button:has-text("Change status")');
  await page.click('dialog button[type="submit"]');
  assert.equal(await page.textContent('#f-status-err'), 'This field is required.');
  await page.click('dialog [data-dlg="cancel"]');
  await ctx.close();
});

test('language and theme switching', async () => {
  const { page, ctx } = await open();
  await page.click('[data-menu="prefs"]');
  await page.click('[data-lang="mk"]');
  await page.waitForSelector('h1:text-is("Контролна табла")');
  assert.equal(await page.getAttribute('html', 'lang'), 'mk');
  await page.click('[data-menu="prefs"]');
  await page.click('[data-theme="dark"]');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  await page.reload();
  await page.waitForSelector('h1:text-is("Контролна табла")');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  await ctx.close();
});

test('equipment filters and module list pagination', async () => {
  const { page, ctx } = await open();
  await page.goto(`${base}#/equipment?type=module`);
  await page.waitForSelector('[data-role="range"]');
  assert.match(await page.textContent('[data-role="range"]'), /of 4,400/);
  await page.goto(`${base}#/equipment?type=inverter&status=attention`);
  await page.waitForSelector('[data-role="range"]');
  const rows = await page.$$eval('table.dt tbody tr .badge', (els) => els.map((e) => e.textContent.trim()));
  assert.ok(rows.length > 0 && rows.every((t) => t !== 'Operational'));
  await ctx.close();
});

test('mobile: bottom nav visible, drawer opens, no horizontal scroll', async () => {
  const { page, ctx } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  assert.ok(await page.isVisible('.bottomnav'));
  assert.ok(!(await page.isVisible('.sidebar .nav-item')));
  await page.click('.bottomnav button');
  await page.waitForSelector('.app[data-nav-open="true"]');
  await page.click('.sidebar a[data-nav="equipment"]');
  await page.waitForSelector('h1:text-is("Equipment")');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, `horizontal overflow ${overflow}px`);
  await ctx.close();
});

test('switching user and resetting demo data', async () => {
  const { page, ctx } = await open();
  await page.click('[data-menu="user"]');
  await page.click('[data-user="usr_e1"]');
  await page.waitForSelector('.userbtn:has-text("Marija Trajkovska")');
  await page.click('[data-menu="user"]');
  await page.click('[data-action="resetData"]');
  await page.click('dialog button[type="submit"]');
  await page.waitForSelector('.toast:has-text("Demo data restored")');
  assert.equal((await kpi(page, 'Inverters').textContent()).trim(), '94');
  await ctx.close();
});
```

- [ ] Run `npm run test:e2e`. Fix any failure at its root cause; never weaken an assertion to make it pass.
- [ ] Take screenshots at 1440×900 (light and dark) and 390×844 (sunlight) into the scratchpad and review them visually.
- [ ] Commit: `test(e2e): smoke suite for M1 shell, drill-down, audit, i18n, theme, mobile`.

### Task 19: Gap docs and push

**File:** `docs/gaps.md`

```md
# Gaps: real artefacts still needed

The V1 prototype runs on **synthetic** data (`js/seed/generate.js`, fixed seed). Each gap below lists the artefact we need from the client, what we assumed in its place, and what changes when the real artefact arrives.

| # | Artefact needed | Current assumption | Impact when real data arrives |
|---|---|---|---|
| 1 | As-built SLD + string plans per site | Strings sized to DC/AC 1.2 with 22 × 550 Wp modules; block/inverter layout auto-generated on a grid | Replace layout coordinates with the drawing; real string lengths change kWp per inverter |
| 2 | Module flash-test lists (serial + Pmax) | Random serials, Pmax 550–555 W; only SK01 tracked at module level | Import real serials for warranty claims; decide per site whether module-level tracking is worth it |
| 3 | Inverter fault/alarm exports (12+ months) | No history yet (M2 generates WO history from assumed failure rates) | Calibrate failure rates per model; seed the failure taxonomy from real alarm codes |
| 4 | Current fault reports (Viber/Excel/paper) | None | Validate the report-a-fault flow and required fields against real messages |
| 5 | Invoices (parts, services, labour) 12–24 months | Labour 1,200 MKD/h; inverter prices 300k–420k MKD; module 6,800 MKD | Financial reconciliation test (spec §10) becomes possible |
| 6 | O&M contract, warranty certificates, RMA history | Warranty 5–12 years by model from commissioning date | Correct warranty end dates; warranty recovery KPI becomes real |
| 7 | Manufacturer service manuals | M3 will use generic intervals | PM templates reflect vendor-specified intervals |
| 8 | Technician shadowing (1 day) | Mobile-first assumptions from industry practice | Service blueprint and field-flow validation |
| 9 | Real employee list and roles | 1 admin, 4 employees (1 inactive), fictional names | Replace users; set permission overrides |
| 10 | Tariff / PPA price | 5,500 MKD/MWh | Lost-energy priority (M2) depends on it |

Fonts load from Google Fonts with system fallbacks. Self-hosting them is a V2 item, needed for full offline use.
```

- [ ] Fix the spec numbers to match the generator (§8: about 94 inverters and 4,400 modules).
- [ ] Run `npm test` and `npm run test:e2e`; both must pass.
- [ ] Commit: `docs: gaps register for synthetic data assumptions`.
- [ ] `git push -u origin ccr-ea0799a0-7whc3n`.
