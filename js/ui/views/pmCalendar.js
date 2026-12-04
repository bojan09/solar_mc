import { html } from '../html.js';
import { icon } from '../icons.js';
import { avatar, person } from '../components/person.js';
import { projectDues, occOwner, isOccOpen, PLAN_TYPES } from '../../domain/pm.js';
import { INS_OPEN } from '../../domain/inspections.js';
import { isDone } from '../../domain/workorders.js';
import { childrenOf } from '../../domain/hierarchy.js';
import { addDays, addMonths, isoDate } from '../../core/dates.js';

const KINDS = [...PLAN_TYPES, 'wo'];
const MAX_CELL = 3;
const D = (iso) => new Date(`${iso}T00:00:00Z`);
const qs = (q) => `#/maintenance?${new URLSearchParams(Object.entries({ tab: 'calendar', ...q }).filter(([, v]) => v))}`;

// Everything planned in [from, to]: stored occurrences, projected due dates (≤ 12 months ahead),
// non-plan WOs by planned start / due date and open manual inspections (V2.8 decision 6).
export function calendarItems(app, from, to, f = {}) {
  const { repo } = app;
  const today = app.clock.todayIso();
  const horizon = isoDate(addMonths(D(today), 12));
  const tpls = new Map(repo.all('pmTemplates').map((x) => [x.id, x]));
  const code = (id) => repo.get('positions', id)?.code || '';
  const items = [];
  const lastDue = new Map();
  for (const o of repo.all('pmOccurrences')) {
    if (!lastDue.has(o.scheduleId) || o.dueDate > lastDue.get(o.scheduleId)) lastDue.set(o.scheduleId, o.dueDate);
    if (o.dueDate < from || o.dueDate > to) continue;
    const tpl = tpls.get(o.templateId);
    const status = o.status === 'done' ? 'done' : o.status === 'skipped' ? 'skipped' : isOccOpen(o) && o.dueDate < today ? 'overdue' : 'open';
    const work = o.workOrderId ? `#/work-orders/${o.workOrderId}` : o.inspectionId ? `#/inspections/${o.inspectionId}` : `#/maintenance/plans/${o.templateId}`;
    items.push({ date: o.dueDate, kind: tpl?.planType || 'preventive', label: tpl?.name || '', code: code(o.positionId), href: work, status, assigneeId: occOwner(repo, o), siteId: o.siteId });
  }
  const end = to < horizon ? to : horizon;
  if (end >= from) {
    for (const s of repo.all('pmSchedules')) {
      const tpl = tpls.get(s.templateId);
      for (const d of projectDues(repo, s, tpl, end, lastDue.get(s.id) || '')) {
        if (d < from) continue;
        items.push({ date: d, kind: tpl.planType || 'preventive', label: tpl.name, code: code(s.positionId), href: `#/maintenance/plans/${tpl.id}`, status: 'planned', assigneeId: s.assigneeId || null, siteId: s.siteId });
      }
    }
  }
  for (const w of repo.all('workOrders')) {
    if (w.pmOccurrenceId || w.status === 'cancelled') continue;
    const d = (w.plannedStart || '').slice(0, 10) || w.dueDate;
    if (!d || d < from || d > to || isDone(w)) continue;
    items.push({ date: d, kind: 'wo', label: `${w.number} · ${w.title}`, code: code(w.positionId), href: `#/work-orders/${w.id}`, status: d < today ? 'overdue' : 'open', assigneeId: w.assigneeId, siteId: w.siteId });
  }
  for (const i of repo.all('inspections')) {
    if (i.pmOccurrenceId || !INS_OPEN.includes(i.status) || i.dueDate < from || i.dueDate > to) continue;
    items.push({ date: i.dueDate, kind: 'inspection', label: `${i.number} · ${i.templateName}`, code: code(i.positionId), href: `#/inspections/${i.id}`, status: i.dueDate < today ? 'overdue' : 'open', assigneeId: i.assigneeId, siteId: i.siteId });
  }
  return items
    .filter((x) => (!f.site || x.siteId === f.site) && (!f.tech || x.assigneeId === f.tech) && (!f.type || x.kind === f.type))
    .sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label) || a.code.localeCompare(b.code, undefined, { numeric: true }));
}

