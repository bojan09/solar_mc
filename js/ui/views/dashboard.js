import { html } from '../html.js';
import { currentDocs, docExpiry } from '../../domain/documents.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { statusBadge, statusBar, orderedCounts, statusInfo } from '../components/badge.js';
import { woStatusBadge, priorityBadge } from '../components/woBadges.js';
import { person } from '../components/person.js';
import { auditTimeline, hrefFor, byAtDesc } from './common.js';
import { calendarItems } from './pmCalendar.js';
import { ACTIVE, isOverdue } from '../../domain/workorders.js';
import { isLowStock } from '../../domain/inventory.js';
import { isOccOverdue, isOccDueSoon } from '../../domain/pm.js';
import { FAULT_OPEN } from '../../domain/faults.js';
import { warrantyState } from '../../domain/lifecycle.js';
import { addDays, isoDate } from '../../core/dates.js';
import { costOf, presetRange } from '../../domain/costs.js';
import { pmCompliance } from '../../domain/pm.js';
import { isFieldRole } from '../../domain/workbench.js';
import * as my from './my.js';
import { onboardingBanner } from './onboardingBanner.js';

let siteFilter = '';
const SEVERITY = { not_working: 0, out_of_service: 1, in_maintenance: 2 };
const WEEK_MAX = 8;

// Field roles (V2.11) land on My work instead of the company dashboard.
const field = (app) => isFieldRole(app.settings(), app.user.role);
export const title = (app) => (field(app) ? my.title(app) : app.t('nav.dashboard'));

// Compact stat: keeps the .kpi / .kpi-value hooks, without the card weight of a tile.
const stat = ({ label, value, href, tone, sub }) => {
  const body = html`<span class="kpi-label">${label}</span><span class="kpi-value">${value}</span>${sub ? html`<span class="kpi-sub">${sub}</span>` : ''}`;
  const cls = `kpi kpi-compact${tone ? ` tone-${tone}` : ''}`;
  return href ? html`<a class="${cls}" href="${href}">${body}</a>` : html`<div class="${cls}">${body}</div>`;
};

