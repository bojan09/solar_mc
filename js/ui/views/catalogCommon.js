import { html } from '../html.js';
import { card } from '../components/cards.js';
import { typeName, fieldLabel, specOf } from '../../domain/catalog.js';

export const typeOfModel = (app, m) => app.repo.get('equipmentTypes', m?.typeId);

function fmt(app, fd, v) {
  if (v === undefined || v === null || v === '') return '—';
  if (fd.type === 'number') return `${app.i18n.num(v, { maximumFractionDigits: 2 })}${fd.unit ? ` ${fd.unit}` : ''}`;
  if (fd.type === 'date') return app.i18n.date(v);
  return `${v}${fd.unit ? ` ${fd.unit}` : ''}`;
}

// Technical specifications from the type schema: model fields, then unit fields.
export function specsCard(app, model, unit = null) {
  const { t, i18n } = app;
  const type = typeOfModel(app, model);
  if (!type) return '';
  const rows = (scope, rec) => type.fields.filter((fd) => fd.scope === scope && fd.key !== 'price').map((fd) => html`<dt>${fieldLabel(fd, i18n.lang)}</dt><dd class="${fd.type === 'number' ? 'mono' : ''}">${fmt(app, fd, specOf(rec, fd))}</dd>`);
  return card({ title: t('catalog.specs'), icon: 'sliders', actions: html`<span class="muted small">${typeName(type, i18n.lang)} · ${t(`catalog.categories.${type.category}`)}</span>`, body: html`<dl class="dl">
    ${rows('model', model)}${unit && type.fields.some((fd) => fd.scope === 'unit') ? html`<dt class="dl-sep">${t('catalog.unitFields')}</dt><dd class="dl-sep"></dd>${rows('unit', unit)}` : ''}</dl>` });
}

// Edit form fields for one scope of a type schema (dynamic per type).
export function specFields(app, type, scope, rec, prefix = 'sp_') {
  const { i18n } = app;
  return type.fields.filter((fd) => fd.scope === scope).map((fd) => {
    const v = specOf(rec, fd);
    const base = { name: `${prefix}${fd.key}`, label: `${fieldLabel(fd, i18n.lang)}${fd.unit ? ` (${fd.unit})` : ''}`, required: fd.required, value: v ?? '' };
    if (fd.type === 'select') return { ...base, type: 'select', options: [{ value: '', label: '—' }, ...fd.options.map((o) => ({ value: o, label: o }))] };
    return { ...base, type: fd.type === 'number' ? 'number' : fd.type === 'date' ? 'date' : 'text' };
  });
}
export const collectSpecs = (values, prefix = 'sp_') => Object.fromEntries(Object.entries(values).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]));

export async function unitEditDialog(app, equipmentId) {
  const { t, repo } = app;
  const eq = repo.get('equipment', equipmentId);
  const type = typeOfModel(app, repo.get('models', eq.modelId));
  const v = await app.form({ title: `${t('common.edit')} · ${eq.assetCode || eq.serial}`, body: html`<p class="muted small">${t('catalog.unitEditHelp')}</p>`, fields: [
    { name: 'serial', label: t('common.serial'), required: true, value: eq.serial },
    { name: 'commissionedAt', label: t('catalog.commissioned'), type: 'date', value: eq.commissionedAt || '' },
    { name: 'warrantyStart', label: t('warr.start'), type: 'date', value: eq.warrantyStart || '', advanced: true },
    { name: 'warrantyEnd', label: t('common.warrantyUntil'), type: 'date', value: eq.warrantyEnd || '' },
    { name: 'warrantyProvider', label: t('warr.provider'), value: eq.warrantyProvider || '', advanced: true },
    { name: 'purchaseCost', label: t('common.purchaseCost'), type: 'number', value: eq.purchaseCost ?? '', advanced: true },
    ...(type ? specFields(app, type, 'unit', eq) : []),
  ] });
  if (!v) return;
  const { serial, commissionedAt, warrantyStart, warrantyEnd, warrantyProvider, purchaseCost } = v;
  if (app.run('equipment.update', { equipmentId: eq.id, changes: { serial, commissionedAt, warrantyStart, warrantyEnd, warrantyProvider, purchaseCost, specs: collectSpecs(v) } }).ok) app.toast(t('profile.saved'));
}
