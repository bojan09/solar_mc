# M4 Part 2 — UI (Tasks 4–6)

### Task 4: Dictionaries, icons, navigation

**File:** `js/i18n/dict.js`

```js
import en from './en.js';
import mk from './mk.js';
import enM2 from './en-m2.js';
import mkM2 from './mk-m2.js';
import enM4 from './en-m4.js';
import mkM4 from './mk-m4.js';

export function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const both = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object';
    out[k] = both ? deepMerge(a[k], v) : v;
  }
  return out;
}

export const dicts = { en: [enM2, enM4].reduce(deepMerge, en), mk: [mkM2, mkM4].reduce(deepMerge, mk) };
```

**File:** `js/i18n/en-m4.js`

```js
export default {
  nav: { inventory: 'Inventory', suppliers: 'Suppliers', purchaseOrders: 'Purchase Orders', group: { supply: 'Supply' } },
  inv: {
    sub: 'Spare parts, stock levels and movements', parts: 'Parts', lowStock: 'Low stock', stockValue: 'Stock value', onOrderValue: 'On order',
    newPart: 'New part', editPart: 'Edit part', partNumber: 'Part number', category: 'Category', qty: 'On hand', minQty: 'Min. stock',
    onOrder: 'On order', unitCost: 'Unit cost (MKD)', value: 'Value', location: 'Location', supplier: 'Supplier', leadTime: 'Lead time (days)',
    criticality: 'Criticality', low: 'Low', receive: 'Receive stock', adjust: 'Adjust stock', delta: 'Change (+/−)',
    deltaHelp: 'Use a negative number to remove stock, e.g. -2.', reason: 'Reason / reference', ledger: 'Stock movements', balance: 'Balance',
    reference: 'Reference', usage12: 'Issued in last 12 months', order: 'Order', openPos: 'Open purchase orders', noOpenPos: 'No open orders for this part',
    allCategories: 'All categories', fromLow: 'Order low-stock parts', fromLowDone: '{count} draft purchase orders created',
    created: 'Part created', received: 'Stock received', adjusted: 'Stock adjusted', description: 'Description',
    chips: { all: 'All parts', low: 'Low stock' },
    kinds: { receive: 'Received', issue: 'Issued', adjust: 'Adjusted' },
    categories: { fans: 'Fans', filters: 'Filters', protection: 'Protection', connectors: 'Connectors', tools: 'Tools', cables: 'Cables', communication: 'Communication', switchgear: 'Switchgear', power: 'Power electronics', modules: 'Modules', inverters: 'Inverters', consumables: 'Consumables', other: 'Other' },
    crit: { A: 'A — critical', B: 'B — important', C: 'C — standard' },
    readOnly: 'You can view stock. Receiving and adjusting needs the inventory permission.',
  },
  sup: {
    sub: 'Supplier contacts, parts supplied and purchase history', new: 'New supplier', edit: 'Edit supplier', name: 'Name', contact: 'Contact person',
    email: 'Email', phone: 'Phone', address: 'Address', notes: 'Notes', parts: 'Parts supplied', spend: 'Purchase spend', openPos: 'Open POs',
    history: 'Purchase history', created: 'Supplier created', none: 'No purchase orders yet',
  },
  po: {
    sub: 'Orders to suppliers and deliveries', new: 'New purchase order', number: 'PO number', supplier: 'Supplier', orderDate: 'Ordered',
    expected: 'Expected', lines: 'Lines', total: 'Total', receivedValue: 'Received', openValue: 'Still to receive', late: 'Late',
    status: { draft: 'Draft', ordered: 'Ordered', partially_received: 'Partially received', received: 'Received', cancelled: 'Cancelled' },
    chips: { open: 'Open', draft: 'Draft', ordered: 'Ordered', partially_received: 'Partially received', received: 'Received', cancelled: 'Cancelled', all: 'All' },
    actions: { order: 'Place order', receive: 'Receive delivery', cancel: 'Cancel order', edit: 'Edit' },
    addLine: 'Add line', part: 'Part', ordered: 'Ordered', receivedQty: 'Received', open: 'Open', unitPrice: 'Unit price', lineTotal: 'Line total',
    priceHelp: 'Leave empty to use the part unit cost.', receiveTitle: 'Receive delivery',
    receiveHelp: 'Enter the quantity delivered for each line. Stock and spend update immediately.', receiptNote: 'Delivery note / reference',
    receipts: 'Deliveries', noReceipts: 'Nothing received yet', cancelTitle: 'Cancel purchase order', created: 'Purchase order {number} created',
    orderedToast: 'Order placed', receivedToast: 'Delivery received', emptyLines: 'No lines yet. Add parts below.', notes: 'Notes',
    cancelReason: 'Cancelled', summary: 'Summary', readOnly: 'Ordering and receiving needs the purchasing permission.', details: 'Details',
  },
  err: {
    part_number_required: 'Part number is required.', part_number_taken: 'This part number already exists.', invalid_date: 'Enter a valid date.',
    invalid_email: 'Enter a valid email address.', po_locked: 'Only draft orders can be edited.', po_empty: 'Add at least one line first.',
    duplicate_line: 'This part is already on the order.', nothing_to_receive: 'Enter at least one received quantity.',
    over_receipt: 'Received quantity is more than what is still open.', nothing_to_order: 'No low-stock parts need ordering.',
  },
  audit: {
    part: { create: '{part} ({pn}) created', update: '{part}: updated {fields}' },
    stock: { receive: '{part}: received {qty}', adjust: '{part}: stock adjusted {delta}' },
    supplier: { create: 'Supplier {name} created', update: 'Supplier {name}: updated {fields}' },
    po: {
      create: '{number} created for {supplier}', update: '{number}: updated {fields}', order: '{number} ordered ({total} MKD)',
      receive: '{number}: delivery received ({status})', cancel: '{number} cancelled', fromLowStock: '{count} draft POs created for {parts} low-stock parts',
    },
  },
};
```

**File:** `js/i18n/mk-m4.js`

