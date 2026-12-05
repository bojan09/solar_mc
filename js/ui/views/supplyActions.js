import { html } from '../html.js';
import { addDays, isoDate } from '../../core/dates.js';
import { partQty, activeWarehouses, centralWarehouse } from '../../domain/inventory.js';

export const CATEGORIES = ['fans', 'filters', 'protection', 'connectors', 'tools', 'cables', 'communication', 'switchgear', 'power', 'modules', 'inverters', 'consumables', 'other'];

export async function partDialog(app, part = null) {
  const { t, repo } = app;
  let v = await app.form({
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
      { name: 'specsText', label: t('compat.specs'), type: 'textarea', value: (part?.specs || []).map((x) => `${x.k}: ${x.v}`).join('\n'), help: t('compat.specsHelp') },
      { name: 'replText', label: t('compat.replacements'), value: (part?.replacementPartIds || []).map((id) => repo.get('parts', id)?.partNumber).filter(Boolean).join(', '), help: t('compat.replHelp') },
    ],
  });
  if (!v) return;
  const { specsText, replText, ...rest } = v;
  v = undefined;
  const specs = String(specsText || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf(':'); return i > 0 ? { k: l.slice(0, i).trim(), v: l.slice(i + 1).trim() } : { k: l, v: '' }; }).filter((x) => x.v);
  const wanted = String(replText || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const replacementPartIds = wanted.map((n) => repo.all('parts').find((x) => x.partNumber.toLowerCase() === n && x.id !== part?.id)?.id).filter(Boolean);
  const extra = { specs, replacementPartIds };
  if (part) {
    if (app.run('part.update', { partId: part.id, changes: { ...rest, ...extra } }).ok) app.toast(t('wo.saved'));
    return;
  }
  const r = app.run('part.create', { ...rest, ...extra });
  if (r.ok) { app.toast(t('inv.created')); app.navigate(`#/parts/${r.result.id}`); }
}

export async function receiveDialog(app, partId) {
  const { t, repo } = app;
  const part = repo.get('parts', partId);
  const v = await app.form({
    title: `${t('inv.receive')} · ${part.partNumber}`,
    fields: [
      warehouseField(app),
      { name: 'qty', label: t('common.quantity'), type: 'number', required: true, value: '1' },
      { name: 'unitCost', label: t('inv.unitCost'), type: 'number', value: part.unitCost },
      { name: 'reason', label: t('inv.reason'), required: true },
    ],
  });
  if (v && app.run('stock.receive', { partId, warehouseId: v.warehouseId, qty: Number(v.qty), unitCost: v.unitCost, reason: v.reason }).ok) app.toast(t('inv.received'));
}

// Warehouse picker (central first). `value` defaults to the central warehouse.
export const warehouseField = (app, { name = 'warehouseId', label, value, stockOf } = {}) => ({
  name, label: label || app.t('wh.warehouse'), type: 'select', required: true, value: value || centralWarehouse(app.repo)?.id,
  options: activeWarehouses(app.repo).map((w) => ({ value: w.id, label: `${w.code} · ${w.name}${stockOf ? ` (${app.t('wh.inStock', { n: partQty(app.repo, stockOf, w.id) })})` : ''}` })),
});

export async function transferDialog(app, partId) {
  const { t, repo } = app;
  const part = repo.get('parts', partId);
  const from = activeWarehouses(repo).find((w) => partQty(repo, partId, w.id) > 0);
  const v = await app.form({ title: `${t('wh.transfer')} · ${part.partNumber}`, fields: [
    warehouseField(app, { name: 'fromId', label: t('wh.from'), value: from?.id, stockOf: partId }),
    warehouseField(app, { name: 'toId', label: t('wh.to'), value: activeWarehouses(repo).find((w) => w.id !== from?.id)?.id, stockOf: partId }),
    { name: 'qty', label: t('common.quantity'), type: 'number', required: true, value: '1' },
    { name: 'reason', label: t('common.reason'), required: true },
  ] });
  if (v && app.run('stock.transfer', { partId, fromId: v.fromId, toId: v.toId, qty: Number(v.qty), reason: v.reason }).ok) app.toast(t('wh.transferred'));
}

export async function compatDialog(app, partId) {
  const { t, repo } = app;
  const part = repo.get('parts', partId);
  const cur = new Set(part.compatibleModelIds || []);
  const models = repo.all('models').sort((a, b) => `${a.manufacturer} ${a.model}`.localeCompare(`${b.manufacturer} ${b.model}`));
  const body = html`<p class="muted small">${t('wh.compatHelp')}</p><fieldset class="check-list">${models.map((m) => html`<label class="check"><input type="checkbox" name="cm" value="${m.id}" ${cur.has(m.id) ? 'checked' : ''}><span>${m.manufacturer} ${m.model}</span></label>`)}</fieldset>`;
  const dlg = document.getElementById('dialog');
  const p = app.form({ title: `${t('wh.compatible')} · ${part.partNumber}`, body, fields: [] });
  let ids = null;
  dlg.querySelector('form').addEventListener('submit', () => { ids = [...dlg.querySelectorAll('input[name="cm"]:checked')].map((x) => x.value); }, { capture: true });
  const v = await p;
  if (v && ids && app.run('part.update', { partId, changes: { compatibleModelIds: ids } }).ok) app.toast(t('wo.saved'));
}

export async function adjustDialog(app, partId) {
  const { t, repo } = app;
  const part = repo.get('parts', partId);
  const v = await app.form({
    title: `${t('inv.adjust')} · ${part.partNumber}`,
    body: html`<p class="muted">${t('inv.qty')}: <b class="mono">${partQty(repo, partId)}</b> · ${activeWarehouses(repo).map((w) => `${w.code}: ${partQty(repo, partId, w.id)}`).join(' · ')}</p>`,
    fields: [
      warehouseField(app),
      { name: 'delta', label: t('inv.delta'), type: 'number', required: true, help: t('inv.deltaHelp') },
      { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
    ],
  });
  if (!v) return;
  const r = app.run('stock.adjust', { partId, warehouseId: v.warehouseId, delta: Number(v.delta), reason: v.reason });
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
