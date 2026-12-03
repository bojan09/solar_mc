import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { notFound } from './common.js';
import { CATEGORIES, FIELD_TYPES, typeName, fieldLabel } from '../../domain/catalog.js';
import { modelDialog } from './catalog.js';

export const title = (app, { id }) => typeName(app.repo.get('equipmentTypes', id), app.i18n.lang) || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const type = repo.get('equipmentTypes', id);
  if (!type) return notFound(app);
  const can = app.can('manageCatalog');
  const rows = type.fields.map((fd) => html`<tr><td>${fieldLabel(fd, i18n.lang)}<br><span class="muted small mono">${fd.key}</span></td><td>${t(`catalog.fieldTypes.${fd.type}`)}${fd.options.length ? html`<br><span class="muted small">${fd.options.join(' / ')}</span>` : ''}</td>
    <td>${fd.unit || '—'}</td><td>${t(`catalog.scopes.${fd.scope}`)}</td><td>${fd.required ? pill(t('common.yes'), 'info') : '—'}</td>
    <td>${can && !fd.core ? html`<button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="removeField" data-id="${type.id}" data-key="${fd.key}" aria-label="${t('catalog.removeField')}: ${fieldLabel(fd, i18n.lang)}" title="${t('catalog.removeField')}">${icon('trash', 14)}</button>` : fd.core ? html`<span class="muted small">${t('catalog.core')}</span>` : ''}</td></tr>`);
  const models = repo.where('models', (m) => m.typeId === type.id);
  const add = can ? html`<form class="form-grid" data-submit="addField" data-id="${type.id}" style="margin-top:var(--sp-4)">
    <div class="field"><label for="fd-label">${t('catalog.fieldLabel')}<span class="req" aria-hidden="true">*</span></label><input class="input" id="fd-label" name="label" required></div>
    <div class="field"><label for="fd-key">${t('catalog.fieldKey')}<span class="req" aria-hidden="true">*</span></label><input class="input mono" id="fd-key" name="key" required placeholder="ratedKva"></div>
    <div class="field"><label for="fd-type">${t('catalog.fieldType')}</label><select class="select" id="fd-type" name="type">${FIELD_TYPES.map((x) => html`<option value="${x}">${t(`catalog.fieldTypes.${x}`)}</option>`)}</select></div>
    <div class="field"><label for="fd-unit">${t('catalog.unit')}</label><input class="input" id="fd-unit" name="unit" placeholder="kVA"></div>
    <div class="field"><label for="fd-options">${t('catalog.options')}</label><input class="input" id="fd-options" name="options" placeholder="ONAN, ONAF"></div>
    <div class="field"><label for="fd-scope">${t('catalog.scope')}</label><select class="select" id="fd-scope" name="scope"><option value="model">${t('catalog.scopes.model')}</option><option value="unit">${t('catalog.scopes.unit')}</option></select></div>
    <label class="check" style="align-self:end"><input type="checkbox" name="required">${t('catalog.required')}</label>
    <div class="field" style="align-self:end"><button class="btn btn-primary" type="submit">${icon('plus', 16)}${t('catalog.addField')}</button></div></form>` : '';
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/catalog?tab=types">${t('catalog.types')}</a>${icon('chevron-right', 12)}<span aria-current="page">${typeName(type, i18n.lang)}</span></nav>
  <div class="page-head"><div><h1>${typeName(type, i18n.lang)}</h1><div class="sub"><span class="mono">${type.prefix}</span>${pill(t(`catalog.categories.${type.category}`), 'info')}<span>${t('catalog.slot')}: ${t(`kind.${type.positionKind}`)}</span></div></div>
    <div class="page-actions">${can ? html`<button class="btn" type="button" data-action="editType" data-id="${type.id}">${icon('pencil', 16)}${t('common.edit')}</button><button class="btn btn-primary" type="button" data-action="addModel" data-id="${type.id}">${icon('plus', 16)}${t('catalog.newModel')}</button>` : ''}</div></div>
  ${card({ title: t('catalog.fields'), icon: 'sliders', body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('catalog.fieldLabel')}</th><th>${t('catalog.fieldType')}</th><th>${t('catalog.unit')}</th><th>${t('catalog.scope')}</th><th>${t('catalog.required')}</th><th><span class="sr-only">${t('common.actions')}</span></th></tr></thead><tbody>${rows}</tbody></table></div>${add}<p class="muted small" style="margin-top:var(--sp-3)">${t('catalog.fieldsHelp')}</p>` })}
  ${card({ title: t('catalog.models'), icon: 'cpu', body: models.length ? html`<ul class="plain-list">${models.map((m) => html`<li><a href="#/models/${m.id}">${m.manufacturer} ${m.model}</a></li>`)}</ul>` : html`<p class="muted">${t('catalog.noModels')}</p>` })}`;
}

export const actions = {
  addModel: (app, el) => modelDialog(app, null, el.dataset.id),
  async editType(app, el) {
    const { t, repo } = app;
    const type = repo.get('equipmentTypes', el.dataset.id);
    const v = await app.form({ title: t('common.edit'), fields: [
      { name: 'name', label: t('common.name'), required: true, value: type.name },
      { name: 'nameEn', label: t('catalog.nameEn'), value: type.nameEn || '' },
      { name: 'category', label: t('catalog.category'), type: 'select', value: type.category, options: CATEGORIES.map((c) => ({ value: c, label: t(`catalog.categories.${c}`) })) },
    ] });
    if (v && app.run('type.update', { typeId: type.id, changes: v }).ok) app.toast(t('catalog.saved'));
  },
  addField(app, form) {
    const fd = new FormData(form);
    const field = { key: String(fd.get('key')).trim(), label: fd.get('label'), type: fd.get('type'), unit: fd.get('unit'), options: String(fd.get('options') || '').split(','), scope: fd.get('scope'), required: fd.get('required') === 'on' };
    if (app.run('type.addField', { typeId: form.dataset.id, field }).ok) app.toast(app.t('catalog.saved'));
  },
  removeField(app, el) { if (app.run('type.removeField', { typeId: el.dataset.id, key: el.dataset.key }).ok) app.toast(app.t('catalog.saved')); },
};
