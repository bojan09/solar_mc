import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { kpiTile, card } from '../components/cards.js';
import { orderedCounts } from '../components/badge.js';
import { statusPanel } from '../components/statusPanel.js';
import { tabsNav } from '../components/tabs.js';
import { crumbs, auditTimeline, notFound, editButton, editPosition, invertersTable, blocksTable, byAtDesc, qrPanel, qrButton } from './common.js';
import { documentsPanel } from './documents.js';
import { pmPanel } from './common.js';
import { inspectionTable, newInspectionDialog } from './inspections.js';

export const title = (app, { id }) => app.repo.get('positions', id)?.name || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t } = app;
  const s = repo.get('positions', id);
  if (!s || s.kind !== 'site') return notFound(app);
  const tabs = [['overview', t('common.overview')], ['blocks', t('dash.blocks')], ['inverters', t('dash.inverters')], ['pm', t('pm.tab')], ['inspections', t('nav.inspections')], ['documents', t('docs.title')], ['qr', t('qr.title')], ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const head = html`${crumbs(app, s)}<div class="page-head"><div><h1>${s.name}</h1><div class="sub"><span class="mono">${s.code}</span>${icon('map-pin', 14)}<span>${s.city}</span></div></div><div class="page-actions">${qrButton(app, `#/sites/${s.id}`)}${editButton(app, s.id)}</div></div>${tabsNav(tabs, tab, `#/sites/${s.id}`)}`;
  let body;
  if (tab === 'blocks') body = blocksTable(app, s.id);
  else if (tab === 'inverters') body = invertersTable(app, s.id, `site-inv-${s.id}`);
  else if (tab === 'documents') body = documentsPanel(app, 'position', s.id);
  else if (tab === 'pm') body = pmPanel(app, s.id);
  else if (tab === 'inspections') {
    const add = app.can('assignWO') ? html`<div class="btn-row" style="margin-top:0"><button class="btn btn-primary" type="button" data-action="inspect" data-id="${s.id}">${icon('plus', 16)}${t('ins.new')}</button></div>` : '';
    body = html`${add}${inspectionTable(app, repo.where('inspections', (i) => i.siteId === s.id), `site-ins-${s.id}`)}`;
  }
  else if (tab === 'qr') body = qrPanel(app, s.id, s.code, t('qr.positionHelp'));
  else if (tab === 'history') body = card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, repo.all('audit').filter((a) => a.siteId === s.id).sort(byAtDesc)) });
  else body = overview(app, s);
  return html`${head}${body}`;
}

function overview(app, s) {
  const { repo, t, i18n } = app;
  const c = H.countByKind(repo, s.id);
  const inv = orderedCounts(app, H.statusCounts(repo, s.id, 'inverter'));
  return html`<section class="kpi-grid">
    ${kpiTile({ label: t('dash.blocks'), value: i18n.num(c.block), icon: 'layers', href: `#/sites/${s.id}?tab=blocks` })}
    ${kpiTile({ label: t('dash.inverters'), value: i18n.num(c.inverter), icon: 'zap', href: `#/sites/${s.id}?tab=inverters` })}
    ${kpiTile({ label: t('dash.modules'), value: c.module ? i18n.num(c.module) : '—', icon: 'grid', sub: c.module ? t('dash.modulesSub') : t('sites.notTracked') })}
    ${kpiTile({ label: t('dash.capacity'), value: `${i18n.num(H.kwp(repo, s.id), { maximumFractionDigits: 0 })} kWp`, icon: 'sun' })}
  </section>
  <div class="grid-2">
    ${card({ title: t('common.details'), icon: 'map-pin', body: html`<dl class="dl">
      <dt>${t('common.code')}</dt><dd class="mono">${s.code}</dd>
      <dt>${t('common.name')}</dt><dd>${s.name}</dd>
      <dt>${t('common.city')}</dt><dd>${s.city}</dd>
      <dt>${t('common.address')}</dt><dd>${s.address || '—'}</dd>
      <dt>${t('common.commissioned')}</dt><dd>${i18n.date(s.commissionedAt)}</dd>
      <dt>${t('common.coordinates')}</dt><dd class="mono">${s.lat}, ${s.lng}</dd>
      <dt>${t('common.description')}</dt><dd>${s.description || '—'}</dd></dl>` })}
    ${card({ title: t('dash.statusTitle'), icon: 'zap', body: statusPanel(app, inv, t('dash.inverters')) })}
  </div>`;
}

export const actions = {
  inspect: (app, el) => newInspectionDialog(app, el.dataset.id), edit: (app, el) => editPosition(app, el.dataset.id) };