```js
export default {
  nav: { inventory: 'Магацин', suppliers: 'Добавувачи', purchaseOrders: 'Нарачки', group: { supply: 'Набавка' } },
  inv: {
    sub: 'Резервни делови, залиха и движења', parts: 'Делови', lowStock: 'Ниска залиха', stockValue: 'Вредност на залиха', onOrderValue: 'Во нарачка',
    newPart: 'Нов дел', editPart: 'Уреди дел', partNumber: 'Шифра на дел', category: 'Категорија', qty: 'На залиха', minQty: 'Мин. залиха',
    onOrder: 'Во нарачка', unitCost: 'Единечна цена (MKD)', value: 'Вредност', location: 'Локација', supplier: 'Добавувач', leadTime: 'Рок на испорака (денови)',
    criticality: 'Критичност', low: 'Ниска', receive: 'Прими залиха', adjust: 'Корегирај залиха', delta: 'Промена (+/−)',
    deltaHelp: 'Користете негативен број за намалување, на пр. -2.', reason: 'Причина / референца', ledger: 'Движења на залиха', balance: 'Салдо',
    reference: 'Референца', usage12: 'Издадено во последните 12 месеци', order: 'Нарачај', openPos: 'Отворени нарачки', noOpenPos: 'Нема отворени нарачки за овој дел',
    allCategories: 'Сите категории', fromLow: 'Нарачај делови со ниска залиха', fromLowDone: 'Креирани се {count} нацрт-нарачки',
    created: 'Делот е креиран', received: 'Залихата е примена', adjusted: 'Залихата е корегирана', description: 'Опис',
    chips: { all: 'Сите делови', low: 'Ниска залиха' },
    kinds: { receive: 'Примено', issue: 'Издадено', adjust: 'Корекција' },
    categories: { fans: 'Вентилатори', filters: 'Филтри', protection: 'Заштита', connectors: 'Конектори', tools: 'Алати', cables: 'Кабли', communication: 'Комуникација', switchgear: 'Склопна опрема', power: 'Енергетска електроника', modules: 'Модули', inverters: 'Инвертори', consumables: 'Потрошен материјал', other: 'Друго' },
    crit: { A: 'A — критичен', B: 'B — важен', C: 'C — стандарден' },
    readOnly: 'Може да ја прегледувате залихата. За прием и корекција потребна е дозвола за магацин.',
  },
  sup: {
    sub: 'Контакти, делови што ги испорачуваат и историја на набавки', new: 'Нов добавувач', edit: 'Уреди добавувач', name: 'Назив', contact: 'Лице за контакт',
    email: 'Е-пошта', phone: 'Телефон', address: 'Адреса', notes: 'Белешки', parts: 'Делови што ги испорачува', spend: 'Трошок за набавки', openPos: 'Отворени нарачки',
    history: 'Историја на набавки', created: 'Добавувачот е креиран', none: 'Сè уште нема нарачки',
  },
  po: {
    sub: 'Нарачки до добавувачи и испораки', new: 'Нова нарачка', number: 'Број на нарачка', supplier: 'Добавувач', orderDate: 'Нарачано',
    expected: 'Очекувано', lines: 'Ставки', total: 'Вкупно', receivedValue: 'Примено', openValue: 'Преостанато за прием', late: 'Доцни',
    status: { draft: 'Нацрт', ordered: 'Нарачано', partially_received: 'Делумно примено', received: 'Примено', cancelled: 'Откажано' },
    chips: { open: 'Отворени', draft: 'Нацрт', ordered: 'Нарачани', partially_received: 'Делумно примени', received: 'Примени', cancelled: 'Откажани', all: 'Сите' },
    actions: { order: 'Испрати нарачка', receive: 'Прими испорака', cancel: 'Откажи нарачка', edit: 'Уреди' },
    addLine: 'Додај ставка', part: 'Дел', ordered: 'Нарачано', receivedQty: 'Примено', open: 'Отворено', unitPrice: 'Единечна цена', lineTotal: 'Вкупно ставка',
    priceHelp: 'Оставете празно за единечната цена на делот.', receiveTitle: 'Прими испорака',
    receiveHelp: 'Внесете ја испорачаната количина за секоја ставка. Залихата и трошокот се ажурираат веднаш.', receiptNote: 'Испратница / референца',
    receipts: 'Испораки', noReceipts: 'Сè уште ништо не е примено', cancelTitle: 'Откажи нарачка', created: 'Нарачката {number} е креирана',
    orderedToast: 'Нарачката е испратена', receivedToast: 'Испораката е примена', emptyLines: 'Нема ставки. Додајте делови подолу.', notes: 'Белешки',
    cancelReason: 'Откажано', summary: 'Преглед', readOnly: 'За нарачување и прием потребна е дозвола за набавки.', details: 'Детали',
  },
  err: {
    part_number_required: 'Шифрата на делот е задолжителна.', part_number_taken: 'Оваа шифра на дел веќе постои.', invalid_date: 'Внесете валиден датум.',
    invalid_email: 'Внесете валидна адреса за е-пошта.', po_locked: 'Може да се уредуваат само нацрт-нарачки.', po_empty: 'Прво додајте барем една ставка.',
    duplicate_line: 'Овој дел веќе е во нарачката.', nothing_to_receive: 'Внесете барем една примена количина.',
    over_receipt: 'Примената количина е поголема од преостанатата.', nothing_to_order: 'Нема делови со ниска залиха за нарачување.',
  },
  audit: {
    part: { create: '{part} ({pn}) креиран', update: '{part}: ажурирано {fields}' },
    stock: { receive: '{part}: примено {qty}', adjust: '{part}: корекција на залиха {delta}' },
    supplier: { create: 'Креиран добавувач {name}', update: 'Добавувач {name}: ажурирано {fields}' },
    po: {
      create: '{number} креирана за {supplier}', update: '{number}: ажурирано {fields}', order: '{number} нарачана ({total} MKD)',
      receive: '{number}: примена испорака ({status})', cancel: '{number} откажана', fromLowStock: 'Креирани {count} нацрт-нарачки за {parts} делови со ниска залиха',
    },
  },
};
```

Add four icons to the `P` map in `js/ui/icons.js`, just before its closing `};`:

```js
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  'shopping-cart': '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  'arrow-down-to-line': '<path d="M12 17V3M6 11l6 6 6-6M19 21H5"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
```

In `js/ui/routes.js`, add the views, routes and a navigation group:

```js
// imports (after the scan/q imports)
import * as inventory from './views/inventory.js';
import * as part from './views/part.js';
import * as suppliers from './views/suppliers.js';
import * as supplier from './views/supplier.js';
import * as purchaseOrders from './views/purchaseOrders.js';
import * as po from './views/po.js';

// ROUTES, before { path: '/activity', ... }
  { path: '/inventory', view: inventory, nav: 'inventory' },
  { path: '/parts/:id', view: part, nav: 'inventory' },
  { path: '/suppliers', view: suppliers, nav: 'suppliers' },
  { path: '/suppliers/:id', view: supplier, nav: 'suppliers' },
  { path: '/purchase-orders', view: purchaseOrders, nav: 'purchaseOrders' },
  { path: '/purchase-orders/:id', view: po, nav: 'purchaseOrders' },

// NAV, between the maintenance and insights groups
  { group: 'supply', items: [{ key: 'inventory', href: '#/inventory', icon: 'package' }, { key: 'suppliers', href: '#/suppliers', icon: 'truck' }, { key: 'purchaseOrders', href: '#/purchase-orders', icon: 'shopping-cart' }] },
```

In `js/ui/views/dashboard.js`, make the low-stock tile a link:

