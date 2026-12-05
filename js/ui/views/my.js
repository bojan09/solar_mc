import { onboardingBanner } from './onboardingBanner.js';
import { html } from '../html.js';
import { icon } from '../icons.js';
import { woStatusBadge, priorityBadge } from '../components/woBadges.js';
import { insStatusBadge, occBadge } from '../components/pmBadges.js';
import { pill } from '../components/badge.js';
import { myWork, GROUPS } from '../../domain/workbench.js';
import { isOverdue } from '../../domain/workorders.js';
import { inspectionSummary } from '../../domain/inspections.js';
import { timerButton } from '../woTimer.js';
import { actions as woActions } from './wo.js';

// V2.11 technician workbench: my assigned work, grouped for the day; the current job on top.
export const title = (app) => app.t('nav.myWork');

const code = (app, id) => app.repo.get('positions', id)?.code || '';

function currentCard(app, x) {
  const { t, repo, i18n } = app;
  if (x.kind === 'inspection') {
    const i = x.record, s = inspectionSummary(i);
    return html`<article class="job-card job-ins"><div class="job-head"><span class="mono">${i.number}</span>${insStatusBadge(app, i.status)}</div>
      <h3 class="job-title">${i.templateName}</h3><div class="job-meta">${icon('map-pin', 14)}<span class="mono">${code(app, i.positionId)}</span><span>${t('wb.answered', { n: s.answered, total: s.total })}</span></div>
      <div class="job-actions"><a class="btn btn-primary btn-lg" href="#/inspections/${i.id}">${icon('clipboard-list', 18)}${t('wb.continue')}</a></div></article>`;
  }
  const w = x.record;
  const eq = w.equipmentId && repo.get('equipment', w.equipmentId);
  const labour = repo.where('costLines', (c) => c.workOrderId === w.id && c.kind === 'labour').reduce((h, c) => h + (c.hours || 0), 0);
  const tasks = w.tasks || [];
  return html`<article class="job-card${w.timers?.[app.user.id] ? ' job-timing' : ''}"><div class="job-head"><span class="mono">${w.number}</span>${priorityBadge(app, w.priority)}${woStatusBadge(app, w.status)}</div>
    <h3 class="job-title">${w.title}</h3>
    <div class="job-meta">${icon('map-pin', 14)}<span class="mono">${code(app, w.positionId)}</span>${eq ? html`<span class="mono">${eq.assetCode || eq.serial}</span>` : ''}
      <span>${t('wb.logged', { hours: i18n.num(labour) })}</span>${tasks.length ? html`<span>${t('wb.tasksDone', { n: tasks.filter((k) => k.done).length, total: tasks.length })}</span>` : ''}</div>
    <div class="job-actions">
      <a class="btn btn-primary btn-lg" href="#/work-orders/${w.id}">${icon('wrench', 18)}${t('wb.continue')}</a>
      ${timerButton(app, w, { cls: 'btn btn-lg' })}
      ${app.can('woAttachments') ? html`<label class="btn btn-lg file-btn">${icon('camera', 18)}${t('wo.addPhoto')}<input type="file" accept="image/*" capture="environment" data-change="photo" data-id="${w.id}" hidden></label>` : ''}
      <button class="btn btn-lg" type="button" data-action="addLabour" data-id="${w.id}">${icon('clock', 18)}${t('wb.logTime')}</button>
      <button class="btn btn-lg" type="button" data-action="issuePart" data-id="${w.id}">${icon('package', 18)}${t('wb.usePart')}</button>
      ${app.can('completeWO') ? html`<button class="btn btn-lg" type="button" data-action="complete" data-id="${w.id}">${icon('check', 18)}${t('wo.actions.complete')}</button>` : ''}
    </div></article>`;
}

