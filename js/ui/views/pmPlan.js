import { html } from '../html.js';
import { documentsPanel } from './documents.js';
import { person } from '../components/person.js';
import { icon } from '../icons.js';
import { card, kpiTile } from '../components/cards.js';
import { dataTable } from '../components/table.js';
import { pill } from '../components/badge.js';
import { occBadge } from '../components/pmBadges.js';
import { notFound, hrefFor, userName } from './common.js';
import { planTypeBadge, planTarget, occWorkLink, outcomeBadge } from './pmCommon.js';
import { templateDialog, createWork } from './pm.js';
import { intervalText, occOutcome, pmCompliance, planCandidates, openOccurrence, isOccOpen, isOccOverdue } from '../../domain/pm.js';
import { addDays, isoDate } from '../../core/dates.js';

export const title = (app, { id }) => app.repo.get('pmTemplates', id)?.name || app.t('pm.plan');

// One maintenance plan: definition, schedules, completion history and on-time rate (V2.8 decision 8).
export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const tpl = repo.get('pmTemplates', id);
  if (!tpl) return notFound(app);
  const today = app.clock.todayIso();
  const grace = app.settings().pmGraceDays;
  const canCfg = app.can('managePlans');
  const occs = repo.where('pmOccurrences', (o) => o.templateId === tpl.id);
  const scheds = repo.where('pmSchedules', (s) => s.templateId === tpl.id);
  const from = isoDate(addDays(new Date(`${today}T00:00:00Z`), -365));
  const comp = pmCompliance(repo, from, today, grace, (o) => o.templateId === tpl.id);
  const open = occs.filter(isOccOpen), overdue = occs.filter((o) => isOccOverdue(o, today));
  const covered = new Set(scheds.filter((s) => s.active).map((s) => s.positionId));
  const uncovered = tpl.active ? planCandidates(repo, tpl).filter((p) => !covered.has(p.id)) : [];
  const insTpl = tpl.inspectionTemplateId && repo.get('inspectionTemplates', tpl.inspectionTemplateId);

  const actions = html`${canCfg ? html`<button class="btn" type="button" data-action="editPlan" data-id="${tpl.id}">${icon('pencil', 16)}${t('common.edit')}</button>
    <a class="btn btn-primary" href="#/maintenance/apply?template=${tpl.id}">${icon('plus', 16)}${t('pm.apply')}</a>` : ''}`;
  const head = html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/maintenance?tab=templates">${t('pm.tabs.templates')}</a>${icon('chevron-right', 12)}<span aria-current="page">${tpl.name}</span></nav>
  <div class="page-head"><div><h1>${tpl.name}</h1><div class="sub">${planTypeBadge(app, tpl.planType)} ${pill(t(tpl.active ? 'pm.active' : 'pm.inactive'), tpl.active ? 'ok' : 'neutral')} <span>${intervalText(t, tpl.interval ?? null)}</span></div></div><div class="page-actions">${actions}</div></div>`;

  const banner = canCfg && uncovered.length ? html`<div class="banner banner-info" role="status">${icon('info', 16)}<span>${t('pm.uncovered', { n: uncovered.length })}</span>
    <a class="btn btn-sm" href="#/maintenance/apply?template=${tpl.id}&select=new">${t('pm.coverThem')}</a></div>` : '';

  const kpis = html`<section class="kpi-grid" aria-label="${t('pm.kpis')}">
    ${kpiTile({ label: t('pm.compliance'), value: comp.rate === null ? '—' : `${i18n.num(Math.round(comp.rate * 100))} %`, icon: 'circle-check', sub: t('pm.complianceSub', { onTime: i18n.num(comp.onTime), due: i18n.num(comp.due) }) })}
    ${kpiTile({ label: t('pm.openOcc'), value: i18n.num(open.length), icon: 'calendar' })}
    ${kpiTile({ label: t('pm.chips.overdue'), value: i18n.num(overdue.length), icon: 'clock', tone: overdue.length ? 'danger' : undefined })}
    ${kpiTile({ label: t('pm.chips.done'), value: i18n.num(occs.filter((o) => o.status === 'done').length), icon: 'circle-check' })}
  </section>`;

  const details = card({ title: t('common.details'), icon: 'calendar-check', body: html`<dl class="dl">
    <dt>${t('pm.planType')}</dt><dd>${t(`pm.types.${tpl.planType || 'preventive'}`)}</dd>
    <dt>${t('pm.target')}</dt><dd>${planTarget(app, tpl)}</dd>
    <dt>${t('pm.interval')}</dt><dd>${intervalText(t, tpl.interval ?? null)}</dd>
    <dt>${t('pm.estHours')}</dt><dd>${i18n.num(tpl.estHours)} ${t('common.hoursShort')}</dd>
    ${tpl.priority ? html`<dt>${t('wo.priority')}</dt><dd>${t(`priority.${tpl.priority}`)}</dd>` : ''}
    ${tpl.planType === 'inspection' ? html`<dt>${t('pm.insTemplate')}</dt><dd>${insTpl ? html`<a href="#/inspections/templates/${insTpl.id}">${insTpl.name}</a>` : '—'}</dd>` : html`<dt>${t('pm.permit')}</dt><dd>${t(tpl.requiresPermit ? 'common.yes' : 'common.no')}</dd>`}
  </dl>` });
  const checklist = insTpl
    ? card({ title: t('pm.checklist'), icon: 'clipboard-list', body: html`<ol class="tpl-tasks">${insTpl.items.map((x) => html`<li>${x.text}</li>`)}</ol>` })
    : card({ title: t('pm.checklist'), icon: 'list-checks', body: html`<ol class="tpl-tasks">${(tpl.tasks || []).map((x) => html`<li>${x}</li>`)}</ol>` });

  const sRows = scheds.map((s) => {
    const p = repo.get('positions', s.positionId);
    return { ...s, pos: p, code: p?.code || '', site: repo.get('positions', s.siteId)?.code || '', next: openOccurrence(repo, s.id)?.dueDate || '', tech: s.assigneeId ? userName(app, s.assigneeId) : '' };
  });
  const sCols = [
    { key: 'code', label: t('common.position'), render: (r) => html`<a class="mono" href="${hrefFor(r.pos)}">${r.code}</a>` },
    { key: 'site', label: t('common.site') },
    { key: 'anchorDate', label: t('pm.firstDue'), searchable: false, render: (r) => i18n.date(r.anchorDate) },
    { key: 'next', label: t('pm.nextDue'), searchable: false, render: (r) => (r.next ? i18n.date(r.next) : '—') },
    { key: 'tech', label: t('pm.technician'), render: (r) => person(app, r.assigneeId) },
    { key: 'active', label: t('common.status'), text: (r) => t(r.active ? 'pm.active' : 'pm.inactive'), render: (r) => pill(t(r.active ? 'pm.active' : 'pm.inactive'), r.active ? 'ok' : 'neutral') },
  ];

  const canWo = app.can('createWO') && (tpl.planType !== 'inspection' || app.can('assignWO'));
  const hRows = occs.map((o) => {
    const p = repo.get('positions', o.positionId);
    const oc = occOutcome(o, grace);
    return { ...o, pos: p, code: p?.code || '', outcome: oc.outcome, delay: oc.delay, overdue: isOccOverdue(o, today) };
  });
  const hCols = [
    { key: 'dueDate', label: t('pm.due'), searchable: false, render: (r) => html`<span class="nowrap">${i18n.date(r.dueDate)}</span>` },
    { key: 'code', label: t('common.position'), render: (r) => html`<a class="mono" href="${hrefFor(r.pos)}">${r.code}</a>` },
    { key: 'status', label: t('common.status'), text: (r) => t(`pm.status.${r.status}`), render: (r) => html`<span class="nowrap">${occBadge(app, r.status)}${r.overdue ? html` <span class="badge badge-danger">${t('wo.overdue')}</span>` : ''}</span>` },
    { key: 'outcome', label: t('pm.outcome'), text: (r) => t(`pm.outcomes.${r.outcome}`), render: (r) => (r.outcome === 'open' ? '—' : outcomeBadge(app, r.outcome)) },
    { key: 'delay', label: t('pm.delay'), num: true, searchable: false, render: (r) => (r.delay === null ? '—' : t('pm.days', { n: i18n.num(r.delay) })) },
    { key: 'work', label: t('pm.workOrder'), sortable: false, searchable: false, render: (r) => (r.workOrderId || r.inspectionId ? occWorkLink(app, r)
      : isOccOpen(r) && canWo ? html`<button class="btn btn-sm" type="button" data-action="planCreateWork" data-id="${r.id}">${t(tpl.planType === 'inspection' ? 'pm.createIns' : 'pm.createWo')}</button>` : (r.skipReason || '—')) },
  ];

  return html`${head}${banner}${kpis}<div class="grid-2">${details}${checklist}</div>
  ${card({ title: t('pm.tabs.schedules'), icon: 'layers', flush: true, body: dataTable(app, { id: `pm-plan-s-${tpl.id}`, columns: sCols, rows: sRows, state: app.tableState(`pm-plan-s-${tpl.id}`, { sort: 'code' }), empty: t('pm.noSchedules') }) })}
  ${documentsPanel(app, 'plan', tpl.id)}
  ${card({ title: t('pm.history'), icon: 'activity', flush: true, body: dataTable(app, { id: `pm-plan-h-${tpl.id}`, columns: hCols, rows: hRows, state: app.tableState(`pm-plan-h-${tpl.id}`, { sort: 'dueDate', dir: 'desc' }), empty: t('pm.none') }) })}`;
}

export const actions = {
  editPlan: (app, el) => templateDialog(app, el.dataset.id),
  planCreateWork: (app, el) => createWork(app, el.dataset.id),
};
