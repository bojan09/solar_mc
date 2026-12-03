import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { kpiTile, card } from '../components/cards.js';
import { statusBadge, statusBar, orderedCounts } from '../components/badge.js';
import { statusPanel } from '../components/statusPanel.js';
import { auditTimeline, hrefFor, byAtDesc } from './common.js';

let siteFilter = '';
const SEVERITY = { not_working: 0, out_of_service: 1, in_maintenance: 2 };

export const title = (app) => app.t('nav.dashboard');

export function render(app) {
  const { repo, t, i18n } = app;
  const sites = H.childrenOf(repo, null);
  const root = sites.some((s) => s.id === siteFilter) ? siteFilter : null;
  const counts = H.countByKind(repo, root);
  const inv = orderedCounts(app, H.statusCounts(repo, root, 'inverter'));
  const get = (id) => inv.find(([k]) => k === id)?.[1] || 0;
  const capacity = root ? H.kwp(repo, root) : sites.reduce((s, x) => s + H.kwp(repo, x.id), 0);
  const sq = root ? `&site=${root}` : '';
  const n = (v) => i18n.num(v);
  const attention = H.subtree(repo, root).filter((p) => p.kind === 'inverter')
    .map((p) => ({ p, e: H.currentEquipment(repo, p.id) }))
    .filter((x) => x.e && x.e.status !== 'operational')
    .sort((a, b) => (SEVERITY[a.e.status] ?? 9) - (SEVERITY[b.e.status] ?? 9) || a.p.code.localeCompare(b.p.code, undefined, { numeric: true }));
  const recent = repo.all('audit').filter((a) => !root || a.siteId === root).sort(byAtDesc).slice(0, 8);

  const attentionBody = attention.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.position')}</th><th>${t('common.model')}</th><th>${t('common.status')}</th></tr></thead><tbody>${attention.slice(0, 8).map(({ p, e }) =>
      html`<tr><td><a class="mono" href="${hrefFor(p)}">${p.code}</a></td><td>${repo.get('models', e.modelId)?.model}</td><td>${statusBadge(app, e.status)}</td></tr>`)}</tbody></table></div>
      ${attention.length > 8 ? html`<p><a href="#/equipment?type=inverter&status=attention${sq}">${t('common.viewAll')} (${n(attention.length)})</a></p>` : ''}`
    : html`<div class="empty-state">${t('dash.allOk')}</div>`;

  const sitesBody = html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.code')}</th><th>${t('common.city')}</th><th class="num">kWp</th><th class="num">${t('dash.inverters')}</th><th>${t('common.status')}</th></tr></thead><tbody>${sites.map((s) =>
    html`<tr><td><a class="mono" href="#/sites/${s.id}">${s.code}</a></td><td>${s.city}</td><td class="num">${i18n.num(H.kwp(repo, s.id), { maximumFractionDigits: 0 })}</td><td class="num">${n(H.countByKind(repo, s.id).inverter)}</td><td>${statusBar(app, orderedCounts(app, H.statusCounts(repo, s.id, 'inverter')))}</td></tr>`)}</tbody></table></div>`;

  return html`
  <div class="page-head">
    <div><h1>${t('nav.dashboard')}</h1><div class="sub">${root ? repo.get('positions', root).name : t('dash.company', { name: app.org().name })}</div></div>
    <div class="page-actions"><label class="sr-only" for="dash-site">${t('common.site')}</label>
      <select class="select" id="dash-site" data-change="site"><option value="">${t('dash.allSites')}</option>${sites.map((s) =>
        html`<option value="${s.id}" ${s.id === root ? 'selected' : ''}>${s.code} · ${s.name}</option>`)}</select></div>
  </div>
  <section class="kpi-grid" aria-label="${t('dash.assets')}">
    ${root ? '' : kpiTile({ label: t('dash.sites'), value: n(counts.site), icon: 'map-pin', href: '#/sites' })}
    ${kpiTile({ label: t('dash.blocks'), value: n(counts.block), icon: 'layers', href: root ? `#/sites/${root}?tab=blocks` : '#/sites' })}
    ${kpiTile({ label: t('dash.inverters'), value: n(counts.inverter), icon: 'zap', href: `#/equipment?type=inverter${sq}` })}
    ${kpiTile({ label: t('dash.modules'), value: n(counts.module), icon: 'grid', href: `#/equipment?type=module${sq}`, sub: t('dash.modulesSub') })}
    ${kpiTile({ label: t('dash.capacity'), value: `${i18n.num(capacity / 1000, { maximumFractionDigits: 2 })} MWp`, icon: 'sun' })}
  </section>
  <section class="kpi-grid" aria-label="${t('dash.statusTitle')}">
    ${kpiTile({ label: t('status.operational'), value: n(get('operational')), icon: 'circle-check', tone: 'ok', href: `#/equipment?type=inverter&status=operational${sq}` })}
    ${kpiTile({ label: t('status.in_maintenance'), value: n(get('in_maintenance')), icon: 'wrench', tone: 'warn', href: `#/equipment?type=inverter&status=in_maintenance${sq}` })}
    ${kpiTile({ label: t('status.not_working'), value: n(get('not_working')), icon: 'circle-x', tone: 'danger', href: `#/equipment?type=inverter&status=not_working${sq}` })}
    ${kpiTile({ label: t('status.out_of_service'), value: n(get('out_of_service')), icon: 'circle-pause', href: `#/equipment?type=inverter&status=out_of_service${sq}` })}
  </section>
  <div class="grid-3">
    ${card({ title: t('dash.attention'), icon: 'alert-triangle', body: attentionBody })}
    ${card({ title: t('dash.statusTitle'), icon: 'zap', body: statusPanel(app, inv, t('dash.inverters')) })}
  </div>
  <div class="grid-3">
    ${root ? card({ title: t('dash.blocks'), icon: 'layers', body: html`<a href="#/sites/${root}?tab=blocks">${t('common.viewAll')}</a>` }) : card({ title: t('dash.bySite'), icon: 'map-pin', body: sitesBody })}
    ${card({ title: t('dash.recent'), icon: 'activity', actions: html`<a href="#/activity">${t('common.viewAll')}</a>`, body: auditTimeline(app, recent) })}
  </div>`;
}

export const actions = {
  site(app, el) { siteFilter = el.value; app.renderMain(); },
};