function row(app, x) {
  const { t, repo, i18n } = app;
  const today = app.clock.todayIso();
  const date = x.date ? (x.date === today ? t('dash.today') : i18n.date(x.date)) : '—';
  if (x.kind === 'wo') {
    const w = x.record;
    const next = w.status === 'assigned' ? html`<button class="btn btn-sm btn-primary" type="button" data-action="accept" data-id="${w.id}">${t('wo.actions.accept')}</button>`
      : w.status === 'accepted' ? html`<button class="btn btn-sm btn-primary" type="button" data-action="start" data-id="${w.id}">${t('wo.actions.start')}</button>` : '';
    return html`<li class="job-row"><a class="job-row-main" href="#/work-orders/${w.id}"><span class="job-row-title">${w.title}</span>
      <span class="job-row-meta"><span class="mono">${w.number}</span><span class="mono">${code(app, w.positionId)}</span><span>${date}</span>${priorityBadge(app, w.priority)}${woStatusBadge(app, w.status)}${isOverdue(w, today) ? pill(t('wo.overdue'), 'danger') : ''}${w.waitReason ? html`<span class="muted small">${w.waitReason}</span>` : ''}</span></a>${next ? html`<div class="job-row-act">${next}</div>` : ''}</li>`;
  }
  if (x.kind === 'inspection') {
    const i = x.record;
    return html`<li class="job-row job-k-ins"><a class="job-row-main" href="#/inspections/${i.id}"><span class="job-row-title">${i.templateName}</span>
      <span class="job-row-meta"><span class="mono">${i.number}</span><span class="mono">${code(app, i.positionId)}</span><span>${date}</span>${insStatusBadge(app, i.status)}</span></a></li>`;
  }
  const o = x.record;
  const tpl = repo.get('pmTemplates', o.templateId);
  return html`<li class="job-row job-k-pm"><a class="job-row-main" href="#/maintenance/plans/${o.templateId}"><span class="job-row-title">${tpl?.name || ''}</span>
    <span class="job-row-meta"><span class="mono">${code(app, o.positionId)}</span><span>${date}</span>${occBadge(app, o.status)}<span class="muted small">${t('wb.planned')}</span></span></a></li>`;
}

export function render(app) {
  const { t, i18n } = app;
  const today = app.clock.todayIso();
  const g = myWork(app.repo, app.user.id, today);
  const open = GROUPS.reduce((n, k) => n + (k === 'later' ? 0 : g[k].length), 0);
  const first = app.user.name.split(/\s+/)[0];
  const section = (k) => (g[k].length ? html`<section class="job-group job-g-${k}" aria-labelledby="g-${k}"><h2 id="g-${k}">${t(`wb.groups.${k}`)}<span class="n">${i18n.num(g[k].length)}</span></h2>
    <ul class="job-rows">${g[k].map((x) => row(app, x))}</ul></section>` : '');
  return html`${onboardingBanner(app)}<div class="page-head wb-head"><div><h1>${t('wb.hello', { name: first })}</h1><div class="sub">${i18n.date(today)} · ${t('wb.openN', { n: open })}</div></div>
    <div class="page-actions"><a class="btn btn-lg" href="#/scan">${icon('qr-code', 18)}${t('wb.scan')}</a>${app.can('reportFault') ? html`<a class="btn btn-lg" href="#/faults/new">${icon('plus-circle', 18)}${t('nav.report')}</a>` : ''}</div></div>
  ${g.inProgress.length ? html`<section class="job-current" aria-labelledby="g-cur"><h2 id="g-cur">${t('wb.groups.inProgress')}</h2>${g.inProgress.map((x) => currentCard(app, x))}</section>` : ''}
  ${['overdue', 'today', 'week', 'waiting'].map(section)}
  ${open === 0 ? html`<div class="empty-state">${icon('circle-check', 20)} ${t('wb.nothing')}</div>` : ''}
  ${g.later.length ? html`<p class="muted"><a href="#/work-orders?filter=mine">${t('wb.later', { n: g.later.length })}</a></p>` : ''}`;
}

export const actions = {
  accept: woActions.accept,
  start: woActions.start,
  addLabour: woActions.addLabour,
  issuePart: woActions.issuePart,
  complete: woActions.complete,
  photo: woActions.photo,
  timerStart: woActions.timerStart,
  timerStop: woActions.timerStop,
};