const who = (app, x) => (x.assigneeId && app.repo.get('users', x.assigneeId)?.name) || app.t('wo.unassigned');
// Grid item: code + assignee initials (amber mark when unassigned); full text in the tooltip.
const chip = (app, x) => html`<a class="cal-item cal-k-${x.kind} cal-s-${x.status}" href="${x.href}" title="${x.label} · ${x.code} · ${who(app, x)} · ${app.t(`pm.calStatus.${x.status}`)}">
  <span class="cal-text">${x.code || x.label}</span>${x.assigneeId ? avatar(app, x.assigneeId) : html`<span class="cal-unassigned" role="img" aria-label="${app.t('wo.unassigned')}">${icon('user-x', 12)}</span>`}</a>`;
// List row (phone agenda and day detail): job, position, person, state — readable without hovering.
const row = (app, x) => html`<li><a class="cal-row cal-k-${x.kind} cal-s-${x.status}" href="${x.href}">
  <span class="cal-row-title">${x.label}</span>
  <span class="cal-row-meta"><span class="mono">${x.code}</span>${person(app, x.assigneeId)}${x.status === 'overdue' ? html`<span class="badge badge-danger">${icon('clock', 12)}${app.t('pm.calStatus.overdue')}</span>`
    : x.status === 'planned' ? html`<span class="badge badge-neutral">${app.t('pm.calStatus.planned')}</span>` : x.status === 'done' ? html`<span class="badge badge-ok">${app.t('pm.calStatus.done')}</span>` : ''}
    <span class="cal-row-kind">${app.t(`pm.calKinds.${x.kind}`)}</span></span></a></li>`;
const AGENDA_MAX = 5;

