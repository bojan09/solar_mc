import { relationsCard } from '../components/relations.js';
import { costCard } from './costs.js';
import { conditionPanel, latestRatingBadge } from './faultCommon.js';
import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { statusBadge, pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { lifecycleEvents } from '../../domain/lifecycle.js';
import { auditTimeline, hrefFor, notFound, installationTable, byAtDesc, woTable, qrPanel, lifecycleList, qrButton } from './common.js';
import { documentsPanel } from './documents.js';
import { diagramsOf } from './diagramPanel.js';
import { pdfButton } from '../reportPdf.js';
import { specsCard, unitEditDialog, typeOfModel } from './catalogCommon.js';
import { typeName } from '../../domain/catalog.js';
import { INSTALLABLE_FROM, warrantyState } from '../../domain/lifecycle.js';
import { installDialog, removeDialog, commissionDialog, retireDialog } from './lifecycleActions.js';
import { warrantyBadge } from './lifecycleBadges.js';
import { transferDialog } from './equipmentActions.js';

export const title = (app, { id }) => app.repo.get('equipment', id)?.serial || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t, i18n } = app;
  const e = repo.get('equipment', id);
  if (!e) return notFound(app);
  const m = repo.get('models', e.modelId);
  const pos = H.currentPosition(repo, e.id);
  const tabs = [['overview', t('common.overview')], ['lifecycle', t('lifecycle.title')], ['workorders', t('wo.workOrders')], ['parts', t('wh.partsUsed')], ['condition', t('flt.historyTab')], ['documents', t('docs.title')], ['qr', t('qr.title')], ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const btns = [];
  if (pos) btns.push(html`<a class="btn" href="${hrefFor(pos)}">${t('profile.openPosition')}</a>`);
  if (pos && app.can('reportFault')) btns.push(html`<a class="btn btn-primary" href="#/faults/new?position=${pos.id}">${icon('alert-triangle', 16)}${t('profile.reportFault')}</a>`);
  if (pos && app.can('createWO')) btns.push(html`<a class="btn" href="#/work-orders/new?position=${pos.id}">${icon('wrench', 16)}${t('wo.createFromUnit')}</a>`);
  btns.push(qrButton(app, `#/units/${e.id}`, 'equipment', e));
  if (app.can('editRecords')) btns.push(html`<button class="btn" type="button" data-action="editUnit" data-id="${e.id}">${icon('pencil', 16)}${t('common.edit')}</button>`);
  const direct = app.can('directEquipment');
  const lb = (action, ic, label, cls = '') => html`<button class="btn ${cls}" type="button" data-action="${action}" data-id="${e.id}">${icon(ic, 16)}${label}</button>`;
  if (pos && !['scrapped', 'retired'].includes(e.lifecycle) && app.can('editRecords')) btns.push(lb('transfer', 'arrow-right-left', t('life.relocate')));
  if (direct && pos) btns.push(lb('commission', 'circle-check', t('life.commission')), lb('removeUnit', 'arrow-down-to-line', t('life.remove')));
  if (direct && !pos && INSTALLABLE_FROM.includes(e.lifecycle)) btns.push(lb('installUnit', 'plus', t('life.install'), 'btn-primary'));
  if (direct && !pos && e.lifecycle !== 'retired') btns.push(lb('retire', 'ban', t('life.retire'), 'btn-danger'));
  const head = html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/equipment">${t('nav.equipment')}</a>${icon('chevron-right', 12)}<span aria-current="page">${e.serial}</span></nav>
  <div class="page-head"><div><h1 class="mono">${e.assetCode || e.serial}</h1><div class="sub">${pill(typeName(typeOfModel(app, m), app.i18n.lang) || t('profile.unit'), 'info')}<span class="mono">${e.serial}</span><span>${m.manufacturer} ${m.model}</span>${statusBadge(app, e.status)}${pill(t(`lifecycle.${e.lifecycle}`), e.lifecycle === 'installed' ? 'ok' : 'neutral')}${warrantyBadge(app, warrantyState(e, app.clock.todayIso()))}${latestRatingBadge(app, e.id)}</div></div>
    <div class="page-actions">${btns}${pdfButton(app, 'unit', e.id, icon)}</div></div>${tabsNav(tabs, tab, `#/units/${e.id}`)}`;
  if (tab === 'lifecycle') return html`${head}${card({ title: t('lifecycle.title'), icon: 'history', body: lifecycleList(app, lifecycleEvents(repo, e.id)) })}`;
  if (tab === 'workorders') return html`${head}${woTable(app, repo.where('workOrders', (w) => w.equipmentId === e.id), `unit-wo-${e.id}`)}`;
  if (tab === 'condition') return html`${head}${pos ? conditionPanel(app, pos.id, e.id) : conditionPanel(app, null, e.id)}`;
  if (tab === 'parts') {
    const mv = repo.where('stockMovements', (m) => m.equipmentId === e.id && (m.kind === 'issue' || m.kind === 'return')).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const total = mv.reduce((s, m) => s - m.qty * (m.unitCost || 0), 0);
    return html`${head}${card({ title: t('wh.partsUsed'), icon: 'package', actions: html`<span class="muted small">${t('common.total')}: <b>${app.i18n.money(total)}</b></span>`, body: mv.length
      ? html`<div class="table-wrap"><table class="dt" id="unit-parts"><thead><tr><th>${t('common.date')}</th><th>${t('inv.partNumber')}</th><th>${t('common.name')}</th><th class="num">${t('common.quantity')}</th><th>${t('wo.number')}</th><th>${t('common.position')}</th><th class="num">${t('common.amount')}</th></tr></thead><tbody>
        ${mv.map((m) => { const p = repo.get('parts', m.partId); return html`<tr><td class="nowrap">${app.i18n.date(m.at)}</td><td><a class="mono" href="#/parts/${p?.id}">${p?.partNumber}</a></td><td>${p?.name}${m.kind === 'return' ? html` <span class="muted small">(${t('inv.kinds.return')})</span>` : ''}</td>
          <td class="num mono">${-m.qty}</td><td><a class="mono" href="#/work-orders/${m.workOrderId}">${repo.get('workOrders', m.workOrderId)?.number || ''}</a></td><td class="mono small">${repo.get('positions', m.positionId)?.code || ''}</td><td class="num">${app.i18n.money(-m.qty * (m.unitCost || 0))}</td></tr>`; })}</tbody></table></div>`
      : html`<div class="empty-state">${t('wh.noPartsUsed')}</div>` })}`;
  }
  if (tab === 'documents') return html`${head}${documentsPanel(app, 'equipment', e.id)}${diagramsOf(app, 'equipment', e.id)}`;
  if (tab === 'qr') return html`${head}${qrPanel(app, 'equipment', e, t('qr.unitHelp'))}`;
  if (tab === 'history') return html`${head}${card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, repo.all('audit').filter((a) => a.entityId === e.id).sort(byAtDesc)) })}`;
  const ins = repo.all('installations').filter((i) => i.equipmentId === e.id);
  const link = (uid) => { const u = uid && repo.get('equipment', uid); return u ? html`<a class="mono" href="#/units/${u.id}">${u.serial}</a>` : '—'; };
  return html`${head}${pos ? relationsCard(app, pos.id) : ''}<div class="grid-2">
    ${card({ title: t('common.details'), icon: 'cpu', body: html`<dl class="dl">
      <dt>${t('common.manufacturer')}</dt><dd>${m.manufacturer}</dd>
      <dt>${t('common.model')}</dt><dd>${m.model}</dd>
      <dt>${t('catalog.assetId')}</dt><dd class="mono">${e.assetCode || '—'}</dd>
      <dt>${t('common.serial')}</dt><dd class="mono">${e.serial}</dd>
      <dt>${t('catalog.commissioned')}</dt><dd>${i18n.date(e.commissionedAt)}</dd>
      <dt>${t('common.lifecycle')}</dt><dd>${t(`lifecycle.${e.lifecycle}`)}</dd>
      <dt>${t('common.status')}</dt><dd>${statusBadge(app, e.status)}</dd>
      <dt>${t('profile.currentPosition')}</dt><dd>${pos ? html`<a class="mono" href="${hrefFor(pos)}">${pos.code}</a>` : t('profile.notInstalled')}</dd>
      <dt>${t('common.warrantyUntil')}</dt><dd>${i18n.date(e.warrantyEnd)}</dd>
      <dt>${t('common.purchaseCost')}</dt><dd class="mono">${i18n.money(e.purchaseCost)}</dd>
      ${e.replacesId ? html`<dt>${t('profile.replaces')}</dt><dd>${link(e.replacesId)}</dd>` : ''}
      ${e.replacedById ? html`<dt>${t('profile.replacedBy')}</dt><dd>${link(e.replacedById)}</dd>` : ''}</dl>` })}
    ${specsCard(app, m, e)}
  </div>
  ${costCard(app, { eq: e.assetCode })}
  ${card({ title: t('profile.installHistory'), icon: 'layers', body: installationTable(app, ins, 'position') })}
  ${serialHistory(app, e)}`;
}

export const actions = {
  transfer: (app, el) => transferDialog(app, el.dataset.id), editUnit: (app, el) => unitEditDialog(app, el.dataset.id),
  installUnit: (app, el) => installDialog(app, el.dataset.id), removeUnit: (app, el) => removeDialog(app, el.dataset.id),
  commission: (app, el) => commissionDialog(app, el.dataset.id), retire: (app, el) => retireDialog(app, el.dataset.id),
};

// Historical serial numbers: every correction keeps the previous value in the audit log.
function serialHistory(app, e) {
  const { repo, t, i18n } = app;
  const rows = repo.where('audit', (a) => a.entityId === e.id && a.action === 'equipment.update' && a.after && 'serial' in a.after).sort((a, b) => b.at.localeCompare(a.at));
  if (!rows.length) return '';
  return card({ title: t('life.serialHistory'), icon: 'history', body: html`<ul class="plain-list">${rows.map((a) => html`<li><span class="mono">${a.before?.serial}</span> → <span class="mono">${a.after.serial}</span> <span class="muted small">· ${i18n.dateTime(a.at)}</span></li>`)}</ul>` });
}