```js
// before
    ${kpiTile({ label: t('dash.lowStock'), value: n(low.length), icon: 'package', tone: low.length ? 'warn' : undefined })}
// after
    ${kpiTile({ label: t('dash.lowStock'), value: n(low.length), icon: 'package', tone: low.length ? 'warn' : undefined, href: '#/inventory?filter=low' })}
```

Append to `css/views.css`:

```css
.qty-pos { color: var(--ok); }
.qty-neg { color: var(--danger); }
.inline-num { width: 96px; height: 34px; text-align: right; }
.line-form { display: grid; grid-template-columns: minmax(0, 2fr) 110px 140px auto; gap: var(--sp-2); align-items: end; margin-top: var(--sp-3); }
@media (max-width: 767px) { .line-form { grid-template-columns: minmax(0, 1fr); } }
```

- [ ] Apply the changes. Run `npm test`; it should now PASS, including the key-usage test.

### Task 5: Supply components and dialogs

**File:** `js/ui/components/poBadges.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';

const TONE = { draft: 'neutral', ordered: 'info', partially_received: 'warn', received: 'ok', cancelled: 'neutral' };
const ICON = { draft: 'pencil', ordered: 'truck', partially_received: 'package', received: 'circle-check', cancelled: 'ban' };

export const poStatusBadge = (app, s) => html`<span class="badge badge-${TONE[s]}">${icon(ICON[s], 12)}${app.t(`po.status.${s}`)}</span>`;
export const lowBadge = (app) => html`<span class="badge badge-warn">${icon('alert-triangle', 12)}${app.t('inv.low')}</span>`;
```

**File:** `js/ui/views/supplyActions.js`

```js
import { html } from '../html.js';
import { addDays, isoDate } from '../../core/dates.js';
import { partQty } from '../../domain/inventory.js';

export const CATEGORIES = ['fans', 'filters', 'protection', 'connectors', 'tools', 'cables', 'communication', 'switchgear', 'power', 'modules', 'inverters', 'consumables', 'other'];

export async function partDialog(app, part = null) {
  const { t, repo } = app;
  const v = await app.form({
    title: part ? t('inv.editPart') : t('inv.newPart'),
    fields: [
      { name: 'partNumber', label: t('inv.partNumber'), required: true, value: part?.partNumber },
      { name: 'name', label: t('common.name'), required: true, value: part?.name },
      { name: 'category', label: t('inv.category'), type: 'select', value: part?.category || 'other', options: CATEGORIES.map((c) => ({ value: c, label: t(`inv.categories.${c}`) })) },
      { name: 'manufacturer', label: t('common.manufacturer'), value: part?.manufacturer },
      { name: 'unitCost', label: t('inv.unitCost'), type: 'number', required: true, value: part?.unitCost },
      { name: 'minQty', label: t('inv.minQty'), type: 'number', required: true, value: part?.minQty ?? 0 },
      { name: 'supplierId', label: t('inv.supplier'), type: 'select', placeholder: '—', value: part?.supplierId || '', options: repo.all('suppliers').map((s) => ({ value: s.id, label: s.name })) },
      { name: 'location', label: t('inv.location'), value: part?.location },
      { name: 'leadTimeDays', label: t('inv.leadTime'), type: 'number', value: part?.leadTimeDays ?? 7 },
      { name: 'criticality', label: t('inv.criticality'), type: 'select', value: part?.criticality || 'C', options: ['A', 'B', 'C'].map((c) => ({ value: c, label: t(`inv.crit.${c}`) })) },
    ],
  });
  if (!v) return;
  if (part) {
    if (app.run('part.update', { partId: part.id, changes: v }).ok) app.toast(t('wo.saved'));
    return;
  }
  const r = app.run('part.create', v);
  if (r.ok) { app.toast(t('inv.created')); app.navigate(`#/parts/${r.result.id}`); }
}

export async function receiveDialog(app, partId) {
  const { t, repo } = app;
  const part = repo.get('parts', partId);
  const v = await app.form({
    title: `${t('inv.receive')} · ${part.partNumber}`,
    fields: [
      { name: 'qty', label: t('common.quantity'), type: 'number', required: true, value: '1' },
      { name: 'unitCost', label: t('inv.unitCost'), type: 'number', value: part.unitCost },
      { name: 'reason', label: t('inv.reason'), required: true },
    ],
  });
  if (v && app.run('stock.receive', { partId, qty: Number(v.qty), unitCost: v.unitCost, reason: v.reason }).ok) app.toast(t('inv.received'));
}

