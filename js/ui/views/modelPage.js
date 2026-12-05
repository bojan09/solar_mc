import { html } from '../html.js';
import { icon } from '../icons.js';
import { pill } from '../components/badge.js';
import { notFound } from './common.js';
import { typeName } from '../../domain/catalog.js';
import { specsCard, typeOfModel } from './catalogCommon.js';
import { documentsPanel } from './documents.js';
import { modelDialog } from './catalog.js';
import * as H from '../../domain/hierarchy.js';
import { partQty } from '../../domain/inventory.js';
import { partsForModel } from '../../domain/compat.js';

export const title = (app, { id }) => { const m = app.repo.get('models', id); return m ? `${m.manufacturer} ${m.model}` : app.t('notfound.title'); };

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const m = repo.get('models', id);
  if (!m) return notFound(app);
  const type = typeOfModel(app, m);
  const units = repo.where('equipment', (e) => e.modelId === m.id);
  const installed = units.filter((e) => e.lifecycle === 'installed').length;
  const list = units.slice(0, 30).map((e) => { const pos = H.currentPosition(repo, e.id); return html`<li><a class="mono" href="#/units/${e.id}">${e.assetCode}</a> · <span class="mono">${e.serial}</span> <span class="muted small">${pos?.code || t(`lifecycle.${e.lifecycle}`)}</span></li>`; });
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/catalog">${t('nav.catalog')}</a>${icon('chevron-right', 12)}<span aria-current="page">${m.model}</span></nav>
  <div class="page-head"><div><h1>${m.manufacturer} ${m.model}</h1><div class="sub">${pill(typeName(type, i18n.lang), 'info')}<span>${t('catalog.unitsInstalled', { n: i18n.num(installed), total: i18n.num(units.length) })}</span></div></div>
    <div class="page-actions">${app.can('manageCatalog') ? html`<button class="btn" type="button" data-action="editModel" data-id="${m.id}">${icon('pencil', 16)}${t('common.edit')}</button>` : ''}</div></div>
  <div class="grid-2">${specsCard(app, m)}<section class="card"><div class="card-head"><h2>${icon('cpu', 18)}${t('catalog.units')}</h2>${pill(i18n.num(units.length), 'neutral')}</div>
    ${units.length ? html`<ul class="plain-list">${list}</ul>${units.length > 30 ? html`<p class="muted small"><a href="#/equipment?tab=register">${t('catalog.seeRegister')}</a></p>` : ''}` : html`<p class="muted">${t('catalog.noUnits')}</p>`}</section></div>
  ${compatCard(app, m)}
  ${documentsPanel(app, 'model', m.id)}`;
}

// Spare parts listed as compatible with this model (universal parts are not repeated here).
function compatCard(app, m) {
  const { repo, t, i18n } = app;
  const parts = partsForModel(repo, m.id, (id) => partQty(repo, id));
  return html`<section class="card"><div class="card-head"><h2>${icon('package', 18)}${t('wh.compatibleParts')}</h2>${pill(i18n.num(parts.length), 'neutral')}</div>
    ${parts.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('inv.partNumber')}</th><th>${t('common.name')}</th><th>${t('common.status')}</th><th class="num">${t('inv.qty')}</th></tr></thead><tbody>${parts.map((x) =>
      html`<tr data-part="${x.part.id}"><td><a class="mono" href="#/parts/${x.part.id}">${x.part.partNumber}</a></td><td>${x.part.name}</td><td>${pill(t(`compat.status.${x.status}`), x.status === 'confirmed' ? 'ok' : 'warn')}</td><td class="num mono">${i18n.num(x.qty)}</td></tr>`)}</tbody></table></div>` : html`<p class="muted">${t('wh.noCompatible')}</p>`}<p class="muted small" style="padding:0 16px 12px">${t('compat.forModelHelp')}</p></section>`;
}

export const actions = { editModel: (app, el) => modelDialog(app, el.dataset.id) };
