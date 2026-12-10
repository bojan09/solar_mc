import { html } from '../html.js';
import { currentDocs, docExpiry } from '../../domain/documents.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { statusBadge, statusBar, orderedCounts, statusInfo } from '../components/badge.js';
import { woStatusBadge, priorityBadge } from '../components/woBadges.js';
import { person } from '../components/person.js';

import { calendarItems } from './pmCalendar.js';
import { ACTIVE, isOverdue } from '../../domain/workorders.js';
import { isLowStock, partQty } from '../../domain/inventory.js';
import { isOccOverdue, isOccDueSoon } from '../../domain/pm.js';
import { FAULT_OPEN } from '../../domain/faults.js';
import { warrantyState } from '../../domain/lifecycle.js';
import { addDays, isoDate } from '../../core/dates.js';
import { costOf, presetRange } from '../../domain/costs.js';
import { pmCompliance } from '../../domain/pm.js';
import { isFieldRole } from '../../domain/workbench.js';
import * as my from './my.js';
import { onboardingBanner } from './onboardingBanner.js';
import { lossBetween, stoppedNow } from '../../domain/energyLoss.js';
import { mapBox, stateLegend } from '../plantMap.js';
import { dueSoonCount } from '../../domain/deadlines.js';

let siteFilter = '';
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

// V5.2 estimated production loss this month (money: people who may see costs).
function lossStat(app, siteId) {
  const { t, i18n, repo } = app;
  const s = app.settings(); const nowIso = app.clock.nowIso();
  const month = lossBetween(repo, s, { from: `${app.clock.todayIso().slice(0, 8)}01`, siteId: siteId || '', nowIso });
  const now = stoppedNow(repo, s, { siteId: siteId || '', nowIso });
  return stat({ label: t('loss.dashTitle'), value: i18n.money(month.value), sub: now.kwp ? t('loss.dashSub', { kwp: i18n.num(now.kwp), value: i18n.money(now.valuePerDay) }) : t('loss.allRunning'), href: `#/reliability${siteId ? `?site=${siteId}` : ''}`, tone: now.kwp ? 'warn' : undefined });
}

