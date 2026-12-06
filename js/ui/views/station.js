import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { statusBadge, pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { lifecycleEvents } from '../../domain/lifecycle.js';
import { locationLink, locationPath } from '../../domain/topology.js';
import { isStation, associated, maintenance, blockOf, unassignedInverters } from '../../domain/stations.js';
import { auditTimeline, hrefFor, notFound, installationTable, byAtDesc, woTable, qrPanel, lifecycleList, qrButton, editButton, editPosition } from './common.js';
import { documentsPanel } from './documents.js';
import { specsCard } from './catalogCommon.js';
import { conditionPanel } from './faultCommon.js';
import { inspectionTable } from './inspections.js';
import { pmPanel } from './common.js';
import { replaceDialog } from './equipmentActions.js';
import { associateDialog, dissociate } from './stationActions.js';
import { diagramsOf } from './diagramPanel.js';
import { pdfButton } from '../reportPdf.js';

export const title = (app, { id }) => app.repo.get('positions', id)?.code || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t } = app;
  const p = repo.get('positions', id);
  if (!p || !isStation(repo, p)) return notFound(app);
  const eq = H.currentEquipment(repo, p.id);
  const tabs = [['overview', t('common.overview')], ['equipment', t('stn.associatedEquipment')], ['maintenance', t('stn.maintenance')], ['documents', t('stn.documentation')], ['history', t('common.history')], ['qr', t('qr.title')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const btns = [];
  if (app.can('reportFault')) btns.push(html`<a class="btn btn-primary" href="#/faults/new?position=${p.id}">${icon('alert-triangle', 16)}${t('profile.reportFault')}</a>`);
  if (eq && app.can('editRecords')) btns.push(html`<button class="btn" type="button" data-action="changeStatus" data-id="${eq.id}">${icon('wrench', 16)}${t('profile.changeStatus')}</button>`);
  if (eq && app.can('directEquipment')) btns.push(html`<button class="btn" type="button" data-action="replace" data-id="${p.id}">${icon('repeat', 16)}${t('profile.replace')}</button>`);
  btns.push(qrButton(app, `#/stations/${p.id}`, 'position', p));
  btns.push(pdfButton(app, 'station', p.id, icon));
  if (app.can('editRecords')) btns.push(editButton(app, p.id));
  const site = H.siteOf(repo, p.id);
  const head = html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/stations">${t('stn.title')}</a>${icon('chevron-right', 12)}<a href="${hrefFor(site)}">${site?.code}</a>${icon('chevron-right', 12)}<span aria-current="page">${p.code}</span></nav>
    <div class="page-head"><div><h1 class="mono">${p.code}</h1><div class="sub">${pill(t('stn.station'), 'info')}<span>${p.name}</span>${eq ? statusBadge(app, eq.status) : statusBadge(app, 'empty')}</div></div><div class="page-actions">${btns}</div></div>${tabsNav(tabs, tab, `#/stations/${p.id}`)}`;
  let body;
  if (tab === 'equipment') body = equipmentTab(app, p);
  else if (tab === 'maintenance') body = maintenanceTab(app, p);
  else if (tab === 'documents') body = html`${documentsPanel(app, 'position', p.id)}${eq ? documentsPanel(app, 'equipment', eq.id) : ''}${diagramsOf(app, 'position', p.id)}`;
  else if (tab === 'history') body = historyTab(app, p, eq);
  else if (tab === 'qr') body = qrPanel(app, 'position', p, t('stn.qrHelp'));
  else body = overview(app, p, eq);
  return html`${head}${body}`;
}

function overview(app, p, eq) {
  const { repo, t, i18n } = app;
  const m = eq && repo.get('models', eq.modelId);
  const block = blockOf(repo, p.id);
  const site = H.siteOf(repo, p.id);
  const link = locationLink(repo, p.id);
  const where = link ? locationPath(repo, link.locationId).map((l) => l.name || l.code).join(' › ') : '—';
  const a = associated(repo, p.id);
  const acKw = a.inverters.reduce((s, r) => s + (repo.get('models', r.unit?.modelId)?.ratedKw || 0), 0);
  const rated = m?.specs?.ratedKva;
  const inst = H.currentInstallation(repo, p.id);
  const id = html`<dl class="dl">
    <dt>${t('stn.designation')}</dt><dd>${p.name}</dd>
    <dt>${t('common.code')}</dt><dd class="mono">${p.code}</dd>
    <dt>${t('common.site')}</dt><dd><a href="${hrefFor(site)}">${site?.code} · ${site?.name}</a></dd>
    <dt>${t('kind.block')}</dt><dd>${block ? html`<a href="#/blocks/${block.id}">${block.code}</a>` : '—'}</dd>
    <dt>${t('stn.location')}</dt><dd>${where}</dd>
    <dt>${t('common.status')}</dt><dd>${eq ? statusBadge(app, eq.status) : statusBadge(app, 'empty')}</dd>
    <dt>${t('common.notes')}</dt><dd>${p.notes || '—'}</dd></dl>`;
  const unit = eq ? html`<dl class="dl">
    <dt>${t('common.manufacturer')}</dt><dd>${m.manufacturer}</dd><dt>${t('common.model')}</dt><dd>${m.model}</dd>
    <dt>${t('catalog.assetId')}</dt><dd><a class="mono" href="#/units/${eq.id}">${eq.assetCode || '—'}</a></dd><dt>${t('common.serial')}</dt><dd class="mono">${eq.serial}</dd>
    <dt>${t('stn.installDate')}</dt><dd>${inst ? i18n.date(inst.from.slice(0, 10)) : '—'}</dd><dt>${t('common.warrantyUntil')}</dt><dd>${i18n.date(eq.warrantyEnd)}</dd></dl>` : html`<div class="empty-state">${t('profile.noUnit')}</div>`;
  const load = html`<dl class="dl"><dt>${t('stn.inverters')}</dt><dd>${i18n.num(a.inverters.length)}</dd><dt>${t('stn.connectedAc')}</dt><dd>${i18n.num(acKw)} kW</dd>
    <dt>${t('stn.rating')}</dt><dd>${rated ? `${i18n.num(rated)} kVA` : '—'}</dd></dl>`;
  return html`<div class="grid-2">${card({ title: t('stn.identification'), icon: 'zap', body: id })}${card({ title: t('profile.installedUnit'), icon: 'cpu', body: unit })}</div>
    <div class="grid-2">${card({ title: t('stn.connected'), icon: 'layers', body: load })}${eq ? specsCard(app, m, eq) : ''}</div>`;
}

function eqRows(app, rows, ended) {
  const { t } = app;
  if (!rows.length) return html`<div class="empty-state">${t('stn.noneLinked')}</div>`;
  return html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.code')}</th><th>${t('common.model')}</th><th>${t('common.serial')}</th><th>${t('common.status')}</th>${app.can('editRecords') ? html`<th></th>` : ''}</tr></thead><tbody>
    ${rows.map((r) => html`<tr><td><a class="mono" href="${hrefFor(r.pos)}">${r.pos.code}</a></td><td>${r.unit ? `${app.repo.get('models', r.unit.modelId)?.manufacturer} ${app.repo.get('models', r.unit.modelId)?.model}` : '—'}</td>
      <td class="mono">${r.unit?.serial || '—'}</td><td>${r.unit ? statusBadge(app, r.unit.status) : statusBadge(app, 'empty')}</td>
      ${app.can('editRecords') ? html`<td class="num"><button class="btn btn-sm" type="button" data-action="stationDissociate" data-id="${r.connection.id}">${t('stn.dissociate')}</button></td>` : ''}</tr>`)}</tbody></table></div>`;
}

function equipmentTab(app, p) {
  const { repo, t } = app;
  const a = associated(repo, p.id);
  const add = app.can('editRecords') && unassignedInverters(repo, p.id).length ? html`<button class="btn btn-sm" type="button" data-action="stationAssociate" data-id="${p.id}">${icon('plus', 14)}${t('stn.associate')}</button>` : '';
  return html`${card({ title: `${t('stn.inverters')} (${a.inverters.length})`, icon: 'cpu', actions: add, flush: true, body: eqRows(app, a.inverters) })}
    ${card({ title: `${t('stn.protection')} (${a.protection.length})`, icon: 'shield-check', flush: true, body: eqRows(app, a.protection) })}
    ${a.other.length ? card({ title: `${t('stn.otherEquipment')} (${a.other.length})`, icon: 'layers', flush: true, body: eqRows(app, a.other) }) : ''}`;
}

function maintenanceTab(app, p) {
  const { repo, t, i18n } = app;
  const m = maintenance(repo, p.id, app.clock.todayIso());
  const upcoming = m.occurrences.length
    ? html`<ul class="plain-list">${m.occurrences.slice(0, 8).map((o) => html`<li><span class="mono">${i18n.date(o.dueDate)}</span> ${o.dueDate < app.clock.todayIso() ? pill(t('pm.status.overdue'), 'danger') : ''}</li>`)}</ul>`
    : html`<p class="muted">${t('stn.noPlanned')}</p>`;
  return html`<div class="grid-2">${card({ title: t('stn.upcoming'), icon: 'calendar', body: upcoming })}${card({ title: t('stn.pmPlans'), icon: 'clipboard-list', flush: true, body: pmPanel(app, p.id) })}</div>
    <h2 class="section-h">${t('stn.openWos')} (${m.open.length})</h2>${woTable(app, m.open, `stn-open-${p.id}`)}
    <h2 class="section-h">${t('stn.completedWos')} (${m.completed.length})</h2>${woTable(app, m.completed, `stn-done-${p.id}`)}
    <h2 class="section-h">${t('nav.inspections')} (${m.inspections.length})</h2>${inspectionTable(app, m.inspections, `stn-ins-${p.id}`)}
    <h2 class="section-h">${t('flt.historyTab')} (${m.faults.length})</h2>${conditionPanel(app, p.id, H.currentEquipment(repo, p.id)?.id || null)}`;
}

function historyTab(app, p, eq) {
  const { repo, t } = app;
  const ins = repo.all('installations').filter((i) => i.positionId === p.id);
  const ids = new Set([p.id, ...ins.map((i) => i.equipmentId)]);
  const entries = repo.all('audit').filter((a) => ids.has(a.entityId) || a.positionId === p.id).sort(byAtDesc);
  return html`<div class="grid-2">${card({ title: t('profile.installHistory'), icon: 'layers', body: installationTable(app, ins, 'unit') })}${card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, entries) })}</div>
    ${eq ? card({ title: t('lifecycle.title'), icon: 'history', body: lifecycleList(app, lifecycleEvents(repo, eq.id)) }) : ''}`;
}

import { actions as positionActions } from './position.js';

export const actions = {
  changeStatus: positionActions.changeStatus,
  stationAssociate: (app, el) => associateDialog(app, el.dataset.id),
  stationDissociate: (app, el) => dissociate(app, el.dataset.id),
  replace: (app, el) => replaceDialog(app, el.dataset.id),
  edit: (app, el) => editPosition(app, el.dataset.id),
};