// Dashboard in three tiers (UI review after V2.8):
// 1. Needs attention now — only non-zero action items, most severe first.
// 2. Fleet health (totals + inverter status) beside This week (who does what in the next 7 days).
// 3. Work orders and plants; recent activity last.
export function render(app) {
  if (field(app)) return my.render(app);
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
  const inSite = (x) => !root || x.siteId === root;
  const active = repo.where('workOrders', (w) => inSite(w) && ACTIVE.includes(w.status));
  const faults = repo.where('faults', (f) => inSite(f) && FAULT_OPEN.includes(f.status));
  const occs = repo.where('pmOccurrences', inSite);
  const lead = app.settings().pmLeadDays;
  const installed = repo.where('equipment', (e) => e.lifecycle === 'installed' && (!root || H.siteOf(repo, H.currentPosition(repo, e.id)?.id)?.id === root)).length;
  const range = presetRange('last12', today);
  const cost = app.can('viewCosts') ? costOf(repo, { site: root || '', ...range }) : null;
  const pmRate = pmCompliance(repo, range.from, range.to, app.settings().pmGraceDays ?? 7, (o) => inSite(o));

  // ---- Tier 1: needs attention ----
  const items = [
    { n: get('not_working'), label: t('dash.attn.notWorking'), icon: 'circle-x', tone: 'danger', href: `#/equipment?type=inverter&status=not_working${sq}` },
    { n: faults.filter((f) => f.severity === 'critical' && f.status !== 'wo_created').length, label: t('dash.attn.criticalFaults'), icon: 'alert-triangle', tone: 'danger', href: '#/faults?severity=critical' },
    { n: active.filter((w) => isOverdue(w, today)).length, label: t('dash.attn.overdueWos'), icon: 'clock', tone: 'danger', href: '#/work-orders?filter=overdue' },
    { n: occs.filter((o) => isOccOverdue(o, today)).length, label: t('dash.pmOverdue'), icon: 'calendar', tone: 'danger', href: '#/maintenance?filter=overdue' },
    { n: faults.filter((f) => f.status === 'new').length, label: t('flt.toTriage'), icon: 'alert-triangle', tone: 'warn', href: '#/faults?status=new' },
    { n: active.filter((w) => w.status === 'open').length, label: t('dash.attn.unassigned'), icon: 'user-x', tone: 'warn', href: '#/work-orders?filter=unassigned' },
    { n: active.filter((w) => w.status === 'completed').length, label: t('dash.attn.toVerify'), icon: 'circle-check', tone: 'info', href: '#/work-orders?filter=toVerify' },
    { n: repo.where('approvals', (a) => a.status === 'pending' && inSite(a)).length, label: t('dash.pendingApprovals'), icon: 'clipboard-check', tone: 'info', href: '#/approvals' },
    { n: repo.where('inspections', (i) => i.status === 'submitted' && inSite(i)).length, label: t('dash.toReview'), icon: 'clipboard-list', tone: 'info', href: '#/inspections?filter=review' },
    { n: occs.filter((o) => isOccDueSoon(o, today, lead)).length, label: t('dash.pmDue'), icon: 'calendar-check', tone: 'info', href: '#/maintenance?filter=due' },
    { n: repo.all('parts').filter((p) => isLowStock(repo, p)).length, label: t('dash.lowStock'), icon: 'package', tone: 'warn', href: '#/inventory?filter=low' },
    { n: repo.where('equipment', (e) => e.lifecycle === 'installed' && warrantyState(e, today) === 'expiring' && (!root || H.siteOf(repo, H.currentPosition(repo, e.id)?.id)?.id === root)).length,
      label: t('life.warrantySoon'), icon: 'shield-check', tone: 'neutral', href: '#/equipment?tab=register&warranty=expiring' },
    { n: currentDocs(repo, app.user).filter((d) => (!root || d.siteId === root) && ['expiring', 'expired'].includes(docExpiry(d, today))).length, label: t('docs.attnExpiring'), icon: 'file-text', tone: 'warn', href: '#/documents?expiry=expiring' },
  ].filter((x) => x.n > 0);
  const attention = html`<section class="card attn-card" aria-labelledby="attn-h"><div class="card-head"><h2 id="attn-h">${icon('alert-triangle', 18)}${t('dash.attn.title')}</h2>
    ${items.length ? html`<span class="muted small">${t('dash.attn.sub', { n: items.length })}</span>` : ''}</div>
    ${items.length ? html`<ul class="attn-list">${items.map((x) => html`<li><a class="attn tone-${x.tone}" href="${x.href}">
      <span class="attn-icon">${icon(x.icon, 18)}</span><span class="attn-n">${n(x.n)}</span><span class="attn-label">${x.label}</span>${icon('chevron-right', 16)}</a></li>`)}</ul>`
    : html`<div class="attn-clear">${icon('circle-check', 20)}<span>${t('dash.attn.clear')}</span></div>`}</section>`;

  // ---- Tier 2: fleet health + this week ----
  const stats = html`<div class="stat-row" aria-label="${t('dash.assets')}">
    ${root ? '' : stat({ label: t('dash.sites'), value: n(counts.site), href: '#/sites' })}
    ${stat({ label: t('dash.blocks'), value: n(counts.block), href: root ? `#/sites/${root}?tab=blocks` : '#/sites' })}
    ${stat({ label: t('dash.inverters'), value: n(counts.inverter), href: `#/equipment?type=inverter${sq}` })}
    ${stat({ label: t('dash.modules'), value: n(counts.module), href: `#/equipment?type=module${sq}` })}
    ${stat({ label: t('dash.installedEquipment'), value: n(installed), href: '#/equipment?tab=register' })}
    ${stat({ label: t('dash.capacity'), value: `${i18n.num(capacity / 1000, { maximumFractionDigits: 2 })} MWp` })}</div>`;
  const statusLinks = html`<section aria-label="${t('dash.statusTitle')}"><h3 class="sub-h">${t('dash.statusTitle')}</h3>${statusBar(app, inv)}
    <div class="stat-row stat-row-status">${inv.map(([k, v]) => stat({ label: html`<span class="sw" style="background:var(--${statusInfo(app, k).tone})"></span>${statusInfo(app, k).label}`, value: n(v),
      tone: v && k === 'not_working' ? 'danger' : v && (k === 'warning' || k === 'in_maintenance') ? 'warn' : undefined, href: `#/equipment?type=inverter&status=${k}${sq}` }))}</div></section>`;
  const attnInv = H.subtree(repo, root).filter((p) => p.kind === 'inverter')
    .map((p) => ({ p, e: H.currentEquipment(repo, p.id) }))
    .filter((x) => x.e && x.e.status !== 'operational')
    .sort((a, b) => (SEVERITY[a.e.status] ?? 9) - (SEVERITY[b.e.status] ?? 9) || a.p.code.localeCompare(b.p.code, undefined, { numeric: true }));
  const invList = attnInv.length
    ? html`<ul class="mini-list">${attnInv.slice(0, 5).map(({ p, e }) => html`<li><a class="mono" href="${hrefFor(p)}">${p.code}</a><span class="muted small">${repo.get('models', e.modelId)?.model || ''}</span>${statusBadge(app, e.status)}</li>`)}</ul>
      ${attnInv.length > 5 ? html`<a class="small" href="#/equipment?type=inverter&status=attention${sq}">${t('common.viewAll')} (${n(attnInv.length)})</a>` : ''}`
    : html`<p class="muted">${t('dash.allOk')}</p>`;
  const fleet = card({ title: t('dash.fleet'), icon: 'zap', body: html`${stats}${statusLinks}<h3 class="sub-h">${t('dash.attention')}</h3>${invList}` });

  const weekEnd = isoDate(addDays(new Date(`${today}T00:00:00Z`), 6));
  const week = calendarItems(app, today, weekEnd, { site: root || '' }).filter((x) => x.status !== 'done' && x.status !== 'skipped');
  const weekBody = week.length
    ? html`<ul class="week-list">${week.slice(0, WEEK_MAX).map((x) => html`<li><a href="${x.href}" class="week-item cal-k-${x.kind}">
        <span class="week-date">${x.date === today ? t('dash.today') : i18n.date(x.date)}</span>
        <span class="week-title">${x.label}</span>
        <span class="week-meta"><span class="mono">${x.code}</span>${person(app, x.assigneeId)}</span></a></li>`)}</ul>
      ${week.length > WEEK_MAX ? html`<p class="small muted">${t('dash.weekMore', { n: week.length - WEEK_MAX })}</p>` : ''}`
    : html`<div class="empty-state">${t('pm.calEmpty')}</div>`;
  const weekCard = card({ title: t('dash.week'), icon: 'calendar', actions: html`<a href="#/maintenance?tab=calendar${root ? `&site=${root}` : ''}">${t('pm.tabs.calendar')}</a>`, body: weekBody });

  // ---- Tier 3: work and plants ----
  const recentWos = [...active].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)).slice(0, 6);
  const woHead = html`<div class="stat-row">${stat({ label: t('dash.openWos'), value: n(active.length), href: '#/work-orders?filter=open' })}
    ${stat({ label: t('dash.overdueWos'), value: n(active.filter((w) => isOverdue(w, today)).length), href: '#/work-orders?filter=overdue', tone: active.some((w) => isOverdue(w, today)) ? 'danger' : undefined })}
    ${stat({ label: t('dash.unassignedWos'), value: n(active.filter((w) => w.status === 'open').length), href: '#/work-orders?filter=unassigned' })}
    ${pmRate.due ? stat({ label: t('dash.pmRate'), value: `${n(Math.round(pmRate.rate * 100))}%`, sub: t('dash.pmRateSub', { done: pmRate.onTime, due: pmRate.due }), href: '#/reliability' }) : ''}
    ${cost ? stat({ label: t('dash.cost12'), value: i18n.money(cost.net), href: `#/costs${root ? `?site=${root}` : ''}` }) : ''}</div>`;
  const wosBody = recentWos.length
    ? html`${woHead}<div class="table-wrap"><table class="dt"><thead><tr><th>${t('wo.number')}</th><th>${t('wo.title')}</th><th>${t('wo.assignee')}</th><th>${t('common.status')}</th></tr></thead><tbody>${recentWos.map((w) =>
      html`<tr><td><a class="mono" href="#/work-orders/${w.id}">${w.number}</a><br>${priorityBadge(app, w.priority)}</td><td>${w.title}<br><span class="muted small mono">${repo.get('positions', w.positionId)?.code}</span></td><td>${person(app, w.assigneeId)}</td><td>${woStatusBadge(app, w.status)}</td></tr>`)}</tbody></table></div>`
    : html`${woHead}<div class="empty-state">${t('wo.none')}</div>`;
  const sitesBody = html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.code')}</th><th>${t('common.city')}</th><th class="num">kWp</th><th>${t('dash.inverters')}</th></tr></thead><tbody>${sites.map((s) =>
    html`<tr><td><a class="mono" href="#/sites/${s.id}">${s.code}</a></td><td>${s.city}</td><td class="num">${i18n.num(H.kwp(repo, s.id), { maximumFractionDigits: 0 })}</td><td>${statusBar(app, orderedCounts(app, H.statusCounts(repo, s.id, 'inverter')))}<span class="muted small">${n(H.countByKind(repo, s.id).inverter)}</span></td></tr>`)}</tbody></table></div>`;
  const recent = repo.all('audit').filter((a) => !root || a.siteId === root).sort(byAtDesc).slice(0, 5);

  return html`${onboardingBanner(app)}
  <div class="page-head">
    <div><h1>${t('nav.dashboard')}</h1><div class="sub">${root ? repo.get('positions', root).name : t('dash.company', { name: app.org().name })} · ${i18n.date(today)}</div></div>
    <div class="page-actions"><label class="sr-only" for="dash-site">${t('common.site')}</label>
      <select class="select" id="dash-site" data-change="site"><option value="">${t('dash.allSites')}</option>${sites.map((s) =>
        html`<option value="${s.id}" ${s.id === root ? 'selected' : ''}>${s.code} · ${s.name}</option>`)}</select></div>
  </div>
  ${attention}
  <div class="dash-tier2">${fleet}${weekCard}</div>
  <div class="grid-2">
    ${card({ title: t('dash.recentWos'), icon: 'wrench', actions: html`<a href="#/work-orders">${t('common.viewAll')}</a>`, body: wosBody })}
    ${root ? card({ title: t('dash.recent'), icon: 'activity', actions: html`<a href="#/activity">${t('common.viewAll')}</a>`, body: auditTimeline(app, recent) }) : card({ title: t('dash.bySite'), icon: 'map-pin', body: sitesBody, flush: true })}
  </div>
  ${root ? '' : card({ title: t('dash.recent'), icon: 'activity', actions: html`<a href="#/activity">${t('common.viewAll')}</a>`, body: auditTimeline(app, recent) })}`;
}

export const actions = {
  ...my.actions,
  site(app, el) { siteFilter = el.value; app.renderMain(); },
};
