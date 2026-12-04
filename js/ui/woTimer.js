import { html } from './html.js';
import { icon } from './icons.js';
import { runningTimer, elapsedHours } from '../domain/workbench.js';

// Work timer UI (V2.11): start / stop on a WO; stopping proposes the elapsed hours as labour.
export const canTime = (app, wo) => wo.status === 'in_progress' && app.can('updateWO') && (wo.assigneeId === app.user.id || app.can('assignWO'));

export function timerButton(app, wo, { cls = 'btn' } = {}) {
  if (!canTime(app, wo) && !wo.timers?.[app.user.id]) return '';
  const { t, i18n } = app;
  const on = wo.timers?.[app.user.id];
  return on
    ? html`<button class="${cls} btn-timer-on" type="button" data-action="timerStop" data-id="${wo.id}" aria-label="${t('wb.stopTimer')}">${icon('pause', 16)}${t('wb.stopTimer')} <span class="mono small">${t('wb.since', { time: i18n.dateTime(on).slice(-5) })}</span></button>`
    : html`<button class="${cls}" type="button" data-action="timerStart" data-id="${wo.id}">${icon('clock', 16)}${t('wb.startTimer')}</button>`;
}

// Stop dialog: elapsed hours prefilled and editable; cancelling keeps the timer running.
export async function stopTimer(app, woId) {
  const { t, repo } = app;
  const wo = repo.get('workOrders', woId);
  const started = wo?.timers?.[app.user.id];
  if (!started) return false;
  const hours = elapsedHours(started, app.clock.nowIso());
  const v = await app.form({ title: `${t('wb.stopTimer')} · ${wo.number}`, submitLabel: t('wb.saveHours'),
    body: html`<p class="muted small">${t('wb.stopHelp', { since: app.i18n.dateTime(started) })}</p>`,
    fields: [{ name: 'hours', label: t('wo.hours'), type: 'number', required: true, value: String(hours) }, { name: 'note', label: t('wo.labourNote'), type: 'text' }] });
  if (!v) return false;
  const r = app.run('wo.timerStop', { woId, hours: Number(v.hours), save: true, note: v.note });
  if (r.ok) app.toast(t('wb.hoursSaved', { hours: app.i18n.num(r.result.hours) }));
  return r.ok;
}

export async function startTimer(app, woId) {
  const other = runningTimer(app.repo, app.user.id);
  if (other && other.wo.id !== woId) {
    app.toast(app.t('wb.otherRunning', { number: other.wo.number }));
    if (!(await stopTimer(app, other.wo.id))) return;
  }
  if (app.run('wo.timerStart', { woId }).ok) app.toast(app.t('wb.timerStarted'));
}

export const timerActions = {
  timerStart: (app, el) => startTimer(app, el.dataset.id),
  timerStop: (app, el) => stopTimer(app, el.dataset.id),
};