export async function adjustDialog(app, partId) {
  const { t, repo } = app;
  const part = repo.get('parts', partId);
  const v = await app.form({
    title: `${t('inv.adjust')} · ${part.partNumber}`,
    body: html`<p class="muted">${t('inv.qty')}: <b class="mono">${partQty(repo, partId)}</b></p>`,
    fields: [
      { name: 'delta', label: t('inv.delta'), type: 'number', required: true, help: t('inv.deltaHelp') },
      { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
    ],
  });
  if (!v) return;
  const r = app.run('stock.adjust', { partId, delta: Number(v.delta), reason: v.reason });
  if (r.ok) app.toast(r.result.lowStock ? t('wo.lowStock', { part: part.name, qty: r.result.qtyAfter }) : t('inv.adjusted'));
}

export async function supplierDialog(app, s = null) {
  const { t } = app;
  const v = await app.form({
    title: s ? t('sup.edit') : t('sup.new'),
    fields: [
      { name: 'name', label: t('sup.name'), required: true, value: s?.name },
      { name: 'contact', label: t('sup.contact'), value: s?.contact },
      { name: 'email', label: t('sup.email'), type: 'email', value: s?.email },
      { name: 'phone', label: t('sup.phone'), type: 'tel', value: s?.phone },
      { name: 'address', label: t('sup.address'), value: s?.address },
      { name: 'notes', label: t('sup.notes'), type: 'textarea', value: s?.notes },
    ],
  });
  if (!v) return;
  if (s) { if (app.run('supplier.update', { supplierId: s.id, changes: v }).ok) app.toast(t('wo.saved')); return; }
  const r = app.run('supplier.create', v);
  if (r.ok) { app.toast(t('sup.created')); app.navigate(`#/suppliers/${r.result.id}`); }
}

export async function newPoDialog(app, { supplierId = '', lines = [] } = {}) {
  const { t, repo } = app;
  const v = await app.form({
    title: t('po.new'),
    fields: [
      { name: 'supplierId', label: t('po.supplier'), type: 'select', required: true, placeholder: t('common.choose'), value: supplierId, options: repo.all('suppliers').map((s) => ({ value: s.id, label: s.name })) },
      { name: 'expectedDate', label: t('po.expected'), type: 'date', value: isoDate(addDays(app.clock.today(), 14)) },
      { name: 'notes', label: t('po.notes'), type: 'textarea' },
    ],
  });
  if (!v) return;
  const r = app.run('po.create', { ...v, lines });
  if (r.ok) { app.toast(t('po.created', { number: r.result.number })); app.navigate(`#/purchase-orders/${r.result.id}`); }
}

export function orderLowStock(app) {
  const r = app.run('po.fromLowStock', {});
  if (r.ok) { app.toast(app.t('inv.fromLowDone', { count: r.result.ids.length })); app.navigate('#/purchase-orders?filter=draft'); }
}
```

### Task 6: Views

**File:** `js/ui/views/inventory.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import { kpiTile } from '../components/cards.js';
import { dataTable } from '../components/table.js';
import { lowBadge } from '../components/poBadges.js';
import { partQty } from '../../domain/inventory.js';
import { onOrderQty, INBOUND_PO, lineOpen } from '../../domain/purchasing.js';
import { CATEGORIES, partDialog, orderLowStock } from './supplyActions.js';

let chip = 'all';
let cat = '';
let lastQuery = null;

export const title = (app) => app.t('nav.inventory');

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const qk = JSON.stringify(query);
  if (qk !== lastQuery) { lastQuery = qk; chip = query.filter === 'low' ? 'low' : 'all'; cat = ''; app.tableState('inventory', { sort: 'partNumber' }).page = 1; }
  const all = repo.all('parts').map((p) => {
    const qty = partQty(repo, p.id);
    return { ...p, qty, onOrder: onOrderQty(repo, p.id), value: qty * p.unitCost, low: qty <= p.minQty, supplier: repo.get('suppliers', p.supplierId)?.name || '' };
  });
  const lowCount = all.filter((r) => r.low).length;
  const rows = all.filter((r) => (chip === 'all' || r.low) && (!cat || r.category === cat));
  const onOrderValue = repo.where('purchaseOrders', (po) => INBOUND_PO.includes(po.status)).reduce((s, po) => s + po.lines.reduce((a, l) => a + lineOpen(l) * l.unitPrice, 0), 0);
  const cols = [
    { key: 'partNumber', label: t('inv.partNumber'), render: (r) => html`<a class="mono" href="#/parts/${r.id}">${r.partNumber}</a>` },
    { key: 'name', label: t('common.name') },
    { key: 'category', label: t('inv.category'), text: (r) => t(`inv.categories.${r.category}`) },
    { key: 'qty', label: t('inv.qty'), num: true, render: (r) => html`${r.low ? lowBadge(app) : ''} <span class="mono">${i18n.num(r.qty)}</span>` },
    { key: 'minQty', label: t('inv.minQty'), num: true },
    { key: 'onOrder', label: t('inv.onOrder'), num: true, render: (r) => (r.onOrder ? i18n.num(r.onOrder) : '—') },
    { key: 'unitCost', label: t('inv.unitCost'), num: true, render: (r) => i18n.money(r.unitCost) },
    { key: 'value', label: t('inv.value'), num: true, render: (r) => i18n.money(r.value) },
    { key: 'location', label: t('inv.location') },
    { key: 'supplier', label: t('inv.supplier') },
  ];
  const toolbar = html`<label><span class="sr-only">${t('inv.category')}</span><select class="select" id="inv-cat" data-change="cat"><option value="">${t('inv.allCategories')}</option>${CATEGORIES.filter((c) => all.some((r) => r.category === c)).map((c) =>
    html`<option value="${c}" ${c === cat ? 'selected' : ''}>${t(`inv.categories.${c}`)}</option>`)}</select></label>`;
  return html`<div class="page-head"><div><h1>${t('nav.inventory')}</h1><div class="sub">${t('inv.sub')}</div></div>
    <div class="page-actions">
      ${app.can('managePOs') ? html`<button class="btn" type="button" data-action="orderLow">${icon('shopping-cart', 16)}${t('inv.fromLow')}</button>` : ''}
      ${app.can('manageInventory') ? html`<button class="btn btn-primary" type="button" data-action="newPart">${icon('plus', 16)}${t('inv.newPart')}</button>` : ''}
    </div></div>
  <section class="kpi-grid">
    ${kpiTile({ label: t('inv.parts'), value: i18n.num(all.length), icon: 'package' })}
    ${kpiTile({ label: t('inv.lowStock'), value: i18n.num(lowCount), icon: 'alert-triangle', tone: lowCount ? 'warn' : undefined, href: '#/inventory?filter=low' })}
    ${kpiTile({ label: t('inv.stockValue'), value: i18n.money(all.reduce((s, r) => s + r.value, 0)), icon: 'database' })}
    ${kpiTile({ label: t('inv.onOrderValue'), value: i18n.money(onOrderValue), icon: 'truck', href: '#/purchase-orders' })}
  </section>
  <div class="chips" role="group">${['all', 'low'].map((c) => html`<button type="button" data-action="chip" data-chip="${c}" aria-pressed="${c === chip}">${t(`inv.chips.${c}`)}<span class="n">${i18n.num(c === 'low' ? lowCount : all.length)}</span></button>`)}</div>
  ${app.can('manageInventory') ? '' : html`<p class="warn-note">${icon('shield-check', 14)}${t('inv.readOnly')}</p>`}
  <section class="card flush">${dataTable(app, { id: 'inventory', columns: cols, rows, state: app.tableState('inventory', { sort: 'partNumber' }), toolbar })}</section>`;
}

export const actions = {
  chip(app, el) { chip = el.dataset.chip; app.tableState('inventory').page = 1; app.renderMain(); },
  cat(app, el) { cat = el.value; app.tableState('inventory').page = 1; app.renderMain(); },
  newPart: (app) => partDialog(app),
  orderLow: (app) => orderLowStock(app),
};
```

**File:** `js/ui/views/part.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import { card, kpiTile } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { lowBadge, poStatusBadge } from '../components/poBadges.js';
import { notFound, userName, auditTimeline, byAtDesc } from './common.js';
import { partQty } from '../../domain/inventory.js';
import { onOrderQty, reorderQty, lineOpen, OPEN_PO } from '../../domain/purchasing.js';
import { partDialog, receiveDialog, adjustDialog, newPoDialog } from './supplyActions.js';