export function renderCalendar(app, query) {
  const { t, repo, i18n } = app;
  const today = app.clock.todayIso();
  const month = /^\d{4}-\d{2}$/.test(query.month || '') ? query.month : today.slice(0, 7);
  const first = `${month}-01`;
  const last = isoDate(addDays(addMonths(D(first), 1), -1));
  // "Mine": technicians start on their own items; dispatchers on everything.
  const mine = query.mine ? query.mine === '1' : !app.can('assignWO');
  const f = { site: query.site || '', tech: mine ? app.user.id : query.tech || '', type: KINDS.includes(query.type) ? query.type : '' };
  const items = calendarItems(app, first, last, f);
  const byDay = new Map();
  for (const x of items) { if (!byDay.has(x.date)) byDay.set(x.date, []); byDay.get(x.date).push(x); }
  const keep = { month, site: f.site, tech: mine ? '' : f.tech, type: f.type, mine: mine ? '1' : '0' };
  const prev = isoDate(addMonths(D(first), -1)).slice(0, 7), next = isoDate(addMonths(D(first), 1)).slice(0, 7);
  const names = t('pm.monthNames').split(',');
  const title = `${names[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
  const techs = repo.where('users', (u) => u.active && u.role !== 'viewer').sort((a, b) => a.name.localeCompare(b.name));
  const sel = (name, label, opts, val) => html`<label class="field-inline"><span class="sr-only">${label}</span><select class="select" data-change="calFilter" data-key="${name}" aria-label="${label}">${opts.map(([v, l]) => html`<option value="${v}" ${v === val ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const toolbar = html`<div class="cal-toolbar">
    <div class="cal-nav"><a class="btn btn-sm btn-icon" href="${qs({ ...keep, month: prev })}" aria-label="${t('pm.prevMonth')}">${icon('chevron-left', 16)}</a>
      <h2 class="cal-title">${title}</h2>
      <a class="btn btn-sm btn-icon" href="${qs({ ...keep, month: next })}" aria-label="${t('pm.nextMonth')}">${icon('chevron-right', 16)}</a>
      ${month !== today.slice(0, 7) ? html`<a class="btn btn-sm" href="${qs({ ...keep, month: today.slice(0, 7) })}">${t('pm.thisMonth')}</a>` : ''}</div>
    <div class="cal-filters">
      <a class="btn btn-sm${mine ? ' btn-primary' : ''}" href="${qs({ ...keep, mine: mine ? '0' : '1', day: query.day })}" aria-pressed="${mine}" data-role="mine">${icon('user', 14)}${t('pm.mine')}</a>
      ${sel('site', t('common.site'), [['', t('dash.allSites')], ...childrenOf(repo, null).map((s) => [s.id, s.code])], f.site)}
      ${mine ? '' : sel('tech', t('pm.technician'), [['', t('pm.allTechs')], ...techs.map((u) => [u.id, u.name])], f.tech)}
      ${sel('type', t('pm.planType'), [['', t('pm.allTypes')], ...KINDS.map((k) => [k, t(`pm.calKinds.${k}`)])], f.type)}
    </div></div>`;
  const legend = html`<div class="cal-legend">${KINDS.map((k) => html`<span class="cal-item cal-k-${k}">${t(`pm.calKinds.${k}`)}</span>`)}<span class="cal-item cal-s-planned">${t('pm.calStatus.planned')}</span><span class="cal-item cal-s-overdue">${t('pm.calStatus.overdue')}</span><span class="cal-item cal-s-done">${t('pm.calStatus.done')}</span></div>`;
  // Monday-first grid.
  const lead = (D(first).getUTCDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(html`<div class="cal-cell cal-pad" aria-hidden="true"></div>`);
  for (let d = first; d <= last; d = isoDate(addDays(D(d), 1))) {
    const list = byDay.get(d) || [];
    const dayHref = qs({ ...keep, day: d });
    cells.push(html`<div class="cal-cell${d === today ? ' cal-today' : ''}${d === query.day ? ' cal-sel' : ''}">
      <a class="cal-day" href="${dayHref}" aria-label="${i18n.date(d)}: ${t('pm.nItems', { n: list.length })}">${Number(d.slice(8))}</a>
      ${list.slice(0, MAX_CELL).map((x) => chip(app, x))}
      ${list.length > MAX_CELL ? html`<a class="cal-more" href="${dayHref}">+${list.length - MAX_CELL}</a>` : ''}</div>`);
  }
  const wd = t('pm.weekdays').split(',');
  const grid = html`<div class="cal-grid" role="grid" aria-label="${title}">${wd.map((w) => html`<div class="cal-wd" role="columnheader">${w}</div>`)}${cells}</div>`;
  // Phone: a day list of readable rows instead of the grid.
  const agenda = html`<div class="cal-agenda">${[...byDay.entries()].map(([d, list]) => html`<section class="cal-agenda-day${d === today ? ' cal-today-day' : ''}">
    <h3><a href="${qs({ ...keep, day: d })}">${i18n.date(d)}</a><span class="n">${t('pm.nItems', { n: list.length })}</span></h3>
    <ul class="cal-rows">${list.slice(0, AGENDA_MAX).map((x) => row(app, x))}</ul>
    ${list.length > AGENDA_MAX ? html`<a class="btn btn-sm btn-block" href="${qs({ ...keep, day: d })}#cal-day">${t('pm.showAll', { n: list.length })}</a>` : ''}</section>`)}
    ${byDay.size ? '' : html`<div class="empty-state">${t('pm.calEmpty')}</div>`}</div>`;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(query.day || '') ? query.day : null;
  const dayList = day ? dayDetail(app, day, day.slice(0, 7) === month ? byDay.get(day) || [] : calendarItems(app, day, day, f), keep) : '';
  return html`<section class="card">${toolbar}${legend}${grid}${agenda}</section>${dayList}`;
}

function dayDetail(app, day, list, keep) {
  const { t, i18n } = app;
  return html`<section class="card" id="cal-day" aria-live="polite"><div class="card-head"><h2>${icon('calendar', 18)}${i18n.date(day)} · ${t('pm.nItems', { n: list.length })}</h2><a class="btn btn-sm btn-ghost" href="${qs(keep)}">${t('pm.closeDay')}</a></div>
    ${list.length ? html`<ul class="cal-rows">${list.map((x) => row(app, x))}</ul>` : html`<div class="empty-state">${t('pm.calDayEmpty')}</div>`}</section>`;
}

export const calendarActions = {
  calFilter(app, el) {
    const q = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
    q[el.dataset.key] = el.value;
    if (el.dataset.key === 'tech' && el.value) q.mine = '0';
    delete q.day;
    app.navigate(qs({ ...q, tab: 'calendar' }));
  },
};