// V5 dashboard: "what needs attention, and what should I do next?"
// 1. Four summary figures. 2. Action lists (attention, overdue work; this week, approvals, low stock).
// 3. Portfolio context last. Every figure comes from recorded data and links to its records.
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
    { n: repo.where('alarms', (a) => a.status === 'review' && (!root || a.siteId === root)).length, label: t('alm.attn'), icon: 'bell', tone: 'warn', href: '#/alarms?status=review' },
    { n: faults.filter((f) => f.status === 'new').length, label: t('flt.toTriage'), icon: 'alert-triangle', tone: 'warn', href: '#/faults?status=new' },
    { n: active.filter((w) => w.status === 'open').length, label: t('dash.attn.unassigned'), icon: 'user-x', tone: 'warn', href: '#/work-orders?filter=unassigned' },
    { n: active.filter((w) => w.status === 'completed').length, label: t('dash.attn.toVerify'), icon: 'circle-check', tone: 'info', href: '#/work-orders?filter=toVerify' },
    { n: repo.where('approvals', (a) => a.status === 'pending' && inSite(a)).length, label: t('dash.pendingApprovals'), icon: 'clipboard-check', tone: 'info', href: '#/approvals' },
    { n: repo.where('inspections', (i) => i.status === 'submitted' && inSite(i)).length, label: t('dash.toReview'), icon: 'clipboard-list', tone: 'info', href: '#/inspections?filter=review' },
    { n: occs.filter((o) => isOccDueSoon(o, today, lead)).length, label: t('dash.pmDue'), icon: 'calendar-check', tone: 'info', href: '#/maintenance?filter=due' },
    { n: dueSoonCount(repo, app.user, today, root || ''), label: t('dl.attn'), icon: 'calendar-check', tone: 'warn', href: `#/deadlines${root ? `?site=${root}` : ''}` },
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
  const woHead = html`<div class="stat-row">${stat({ label: t('dash.openWos'), value: n(active.length), href: '#/work-orders?filter=open' })}
    ${stat({ label: t('dash.overdueWos'), value: n(active.filter((w) => isOverdue(w, today)).length), href: '#/work-orders?filter=overdue', tone: active.some((w) => isOverdue(w, today)) ? 'danger' : undefined })}
    ${stat({ label: t('dash.unassignedWos'), value: n(active.filter((w) => w.status === 'open').length), href: '#/work-orders?filter=unassigned' })}
    ${pmRate.due ? stat({ label: t('dash.pmRate'), value: `${n(Math.round(pmRate.rate * 100))}%`, sub: t('dash.pmRateSub', { done: pmRate.onTime, due: pmRate.due }), href: '#/reliability' }) : ''}
    ${cost ? stat({ label: t('dash.cost12'), value: i18n.money(cost.net), href: `#/costs${root ? `?site=${root}` : ''}` }) : ''}</div>`;
  // ---- V5: summary strip, action lists, then portfolio context ----
  const overdue = active.filter((w) => isOverdue(w, today)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const notOperational = inv.filter(([k]) => k !== 'operational' && k !== 'empty').reduce((x, [, v]) => x + v, 0);
  const pmOver = occs.filter((o) => isOccOverdue(o, today)).length, pmSoon = occs.filter((o) => isOccDueSoon(o, today, lead)).length;
  const pending = repo.where('approvals', (a) => a.status === 'pending' && inSite(a));
  const summary = html`<section class="dash-summary" aria-label="${t('dash5.summary')}">
    ${stat({ label: t('dash.openWos'), value: n(active.length), sub: overdue.length ? t('dash5.ofOverdue', { n: n(overdue.length) }) : t('dash5.noneOverdue'), href: '#/work-orders?filter=open', tone: overdue.length ? 'danger' : undefined })}
    ${stat({ label: t('dash5.notOperational'), value: n(notOperational), sub: t('dash5.ofInverters', { n: n(counts.inverter) }), href: `#/equipment?type=inverter&status=attention${sq}`, tone: get('not_working') ? 'danger' : notOperational ? 'warn' : undefined })}
    ${stat({ label: t('dash5.pm'), value: n(pmOver), sub: t('dash5.pmSoon', { n: n(pmSoon) }), href: '#/maintenance?filter=overdue', tone: pmOver ? 'warn' : undefined })}
    ${stat({ label: t('dash.pendingApprovals'), value: n(pending.length), sub: t('dash5.awaitingDecision'), href: '#/approvals', tone: pending.length ? 'info' : undefined })}
    ${app.can('viewCosts') ? lossStat(app, root) : ''}</section>`;
  const days = (d) => Math.max(1, Math.round((Date.parse(today) - Date.parse(d)) / 864e5));
  const overdueCard = card({ title: t('dash5.overdueTitle'), icon: 'clock', actions: overdue.length ? html`<a href="#/work-orders?filter=overdue">${t('common.viewAll')} (${n(overdue.length)})</a>` : '',
    body: overdue.length ? html`<ul class="row-list">${overdue.slice(0, 6).map((w) => html`<li><a class="row-link" href="#/work-orders/${w.id}"><span class="mono">${w.number}</span><span class="row-main"><span class="row-title">${w.title}</span><span class="muted small mono">${repo.get('positions', w.positionId)?.code || ''}</span></span><span class="row-meta">${person(app, w.assigneeId)}<span class="badge badge-danger">${t('dash5.daysLate', { n: n(days(w.dueDate)) })}</span></span></a></li>`)}</ul>`
      : html`<div class="attn-clear">${icon('circle-check', 20)}<span>${t('dash5.noOverdue')}</span></div>` });
  const low = repo.all('parts').filter((p) => isLowStock(repo, p) && !p.archived).sort((a, b) => partQty(repo, a.id) - partQty(repo, b.id));
  const lowCard = low.length ? card({ title: t('dash.lowStock'), icon: 'package', actions: html`<a href="#/inventory?filter=low">${t('common.viewAll')} (${n(low.length)})</a>`,
    body: html`<ul class="row-list">${low.slice(0, 5).map((p) => html`<li><a class="row-link" href="#/parts/${p.id}"><span class="row-main"><span class="row-title">${p.name}</span><span class="muted small mono">${p.sku || ''}</span></span><span class="row-meta"><span class="badge badge-warn">${n(partQty(repo, p.id))} / ${n(p.minQty)}</span></span></a></li>`)}</ul>` }) : '';
  const apprCard = pending.length ? card({ title: t('dash.pendingApprovals'), icon: 'clipboard-check', actions: html`<a href="#/approvals">${t('common.viewAll')} (${n(pending.length)})</a>`,
    body: html`<ul class="row-list">${pending.slice(0, 5).map((a) => html`<li><a class="row-link" href="#/approvals"><span class="row-main"><span class="row-title">${t(`approvals.type.${a.type}`)}</span><span class="muted small mono">${repo.get('positions', a.positionId)?.code || ''}</span></span><span class="row-meta muted small">${i18n.date(a.createdAt)}</span></a></li>`)}</ul>` }) : '';
  const portfolio = card({ title: t('dash5.portfolio'), icon: 'layers', body: html`${stats}${statusLinks}<h3 class="sub-h">${t('dash5.maintenanceFigures')}</h3>${woHead}` });

  if (!sites.length) {
    return html`<div class="page-head"><div><h1>${t('nav.dashboard')}</h1><div class="sub">${t('dash.company', { name: app.org().name })}</div></div></div>
    ${card({ title: t('dash5.firstTitle'), icon: 'sun', body: html`<p class="muted">${t('dash5.firstSub')}</p><ol class="first-steps">
      <li><a href="#/sites">${t('dash5.first1')}</a></li><li><a href="#/imports/new">${t('dash5.first2')}</a></li><li><a href="#/employees">${t('dash5.first3')}</a></li></ol>` })}`;
  }
  return html`${onboardingBanner(app)}
  <div class="page-head">
    <div><h1>${t('nav.dashboard')}</h1><div class="sub">${root ? repo.get('positions', root).name : t('dash.company', { name: app.org().name })} · ${i18n.date(today)}</div></div>
    <div class="page-actions"><label class="sr-only" for="dash-site">${t('common.site')}</label>
      <select class="select" id="dash-site" data-change="site"><option value="">${t('dash.allSites')}</option>${sites.map((s) =>
        html`<option value="${s.id}" ${s.id === root ? 'selected' : ''}>${s.code} · ${s.name}</option>`)}</select></div>
  </div>
  ${summary}
  <div class="dash-grid">
    <div class="dash-col">${attention}${overdueCard}</div>
    <div class="dash-col">${weekCard}${apprCard}${lowCard}</div>
  </div>
  ${card({ title: t('map.title'), icon: 'map', actions: html`<a href="#/map">${t('map.openList')}</a>`, body: html`${mapBox(app, { height: 280, id: 'dash-map' })}${stateLegend(app)}` })}
  ${portfolio}`;
}

export const actions = {
  ...my.actions,
  site(app, el) { siteFilter = el.value; app.renderMain(); },
};