export const title = (app, { id }) => app.repo.get('parts', id)?.name || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const p = repo.get('parts', id);
  if (!p) return notFound(app);
  const qty = partQty(repo, p.id);
  const low = qty <= p.minQty;
  const sup = p.supplierId && repo.get('suppliers', p.supplierId);
  const moves = repo.where('stockMovements', (m) => m.partId === p.id).sort((a, b) => a.at.localeCompare(b.at));
  let bal = 0;
  const ledger = moves.map((m) => ({ ...m, balance: (bal += m.qty) })).reverse();
  const yearAgo = new Date(app.clock.today().getTime() - 365 * 86400000).toISOString();
  const issued12 = moves.filter((m) => m.kind === 'issue' && m.at >= yearAgo).reduce((s, m) => s - m.qty, 0);
  const openPos = repo.where('purchaseOrders', (po) => OPEN_PO.includes(po.status) && po.lines.some((l) => l.partId === p.id && lineOpen(l) > 0));
  const ref = (m) => {
    if (m.workOrderId) { const w = repo.get('workOrders', m.workOrderId); return html`<a class="mono" href="#/work-orders/${m.workOrderId}">${w?.number}</a>`; }
    if (m.purchaseOrderId) { const po = repo.get('purchaseOrders', m.purchaseOrderId); return html`<a class="mono" href="#/purchase-orders/${m.purchaseOrderId}">${po?.number}</a>`; }
    return m.reason || '—';
  };
  const btns = [];
  if (app.can('managePOs') && sup) btns.push(html`<button class="btn" type="button" data-action="order" data-id="${p.id}">${icon('shopping-cart', 16)}${t('inv.order')}</button>`);
  if (app.can('manageInventory')) {
    btns.push(html`<button class="btn" type="button" data-action="adjust" data-id="${p.id}">${icon('sliders', 16)}${t('inv.adjust')}</button>`);
    btns.push(html`<button class="btn" type="button" data-action="edit" data-id="${p.id}">${icon('pencil', 16)}${t('profile.edit')}</button>`);
    btns.push(html`<button class="btn btn-primary" type="button" data-action="receive" data-id="${p.id}">${icon('arrow-down-to-line', 16)}${t('inv.receive')}</button>`);
  }
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/inventory">${t('nav.inventory')}</a>${icon('chevron-right', 12)}<span aria-current="page">${p.partNumber}</span></nav>
  <div class="page-head"><div><h1>${p.name}</h1><div class="sub"><span class="mono">${p.partNumber}</span>${pill(t(`inv.categories.${p.category}`), 'info')}${pill(t(`inv.crit.${p.criticality}`), 'neutral')}${low ? lowBadge(app) : ''}</div></div>
    <div class="page-actions">${btns}</div></div>
  <section class="kpi-grid">
    ${kpiTile({ label: t('inv.qty'), value: i18n.num(qty), icon: 'package', tone: low ? 'warn' : undefined })}
    ${kpiTile({ label: t('inv.minQty'), value: i18n.num(p.minQty), icon: 'alert-triangle' })}
    ${kpiTile({ label: t('inv.onOrder'), value: i18n.num(onOrderQty(repo, p.id)), icon: 'truck' })}
    ${kpiTile({ label: t('inv.value'), value: i18n.money(qty * p.unitCost), icon: 'database' })}
    ${kpiTile({ label: t('inv.usage12'), value: i18n.num(issued12), icon: 'wrench' })}
  </section>
  <div class="grid-2">
    ${card({ title: t('po.details'), icon: 'file-text', body: html`<dl class="dl">
      <dt>${t('inv.partNumber')}</dt><dd class="mono">${p.partNumber}</dd>
      <dt>${t('common.manufacturer')}</dt><dd>${p.manufacturer || '—'}</dd>
      <dt>${t('inv.supplier')}</dt><dd>${sup ? html`<a href="#/suppliers/${sup.id}">${sup.name}</a>` : '—'}</dd>
      <dt>${t('inv.location')}</dt><dd class="mono">${p.location || '—'}</dd>
      <dt>${t('inv.leadTime')}</dt><dd>${p.leadTimeDays}</dd>
      <dt>${t('inv.unitCost')}</dt><dd class="mono">${i18n.money(p.unitCost)}</dd>
      <dt>${t('inv.description')}</dt><dd>${p.description || '—'}</dd></dl>` })}
    ${card({ title: t('inv.openPos'), icon: 'truck', body: openPos.length
      ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('po.number')}</th><th>${t('common.status')}</th><th class="num">${t('po.open')}</th><th>${t('po.expected')}</th></tr></thead><tbody>${openPos.map((po) =>
        html`<tr><td><a class="mono" href="#/purchase-orders/${po.id}">${po.number}</a></td><td>${poStatusBadge(app, po.status)}</td><td class="num">${lineOpen(po.lines.find((l) => l.partId === p.id))}</td><td>${i18n.date(po.expectedDate)}</td></tr>`)}</tbody></table></div>`
      : html`<div class="empty-state">${t('inv.noOpenPos')}</div>` })}
  </div>
  ${card({ title: t('inv.ledger'), icon: 'activity', flush: true, body: html`<div class="table-wrap"><table class="dt" id="ledger"><thead><tr><th>${t('common.date')}</th><th>${t('common.type')}</th><th class="num">${t('common.quantity')}</th><th class="num">${t('inv.balance')}</th><th>${t('inv.reference')}</th><th>${t('common.user')}</th></tr></thead><tbody>${ledger.map((m) =>
    html`<tr><td>${i18n.dateTime(m.at)}</td><td>${t(`inv.kinds.${m.kind}`)}</td><td class="num ${m.qty > 0 ? 'qty-pos' : 'qty-neg'}">${m.qty > 0 ? '+' : ''}${m.qty}</td><td class="num">${m.balance}</td><td>${ref(m)}</td><td>${userName(app, m.createdBy)}</td></tr>`)}</tbody></table></div>` })}
  <div style="height:var(--sp-4)"></div>
  ${card({ title: t('common.history'), icon: 'history', body: auditTimeline(app, repo.where('audit', (a) => a.entityId === p.id).sort(byAtDesc)) })}`;
}

export const actions = {
  receive: (app, el) => receiveDialog(app, el.dataset.id),
  adjust: (app, el) => adjustDialog(app, el.dataset.id),
  edit: (app, el) => partDialog(app, app.repo.get('parts', el.dataset.id)),
  order(app, el) {
    const p = app.repo.get('parts', el.dataset.id);
    newPoDialog(app, { supplierId: p.supplierId, lines: [{ partId: p.id, qty: reorderQty(app.repo, p), unitPrice: p.unitCost }] });
  },
};
```

**File:** `js/ui/views/suppliers.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import { dataTable } from '../components/table.js';
import { OPEN_PO } from '../../domain/purchasing.js';
import { supplierDialog } from './supplyActions.js';

export const title = (app) => app.t('nav.suppliers');

export const supplierSpend = (repo, supplierId) => {
  const ids = new Set(repo.where('purchaseOrders', (po) => po.supplierId === supplierId).map((po) => po.id));
  return repo.where('costLines', (c) => c.kind === 'purchase' && ids.has(c.purchaseOrderId)).reduce((s, c) => s + c.amount, 0);
};

export function render(app) {
  const { repo, t, i18n } = app;
  const rows = repo.all('suppliers').map((s) => ({
    ...s, parts: repo.where('parts', (p) => p.supplierId === s.id).length,
    openPos: repo.where('purchaseOrders', (po) => po.supplierId === s.id && OPEN_PO.includes(po.status)).length, spend: supplierSpend(repo, s.id),
  }));
  const cols = [
    { key: 'name', label: t('sup.name'), render: (r) => html`<a href="#/suppliers/${r.id}">${r.name}</a>` },
    { key: 'contact', label: t('sup.contact') },
    { key: 'phone', label: t('sup.phone'), render: (r) => (r.phone ? html`<a href="tel:${r.phone.replace(/\s/g, '')}">${r.phone}</a>` : '—') },
    { key: 'email', label: t('sup.email'), render: (r) => (r.email ? html`<a href="mailto:${r.email}">${r.email}</a>` : '—') },
    { key: 'parts', label: t('sup.parts'), num: true },
    { key: 'openPos', label: t('sup.openPos'), num: true },
    { key: 'spend', label: t('sup.spend'), num: true, render: (r) => i18n.money(r.spend) },
  ];
  return html`<div class="page-head"><div><h1>${t('nav.suppliers')}</h1><div class="sub">${t('sup.sub')}</div></div>
    <div class="page-actions">${app.can('managePOs') ? html`<button class="btn btn-primary" type="button" data-action="newSupplier">${icon('plus', 16)}${t('sup.new')}</button>` : ''}</div></div>
  <section class="card flush">${dataTable(app, { id: 'suppliers', columns: cols, rows, state: app.tableState('suppliers', { sort: 'name' }) })}</section>`;
}

export const actions = { newSupplier: (app) => supplierDialog(app) };
```

**File:** `js/ui/views/supplier.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { lowBadge, poStatusBadge } from '../components/poBadges.js';
import { notFound, auditTimeline, byAtDesc } from './common.js';
import { partQty } from '../../domain/inventory.js';
import { poTotal, OPEN_PO } from '../../domain/purchasing.js';
import { supplierSpend } from './suppliers.js';
import { supplierDialog, newPoDialog } from './supplyActions.js';

export const title = (app, { id }) => app.repo.get('suppliers', id)?.name || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const s = repo.get('suppliers', id);
  if (!s) return notFound(app);
  const parts = repo.where('parts', (p) => p.supplierId === s.id).sort((a, b) => a.partNumber.localeCompare(b.partNumber));
  const pos = repo.where('purchaseOrders', (po) => po.supplierId === s.id).sort((a, b) => b.number.localeCompare(a.number));
  const can = app.can('managePOs');
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/suppliers">${t('nav.suppliers')}</a>${icon('chevron-right', 12)}<span aria-current="page">${s.name}</span></nav>
  <div class="page-head"><div><h1>${s.name}</h1><div class="sub">${s.address}</div></div>
    <div class="page-actions">${can ? html`<button class="btn" type="button" data-action="edit" data-id="${s.id}">${icon('pencil', 16)}${t('profile.edit')}</button><button class="btn btn-primary" type="button" data-action="newPo" data-id="${s.id}">${icon('plus', 16)}${t('po.new')}</button>` : ''}</div></div>
  <div class="grid-2">
    ${card({ title: t('sup.contact'), icon: 'user', body: html`<dl class="dl">
      <dt>${t('sup.contact')}</dt><dd>${s.contact || '—'}</dd>
      <dt>${t('sup.phone')}</dt><dd>${s.phone ? html`<a href="tel:${s.phone.replace(/\s/g, '')}">${s.phone}</a>` : '—'}</dd>
      <dt>${t('sup.email')}</dt><dd>${s.email ? html`<a href="mailto:${s.email}">${s.email}</a>` : '—'}</dd>
      <dt>${t('sup.address')}</dt><dd>${s.address || '—'}</dd>
      <dt>${t('sup.notes')}</dt><dd>${s.notes || '—'}</dd>
      <dt>${t('sup.spend')}</dt><dd class="mono">${i18n.money(supplierSpend(repo, s.id))}</dd>
      <dt>${t('sup.openPos')}</dt><dd>${pos.filter((po) => OPEN_PO.includes(po.status)).length}</dd></dl>` })}
    ${card({ title: t('sup.parts'), icon: 'package', body: parts.length
      ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('inv.partNumber')}</th><th>${t('common.name')}</th><th class="num">${t('inv.qty')}</th></tr></thead><tbody>${parts.map((p) => {
        const q = partQty(repo, p.id);
        return html`<tr><td><a class="mono" href="#/parts/${p.id}">${p.partNumber}</a></td><td>${p.name}</td><td class="num">${q <= p.minQty ? lowBadge(app) : ''} ${q}</td></tr>`;
      })}</tbody></table></div>`
      : html`<div class="empty-state">—</div>` })}
  </div>
  ${card({ title: t('sup.history'), icon: 'shopping-cart', body: pos.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('po.number')}</th><th>${t('common.status')}</th><th>${t('po.orderDate')}</th><th>${t('po.expected')}</th><th class="num">${t('po.total')}</th></tr></thead><tbody>${pos.map((po) =>
      html`<tr><td><a class="mono" href="#/purchase-orders/${po.id}">${po.number}</a></td><td>${poStatusBadge(app, po.status)}</td><td>${i18n.date(po.orderDate)}</td><td>${i18n.date(po.expectedDate)}</td><td class="num">${i18n.money(poTotal(po))}</td></tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('sup.none')}</div>` })}
  <div style="height:var(--sp-4)"></div>
  ${card({ title: t('common.history'), icon: 'history', body: auditTimeline(app, repo.where('audit', (a) => a.entityId === s.id).sort(byAtDesc)) })}`;
}

export const actions = {
  edit: (app, el) => supplierDialog(app, app.repo.get('suppliers', el.dataset.id)),
  newPo: (app, el) => newPoDialog(app, { supplierId: el.dataset.id }),
};
```

**File:** `js/ui/views/purchaseOrders.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import { dataTable } from '../components/table.js';
import { poStatusBadge } from '../components/poBadges.js';
import { OPEN_PO, poTotal, poReceivedValue, isPoOverdue, PO_STATUSES } from '../../domain/purchasing.js';
import { newPoDialog, orderLowStock } from './supplyActions.js';

const CHIPS = ['open', 'draft', 'ordered', 'partially_received', 'received', 'cancelled', 'all'];
let chip = 'open';
let lastQuery = null;

export const title = (app) => app.t('nav.purchaseOrders');

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const qk = JSON.stringify(query);
  if (qk !== lastQuery) { lastQuery = qk; if (CHIPS.includes(query.filter)) chip = query.filter; app.tableState('pos', { sort: 'number', dir: 'desc' }).page = 1; }
  const today = app.clock.todayIso();
  const match = (c, po) => (c === 'all' ? true : c === 'open' ? OPEN_PO.includes(po.status) : po.status === c);
  const all = repo.all('purchaseOrders');
  const rows = all.filter((po) => match(chip, po)).map((po) => ({
    ...po, supplier: repo.get('suppliers', po.supplierId)?.name || '', total: poTotal(po), received: poReceivedValue(po), lineCount: po.lines.length, late: isPoOverdue(po, today),
  }));
  const cols = [
    { key: 'number', label: t('po.number'), render: (r) => html`<a class="mono" href="#/purchase-orders/${r.id}">${r.number}</a>` },
    { key: 'supplier', label: t('po.supplier') },
    { key: 'status', label: t('common.status'), text: (r) => t(`po.status.${r.status}`), sortValue: (r) => PO_STATUSES.indexOf(r.status), render: (r) => html`${poStatusBadge(app, r.status)}${r.late ? html` <span class="badge badge-danger">${t('po.late')}</span>` : ''}` },
    { key: 'orderDate', label: t('po.orderDate'), searchable: false, render: (r) => i18n.date(r.orderDate) },
    { key: 'expectedDate', label: t('po.expected'), searchable: false, render: (r) => i18n.date(r.expectedDate) },
    { key: 'lineCount', label: t('po.lines'), num: true },
    { key: 'total', label: t('po.total'), num: true, render: (r) => i18n.money(r.total) },
    { key: 'received', label: t('po.receivedValue'), num: true, render: (r) => i18n.money(r.received) },
  ];
  const can = app.can('managePOs');
  return html`<div class="page-head"><div><h1>${t('nav.purchaseOrders')}</h1><div class="sub">${t('po.sub')}</div></div>
    <div class="page-actions">${can ? html`<button class="btn" type="button" data-action="orderLow">${icon('shopping-cart', 16)}${t('inv.fromLow')}</button><button class="btn btn-primary" type="button" data-action="newPo">${icon('plus', 16)}${t('po.new')}</button>` : ''}</div></div>
  <div class="chips" role="group">${CHIPS.map((c) => html`<button type="button" data-action="chip" data-chip="${c}" aria-pressed="${c === chip}">${t(`po.chips.${c}`)}<span class="n">${i18n.num(all.filter((po) => match(c, po)).length)}</span></button>`)}</div>
  <section class="card flush">${dataTable(app, { id: 'pos', columns: cols, rows, state: app.tableState('pos', { sort: 'number', dir: 'desc' }) })}</section>`;
}

