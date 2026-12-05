import { html } from '../html.js';
import { icon } from '../icons.js';
import { dataTable } from '../components/table.js';
import { tabsNav } from '../components/tabs.js';
import { pill } from '../components/badge.js';
import { CATEGORIES, typeName, specOf, fieldLabel } from '../../domain/catalog.js';
import { specFields, collectSpecs } from './catalogCommon.js';
import { rules } from '../../core/validate.js';

export const title = (app) => app.t('nav.catalog');

const unitsByModel = (repo) => { const m = new Map(); for (const e of repo.all('equipment')) m.set(e.modelId, (m.get(e.modelId) || 0) + 1); return m; };

export function render(app, _, query) {
  const { t } = app;
  const tabs = [['models', t('catalog.models')], ['types', t('catalog.types')]];
  const tab = query.tab === 'types' ? 'types' : 'models';
  const can = app.can('manageCatalog');
  const btn = can ? html`<button class="btn btn-primary" type="button" data-action="${tab === 'types' ? 'newType' : 'newModel'}">${icon('plus', 16)}${t(tab === 'types' ? 'catalog.newType' : 'catalog.newModel')}</button>` : '';
  const head = html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/equipment">${t('nav.equipment')}</a>${icon('chevron-right', 12)}<span aria-current="page">${t('nav.catalog')}</span></nav>
  <div class="page-head"><div><h1>${t('nav.catalog')}</h1><div class="sub">${t('catalog.sub')}</div></div><div class="page-actions">${btn}</div></div>${tabsNav(tabs, tab, '#/catalog')}`;
  return html`${head}${tab === 'types' ? types(app) : models(app)}`;
}

function types(app) {
  const { repo, t, i18n } = app;
  const used = unitsByModel(repo);
  const rows = repo.all('equipmentTypes').map((x) => {
    const ms = repo.where('models', (m) => m.typeId === x.id);
    return { ...x, label: typeName(x, i18n.lang), cat: t(`catalog.categories.${x.category}`), slot: t(`kind.${x.positionKind}`), fieldCount: x.fields.length, modelCount: ms.length, unitCount: ms.reduce((s, m) => s + (used.get(m.id) || 0), 0) };
  });
  const cols = [
    { key: 'label', label: t('common.name'), render: (r) => html`<a href="#/catalog/types/${r.id}">${r.label}</a>` },
    { key: 'prefix', label: t('catalog.prefix'), render: (r) => html`<span class="mono">${r.prefix}</span>` },
    { key: 'cat', label: t('catalog.category') },
    { key: 'slot', label: t('catalog.slot') },
    { key: 'fieldCount', label: t('catalog.fields'), num: true },
    { key: 'modelCount', label: t('catalog.models'), num: true },
    { key: 'unitCount', label: t('catalog.units'), num: true },
  ];
  return html`<section class="card flush">${dataTable(app, { id: 'types', columns: cols, rows, state: app.tableState('types', { sort: 'label' }) })}</section>`;
}

function models(app) {
  const { repo, t, i18n } = app;
  const used = unitsByModel(repo);
  const types = new Map(repo.all('equipmentTypes').map((x) => [x.id, x]));
  const rows = repo.all('models').map((m) => {
    const type = types.get(m.typeId);
    const key = type?.fields.find((fd) => fd.scope === 'model' && fd.required && fd.key !== 'warrantyYears');
    const v = key ? specOf(m, key) : null;
    return { ...m, type: typeName(type, i18n.lang), keySpec: key && v != null ? `${fieldLabel(key, i18n.lang)}: ${typeof v === 'number' ? i18n.num(v) : v}${key.unit ? ` ${key.unit}` : ''}` : '', units: used.get(m.id) || 0 };
  });
  const cols = [
    { key: 'manufacturer', label: t('common.manufacturer') },
    { key: 'model', label: t('common.model'), render: (r) => html`<a href="#/models/${r.id}">${r.model}</a>` },
    { key: 'type', label: t('common.type') },
    { key: 'keySpec', label: t('catalog.keySpec') },
    { key: 'warrantyYears', label: t('catalog.warrantyYears'), num: true },
    { key: 'units', label: t('catalog.units'), num: true },
  ];
  return html`<section class="card flush">${dataTable(app, { id: 'models', columns: cols, rows, state: app.tableState('models', { sort: 'manufacturer' }) })}</section>`;
}

export async function modelDialog(app, id = null, typeId = null) {
  const { t, repo, i18n } = app;
  const m = id ? repo.get('models', id) : null;
  let type = repo.get('equipmentTypes', m?.typeId || typeId);
  if (!type) {
    const v0 = await app.form({ title: t('catalog.newModel'), submitLabel: t('ins.continue'), fields: [{ name: 'typeId', label: t('common.type'), type: 'select', required: true, placeholder: t('common.choose'),
      options: repo.all('equipmentTypes').map((x) => ({ value: x.id, label: typeName(x, i18n.lang) })) }] });
    if (!v0) return;
    type = repo.get('equipmentTypes', v0.typeId);
  }
  const v = await app.form({ title: m ? `${t('common.edit')} · ${m.manufacturer} ${m.model}` : `${t('catalog.newModel')} · ${typeName(type, i18n.lang)}`, fields: [
    { name: 'manufacturer', label: t('common.manufacturer'), required: true, value: m?.manufacturer || '' },
    { name: 'model', label: t('common.model'), required: true, value: m?.model || '' },
    ...specFields(app, type, 'model', m),
  ] });
  if (!v) return;
  const values = collectSpecs(v);
  const r = m ? app.run('model.update', { modelId: m.id, changes: { manufacturer: v.manufacturer, model: v.model, values } }) : app.run('model.create', { typeId: type.id, manufacturer: v.manufacturer, model: v.model, values });
  if (!r.ok) return;
  app.toast(t('catalog.saved'));
  if (!m) app.navigate(`#/models/${r.result.id}`);
}

export const actions = {
  newModel: (app) => modelDialog(app),
  async newType(app) {
    const { t } = app;
    const v = await app.form({ title: t('catalog.newType'), body: html`<p class="muted small">${t('catalog.newTypeHelp')}</p>`, fields: [
      { name: 'name', label: t('common.name'), required: true },
      { name: 'nameEn', label: t('catalog.nameEn') },
      { name: 'category', label: t('catalog.category'), type: 'select', required: true, value: 'other', options: CATEGORIES.map((c) => ({ value: c, label: t(`catalog.categories.${c}`) })) },
      { name: 'prefix', label: t('catalog.prefix'), required: true, help: t('catalog.prefixHelp'), rules: [rules.pattern(/^[A-Za-z]{2,4}$/, 'invalid_prefix')] },
    ] });
    if (!v) return;
    const r = app.run('type.create', v);
    if (r.ok) app.navigate(`#/catalog/types/${r.result.id}`);
  },
};
