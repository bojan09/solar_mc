import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { kpiTile, card } from '../components/cards.js';
import { statusBadge, statusBar, orderedCounts } from '../components/badge.js';
import { statusPanel } from '../components/statusPanel.js';
import { woStatusBadge, priorityBadge } from '../components/woBadges.js';
import { auditTimeline, hrefFor, byAtDesc } from './common.js';
import { ACTIVE, isOverdue } from '../../domain/workorders.js';
import { isLowStock } from '../../domain/inventory.js';
import { isOccOverdue, isOccDueSoon } from '../../domain/pm.js';
import { warrantyState } from '../../domain/lifecycle.js';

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
  const today = app.clock.todayIso();
  const wos = repo.where('workOrders', (w) => !root || w.siteId === root);
  const active = wos.filter((w) => ACTIVE.includes(w.status));
  const newFaults = repo.where('faults', (f) => f.status === 'new' && (!root || f.siteId === root)).length;
  const overdue = active.filter((w) => isOverdue(w, today));
  const unassigned = active.filter((w) => w.status === 'open');
  const pending = repo.where('approvals', (a) => a.status === 'pending' && (!root || a.siteId === root));
  const low = repo.all('parts').filter((p) => isLowStock(repo, p));
  const occs = repo.where('pmOccurrences', (o) => !root || o.siteId === root);
  const pmDue = occs.filter((o) => isOccDueSoon(o, today, app.settings().pmLeadDays)).length;
  const pmOver = occs.filter((o) => isOccOverdue(o, today)).length;
  const warrantySoon = repo.where('equipment', (e) => e.lifecycle === 'installed' && warrantyState(e, today) === 'expiring' && (!root || H.siteOf(repo, H.currentPosition(repo, e.id)?.id)?.id === root)).length;
  const toReview = repo.where('inspections', (i) => i.status === 'submitted' && (!root || i.siteId === root)).length;
  const attention = H.subtree(repo, root).filter((p) => p.kind === 'inverter')
    .map((p) => ({ p, e: H.currentEquipment(repo, p.id) }))
    .filter((x) => x.e && x.e.status !== 'operational')
    .sort((a, b) => (SEVERITY[a.e.status] ?? 9) - (SEVERITY[b.e.status] ?? 9) || a.p.code.localeCompare(b.p.code, undefined, { numeric: true }));
  const recent = repo.all('audit').filter((a) => !root || a.siteId === root).sort(byAtDesc).slice(0, 8);
  const recentWos = [...active].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)).slice(0, 6);

  const attentionBody = attention.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.position')}</th><th>${t('common.model')}</th><th>${t('common.status')}</th></tr></thead><tbody>${attention.slice(0, 8).map(({ p, e }) =>
      html`<tr><td><a class="mono" href="${hrefFor(p)}">${p.code}</a></td><td>${repo.get('models', e.modelId)?.model}</td><td>${statusBadge(app, e.status)}</td></tr>`)}</tbody></table></div>
      ${attention.length > 8 ? html`<p><a href="#/equipment?type=inverter&status=attention${sq}">${t('common.viewAll')} (${n(attention.length)})</a></p>` : ''}`
    : html`<div class="empty-state">${t('dash.allOk')}</div>`;
  const wosBody = recentWos.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('wo.number')}</th><th>${t('wo.title')}</th><th>${t('wo.priority')}</th><th>${t('common.status')}</th></tr></thead><tbody>${recentWos.map((w) =>
      html`<tr><td><a class="mono" href="#/work-orders/${w.id}">${w.number}</a></td><td>${w.title}<br><span class="muted small mono">${repo.get('positions', w.positionId)?.code}</span></td><td>${priorityBadge(app, w.priority)}</td><td>${woStatusBadge(app, w.status)}</td></tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('wo.none')}</div>`;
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
    ${kpiTile({ label: t('status.warning'), value: n(get('warning')), icon: 'alert-triangle', tone: get('warning') ? 'warn' : undefined, href: `#/equipment?type=inverter&status=warning${sq}` })}
    ${kpiTile({ label: t('status.in_maintenance'), value: n(get('in_maintenance')), icon: 'wrench', tone: 'warn', href: `#/equipment?type=inverter&status=in_maintenance${sq}` })}
    ${kpiTile({ label: t('status.not_working'), value: n(get('not_working')), icon: 'circle-x', tone: 'danger', href: `#/equipment?type=inverter&status=not_working${sq}` })}
    ${kpiTile({ label: t('status.out_of_service'), value: n(get('out_of_service')), icon: 'circle-pause', href: `#/equipment?type=inverter&status=out_of_service${sq}` })}
  </section>
  <section class="kpi-grid" aria-label="${t('dash.maintenance')}">
    ${kpiTile({ label: t('dash.openWos'), value: n(active.length), icon: 'wrench', href: '#/work-orders?filter=open' })}
    ${kpiTile({ label: t('dash.overdueWos'), value: n(overdue.length), icon: 'clock', tone: overdue.length ? 'danger' : undefined, href: '#/work-orders?filter=overdue' })}
    ${kpiTile({ label: t('dash.unassignedWos'), value: n(unassigned.length), icon: 'user-check', tone: unassigned.length ? 'warn' : undefined, href: '#/work-orders?filter=unassigned' })}
    ${kpiTile({ label: t('dash.pendingApprovals'), value: n(pending.length), icon: 'clipboard-check', href: '#/approvals' })}
    ${kpiTile({ label: t('flt.toTriage'), value: n(newFaults), icon: 'alert-triangle', tone: newFaults ? 'warn' : undefined, href: '#/faults?status=new' })}
  </section>
  <section class="kpi-grid" aria-label="${t('dash.planned')}">
    ${kpiTile({ label: t('dash.pmDue'), value: n(pmDue), icon: 'calendar-check', tone: pmDue ? 'warn' : undefined, href: '#/maintenance?filter=due' })}
    ${kpiTile({ label: t('dash.pmOverdue'), value: n(pmOver), icon: 'calendar', tone: pmOver ? 'danger' : undefined, href: '#/maintenance?filter=overdue' })}
    ${kpiTile({ label: t('dash.toReview'), value: n(toReview), icon: 'clipboard-list', tone: toReview ? 'warn' : undefined, href: '#/inspections?filter=review' })}
    ${kpiTile({ label: t('life.warrantySoon'), value: n(warrantySoon), icon: 'shield-check', tone: warrantySoon ? 'warn' : undefined, href: '#/equipment?tab=register&warranty=expiring' })}
    ${kpiTile({ label: t('dash.lowStock'), value: n(low.length), icon: 'package', tone: low.length ? 'warn' : undefined, href: '#/inventory?filter=low' })}
  </section>
  <div class="grid-3">
    ${card({ title: t('dash.recentWos'), icon: 'wrench', actions: html`<a href="#/work-orders">${t('common.viewAll')}</a>`, body: wosBody })}
    ${card({ title: t('dash.statusTitle'), icon: 'zap', body: statusPanel(app, inv, t('dash.inverters')) })}
  </div>
  <div class="grid-3">
    ${card({ title: t('dash.attention'), icon: 'alert-triangle', body: attentionBody })}
    ${card({ title: t('dash.recent'), icon: 'activity', actions: html`<a href="#/activity">${t('common.viewAll')}</a>`, body: auditTimeline(app, recent) })}
  </div>
  ${root ? '' : card({ title: t('dash.bySite'), icon: 'map-pin', body: sitesBody })}`;
}

export const actions = {
  site(app, el) { siteFilter = el.value; app.renderMain(); },
};