export const actions = {
  chip(app, el) { chip = el.dataset.chip; app.tableState('pos').page = 1; app.renderMain(); },
  newPo: (app) => newPoDialog(app),
  orderLow: (app) => orderLowStock(app),
};
```

**File:** `js/ui/views/po.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { poStatusBadge } from '../components/poBadges.js';
import { notFound, userName, auditTimeline, byAtDesc } from './common.js';
import { INBOUND_PO, OPEN_PO, lineOpen, poTotal, poReceivedValue, isPoOverdue } from '../../domain/purchasing.js';

export const title = (app, { id }) => app.repo.get('purchaseOrders', id)?.number || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const po = repo.get('purchaseOrders', id);
  if (!po) return notFound(app);
  const sup = repo.get('suppliers', po.supplierId);
  const can = app.can('managePOs');
  const draft = po.status === 'draft' && can;
  const part = (pid) => repo.get('parts', pid);
  const btns = [];
  if (can && OPEN_PO.includes(po.status)) btns.push(html`<button class="btn" type="button" data-action="cancel" data-id="${po.id}">${icon('ban', 16)}${t('po.actions.cancel')}</button>`);
  if (draft) btns.push(html`<button class="btn" type="button" data-action="editHeader" data-id="${po.id}">${icon('pencil', 16)}${t('po.actions.edit')}</button>`);
  if (draft) btns.push(html`<button class="btn btn-primary" type="button" data-action="order" data-id="${po.id}">${icon('truck', 16)}${t('po.actions.order')}</button>`);
  if (can && INBOUND_PO.includes(po.status)) btns.push(html`<button class="btn btn-primary" type="button" data-action="receive" data-id="${po.id}">${icon('arrow-down-to-line', 16)}${t('po.actions.receive')}</button>`);
  const lineRow = (l) => {
    const p = part(l.partId);
    const qtyCell = draft ? html`<input class="input inline-num" type="number" min="1" id="ql-${l.partId}" data-change="line" data-field="qty" data-part="${l.partId}" value="${l.qty}" aria-label="${t('po.ordered')} ${p.partNumber}">` : l.qty;
    const priceCell = draft ? html`<input class="input inline-num" type="number" min="0" id="pl-${l.partId}" data-change="line" data-field="unitPrice" data-part="${l.partId}" value="${l.unitPrice}" aria-label="${t('po.unitPrice')} ${p.partNumber}">` : i18n.money(l.unitPrice);
    return html`<tr><td><a class="mono" href="#/parts/${p.id}">${p.partNumber}</a><br><span class="muted small">${p.name}</span></td><td class="num">${qtyCell}</td><td class="num">${l.receivedQty || 0}</td><td class="num">${lineOpen(l)}</td><td class="num">${priceCell}</td><td class="num">${i18n.money(l.qty * l.unitPrice)}</td>${draft ? html`<td><button class="btn btn-sm btn-icon btn-ghost" type="button" data-action="removeLine" data-part="${l.partId}" aria-label="${t('common.remove')}">${icon('x', 14)}</button></td>` : ''}</tr>`;
  };
  const available = repo.all('parts').filter((p) => !po.lines.some((l) => l.partId === p.id))
    .sort((a, b) => (a.supplierId === po.supplierId ? 0 : 1) - (b.supplierId === po.supplierId ? 0 : 1) || a.partNumber.localeCompare(b.partNumber));
  const addForm = draft ? html`<form class="line-form" data-submit="addLine" data-id="${po.id}">
      <div class="field"><label for="al-part">${t('po.part')}</label><select class="select" id="al-part" name="partId" required><option value="">${t('common.choose')}</option>${available.map((p) => html`<option value="${p.id}">${p.partNumber} · ${p.name}</option>`)}</select></div>
      <div class="field"><label for="al-qty">${t('common.quantity')}</label><input class="input" id="al-qty" name="qty" type="number" min="1" value="1"></div>
      <div class="field"><label for="al-price">${t('po.unitPrice')}</label><input class="input" id="al-price" name="unitPrice" type="number" min="0" placeholder="${t('po.priceHelp')}"></div>
      <button class="btn" type="submit">${icon('plus', 16)}${t('po.addLine')}</button></form>` : '';
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/purchase-orders">${t('nav.purchaseOrders')}</a>${icon('chevron-right', 12)}<span aria-current="page">${po.number}</span></nav>
  <div class="page-head"><div><h1 class="mono">${po.number}</h1><div class="sub">${poStatusBadge(app, po.status)}${isPoOverdue(po, app.clock.todayIso()) ? pill(t('po.late'), 'danger') : ''}<a href="#/suppliers/${sup.id}">${sup.name}</a></div></div>
    <div class="page-actions">${btns}</div></div>
  ${can ? '' : html`<p class="warn-note">${icon('shield-check', 14)}${t('po.readOnly')}</p>`}
  <div class="grid-2">
    ${card({ title: t('po.details'), icon: 'file-text', body: html`<dl class="dl">
      <dt>${t('po.supplier')}</dt><dd><a href="#/suppliers/${sup.id}">${sup.name}</a>${sup.contact ? html` · ${sup.contact}` : ''}</dd>
      <dt>${t('po.orderDate')}</dt><dd>${i18n.date(po.orderDate)}</dd>
      <dt>${t('po.expected')}</dt><dd>${i18n.date(po.expectedDate)}</dd>
      <dt>${t('po.notes')}</dt><dd>${po.notes || '—'}</dd>
      ${po.cancelReason ? html`<dt>${t('po.cancelReason')}</dt><dd>${po.cancelReason}</dd>` : ''}</dl>` })}
    ${card({ title: t('po.summary'), icon: 'shopping-cart', body: html`<dl class="dl">
      <dt>${t('po.total')}</dt><dd class="mono" data-role="po-total">${i18n.money(poTotal(po))}</dd>
      <dt>${t('po.receivedValue')}</dt><dd class="mono">${i18n.money(poReceivedValue(po))}</dd>
      <dt>${t('po.openValue')}</dt><dd class="mono">${i18n.money(po.status === 'cancelled' ? 0 : poTotal(po) - poReceivedValue(po))}</dd></dl>` })}
  </div>
  ${card({ title: t('po.lines'), icon: 'package', body: html`${po.lines.length ? html`<div class="table-wrap"><table class="dt" id="po-lines"><thead><tr><th>${t('po.part')}</th><th class="num">${t('po.ordered')}</th><th class="num">${t('po.receivedQty')}</th><th class="num">${t('po.open')}</th><th class="num">${t('po.unitPrice')}</th><th class="num">${t('po.lineTotal')}</th>${draft ? html`<th></th>` : ''}</tr></thead><tbody>${po.lines.map(lineRow)}</tbody></table></div>` : html`<div class="empty-state">${t('po.emptyLines')}</div>`}${addForm}` })}
  <div class="grid-2" style="margin-top:var(--sp-4)">
    ${card({ title: t('po.receipts'), icon: 'arrow-down-to-line', body: po.receipts?.length
      ? html`<ol class="timeline">${[...po.receipts].reverse().map((r) => html`<li><div><div>${r.lines.map((l) => `${l.qty} × ${part(l.partId)?.name}`).join(', ')}</div><div class="when">${i18n.dateTime(r.at)} · ${userName(app, r.by)}${r.note ? html` · “${r.note}”` : ''}</div></div></li>`)}</ol>`
      : html`<div class="empty-state">${t('po.noReceipts')}</div>` })}
    ${card({ title: t('common.history'), icon: 'history', body: auditTimeline(app, repo.where('audit', (a) => a.entityId === po.id).sort(byAtDesc)) })}
  </div>`;
}

const get = (app, id) => app.repo.get('purchaseOrders', id);
const linesOf = (po) => po.lines.map(({ partId, qty, unitPrice }) => ({ partId, qty, unitPrice }));
const current = (app) => get(app, decodeURIComponent(location.hash.split('/').pop().split('?')[0]));

export const actions = {
  order(app, el) { if (app.run('po.order', { poId: el.dataset.id }).ok) app.toast(app.t('po.orderedToast')); },
  async cancel(app, el) {
    const v = await app.form({ title: app.t('po.cancelTitle'), danger: true, submitLabel: app.t('po.actions.cancel'), fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v) app.run('po.cancel', { poId: el.dataset.id, reason: v.reason });
  },
  async editHeader(app, el) {
    const { t, repo } = app;
    const po = get(app, el.dataset.id);
    const v = await app.form({ title: `${t('po.actions.edit')} · ${po.number}`, fields: [
      { name: 'supplierId', label: t('po.supplier'), type: 'select', required: true, value: po.supplierId, options: repo.all('suppliers').map((s) => ({ value: s.id, label: s.name })) },
      { name: 'expectedDate', label: t('po.expected'), type: 'date', value: po.expectedDate || '' },
      { name: 'notes', label: t('po.notes'), type: 'textarea', value: po.notes },
    ] });
    if (v && app.run('po.update', { poId: po.id, changes: v }).ok) app.toast(t('wo.saved'));
  },
  async receive(app, el) {
    const { t, repo } = app;
    const po = get(app, el.dataset.id);
    const open = po.lines.filter((l) => lineOpen(l) > 0);
    const v = await app.form({
      title: `${t('po.receiveTitle')} · ${po.number}`, body: html`<p class="muted small">${t('po.receiveHelp')}</p>`, submitLabel: t('po.actions.receive'),
      fields: [...open.map((l) => { const p = repo.get('parts', l.partId); return { name: `q_${l.partId}`, label: `${p.partNumber} · ${p.name} (${t('po.open')}: ${lineOpen(l)})`, type: 'number', value: String(lineOpen(l)) }; }),
        { name: 'note', label: t('po.receiptNote'), type: 'text' }],
    });
    if (!v) return;
    const lines = open.map((l) => ({ partId: l.partId, qty: Number(v[`q_${l.partId}`] || 0) }));
    if (app.run('po.receive', { poId: po.id, lines, note: v.note }).ok) app.toast(t('po.receivedToast'));
  },
  line(app, el) {
    const po = current(app);
    const lines = linesOf(po).map((l) => (l.partId === el.dataset.part ? { ...l, [el.dataset.field]: el.value } : l));
    if (!app.run('po.update', { poId: po.id, changes: { lines } }).ok) app.renderMain();
  },
  removeLine(app, el) {
    const po = current(app);
    app.run('po.update', { poId: po.id, changes: { lines: linesOf(po).filter((l) => l.partId !== el.dataset.part) } });
  },
  addLine(app, form) {
    const po = get(app, form.dataset.id);
    const fd = new FormData(form);
    const partId = fd.get('partId');
    if (!partId) { app.toast(app.t('err.required'), 'err'); return; }
    const price = String(fd.get('unitPrice') || '').trim();
    const unitPrice = price === '' ? app.repo.get('parts', partId).unitCost : Number(price);
    app.run('po.update', { poId: po.id, changes: { lines: [...linesOf(po), { partId, qty: Number(fd.get('qty')), unitPrice }] } });
  },
};
```

- [ ] Create the files. In the browser, check inventory → part → receive/adjust, suppliers, and purchase orders (create → lines → order → receive), as admin and as an employee.
- [ ] Commit: `feat(views): inventory, part ledger, suppliers, purchase orders with receiving`.
