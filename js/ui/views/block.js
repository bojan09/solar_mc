import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { kpiTile, card } from '../components/cards.js';
import { orderedCounts } from '../components/badge.js';
import { statusPanel } from '../components/statusPanel.js';
import { tabsNav } from '../components/tabs.js';
import { crumbs, auditTimeline, notFound, editButton, editPosition, invertersTable, byAtDesc, woTable, qrPanel, qrButton } from './common.js';
import { structureTree } from '../components/structureTree.js';
import { documentsPanel } from './documents.js';

export const title = (app, { id }) => app.repo.get('positions', id)?.code || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t, i18n } = app;
  const b = repo.get('positions', id);
  if (!b || b.kind !== 'block') return notFound(app);
  const site = H.siteOf(repo, b.id);
  const tabs = [['overview', t('common.overview')], ['workorders', t('wo.workOrders')], ['documents', t('docs.title')], ['qr', t('qr.title')], ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const add = app.can('editRecords') ? html`<button class="btn" type="button" data-action="topoAdd" data-id="${b.id}" data-kind="inverter">${icon('plus', 16)}${t('topo.addInverter')}</button><button class="btn" type="button" data-action="topoAdd" data-id="${b.id}" data-kind="device">${icon('plus', 16)}${t('topo.addDevice')}</button>` : '';
  const report = app.can('reportFault') ? html`<a class="btn btn-primary" href="#/faults/new?position=${b.id}">${icon('alert-triangle', 16)}${t('profile.reportFault')}</a>` : '';
  const head = html`${crumbs(app, b)}<div class="page-head"><div><h1 class="mono">${b.code}</h1><div class="sub"><span>${b.name}</span>·<a href="#/sites/${site.id}">${site.name}</a></div></div><div class="page-actions">${add}${report}${qrButton(app, `#/blocks/${b.id}`, 'position', b)}${editButton(app, b.id)}</div></div>${tabsNav(tabs, tab, `#/blocks/${b.id}`)}`;
  const ids = new Set(H.subtree(repo, b.id).map((p) => p.id));
  if (tab === 'workorders') return html`${head}${woTable(app, repo.where('workOrders', (w) => ids.has(w.positionId)), `block-wo-${b.id}`)}`;
  if (tab === 'documents') return html`${head}${documentsPanel(app, 'position', b.id)}`;
  if (tab === 'qr') return html`${head}${qrPanel(app, 'position', b, t('qr.positionHelp'))}`;
  if (tab === 'history') {
    const entries = repo.all('audit').filter((a) => ids.has(a.positionId) || a.entityId === b.id).sort(byAtDesc);
    return html`${head}${card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, entries) })}`;
  }
  const c = H.countByKind(repo, b.id);
  const inv = orderedCounts(app, H.statusCounts(repo, b.id, 'inverter'));
  return html`${head}
  <section class="kpi-grid">
    ${kpiTile({ label: t('dash.inverters'), value: i18n.num(c.inverter), icon: 'zap' })}
    ${kpiTile({ label: t('dash.modules'), value: c.module ? i18n.num(c.module) : '—', icon: 'grid', sub: c.module ? t('dash.modulesSub') : t('sites.notTracked') })}
    ${kpiTile({ label: t('dash.capacity'), value: `${i18n.num(H.kwp(repo, b.id), { maximumFractionDigits: 0 })} kWp`, icon: 'sun' })}
  </section>
  <div class="grid-2">
    ${card({ title: t('common.details'), icon: 'layers', body: html`<dl class="dl">
      <dt>${t('common.code')}</dt><dd class="mono">${b.code}</dd>
      <dt>${t('common.name')}</dt><dd>${b.name}</dd>
      <dt>${t('common.site')}</dt><dd><a href="#/sites/${site.id}">${site.code} · ${site.name}</a></dd>
      <dt>${t('common.notes')}</dt><dd>${b.notes || '—'}</dd></dl>` })}
    ${card({ title: t('dash.statusTitle'), icon: 'zap', body: statusPanel(app, inv, t('dash.inverters')) })}
  </div>
  ${card({ title: t('tree.card'), icon: 'layers', body: html`<p class="muted small">${t('tree.sub')}</p>${structureTree(app, b.id)}` })}
  <h2 class="section-title">${t('dash.inverters')}</h2>
  ${invertersTable(app, b.id, `block-inv-${b.id}`)}`;
}

export const actions = { edit: (app, el) => editPosition(app, el.dataset.id) };
