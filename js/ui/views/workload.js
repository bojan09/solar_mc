import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { workload } from '../../domain/workload.js';
import { userName } from './common.js';

// V4.4 Owner workload and schedule: technicians x days, conflicts, unassigned work, planned items without an order yet.
export const title = (app) => app.t('wl.title');

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const today = app.clock.todayIso();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(q.from || '') ? q.from : today;
  const n = [7, 14, 28].includes(Number(q.days)) ? Number(q.days) : 14;
  const view = q.view === 'list' ? 'list' : 'grid';
  const w = workload(repo, { from, n, settings: app.settings(), today });
  const ctl = html`<div class="toolbar"><label><span class="sr-only">${t('ov.from')}</span><input class="input" type="date" id="wl-from" data-change="wlFilter" data-key="from" value="${from}"></label>
    <label><span class="sr-only">${t('wl.days')}</span><select class="select" id="wl-days" data-change="wlFilter" data-key="days">${[7, 14, 28].map((d) => html`<option value="${d}" ${d === n ? 'selected' : ''}>${t('wl.nDays', { n: d })}</option>`)}</select></label>
    <nav class="tabs" aria-label="${t('wl.title')}"><a href="#/workload?view=grid&from=${from}&days=${n}" ${view === 'grid' ? 'aria-current="page"' : ''}>${t('wl.calendar')}</a><a href="#/workload?view=list&from=${from}&days=${n}" ${view === 'list' ? 'aria-current="page"' : ''}>${t('wl.list')}</a></nav>
    <span class="grow"></span><label class="inline">${t('wl.capacity')} <input class="input" id="wl-cap" type="number" min="1" max="20" value="${w.cap}" data-change="wlCapacity" style="width:70px"></label></div>`;
  const cell = (d, list) => html`<td class="wl-cell${list.length > w.cap ? ' is-conflict' : ''}${d < today ? ' is-past' : ''}" data-day="${d}">${list.length ? html`<span class="wl-n" title="${list.map((i) => i.number).join(', ')}">${list.length}</span>` : ''}</td>`;
  const grid = card({ title: t('wl.byTech'), icon: 'user', flush: true, body: html`<div class="table-wrap"><table class="dt wl"><thead><tr><th>${t('acad.person')}</th>${w.range.map((d) => html`<th class="num">${d.slice(5)}</th>`)}<th class="num">${t('wl.overdue')}</th></tr></thead>
    <tbody>${w.rows.map((r) => html`<tr data-tech="${r.user.id}"><td><a href="#/employees/${r.user.id}">${r.user.name}</a></td>${w.range.map((d) => cell(d, r.perDay[d]))}<td class="num">${r.overdue.length || ''}</td></tr>`)}</tbody></table></div>` });
  const itemRow = (i) => html`<tr><td><a href="${i.href}">${i.number}</a></td><td>${i.title}</td><td>${i.assigneeId ? userName(app, i.assigneeId) : pill(t('wl.unassigned'), 'warn')}</td><td class="nowrap">${i.due}</td><td>${pill(t(`priority.${i.priority}`), i.priority === 'critical' || i.priority === 'high' ? 'danger' : 'neutral')}</td></tr>`;
  const all = w.rows.flatMap((r) => Object.values(r.perDay).flat()).concat(w.unassigned.filter((i) => i.due >= from)).sort((a, b) => a.due.localeCompare(b.due));
  const list = card({ title: t('wl.list'), icon: 'clipboard-list', flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('sup.number')}</th><th>${t('kb.articleTitle')}</th><th>${t('acad.person')}</th><th>${t('wl.due')}</th><th>${t('wo.priority')}</th></tr></thead><tbody>${all.map(itemRow)}</tbody></table></div>` });
  const conflicts = w.conflicts.length ? html`<p class="notice warn" role="status" data-conflicts>${icon('alert-triangle', 16)} ${t('wl.conflicts', { n: w.conflicts.length, cap: w.cap })}: ${w.conflicts.map((c) => `${c.user.name} ${c.day} (${c.count})`).join('; ')}</p>` : '';
  const un = w.unassigned.length ? card({ title: t('wl.unassigned'), icon: 'alert-triangle', flush: true, body: html`<div class="table-wrap"><table class="dt" data-unassigned><tbody>${w.unassigned.map(itemRow)}</tbody></table></div>` }) : '';
  return html`<div class="page-head"><div><h1>${t('wl.title')}</h1><div class="sub">${t('wl.sub')}</div></div></div>${ctl}${conflicts}${view === 'grid' ? grid : list}${un}
    <p class="muted small">${t('wl.method', { cap: w.cap })} ${w.planned.length ? t('wl.planned', { n: w.planned.length }) : ''}</p>`;
}

export const actions = {
  wlFilter(app, el) {
    const q = new URLSearchParams((location.hash.split('?')[1]) || '');
    if (el.value) q.set(el.dataset.key, el.value); else q.delete(el.dataset.key);
    location.hash = `#/workload?${q.toString()}`;
  },
  wlCapacity(app, el) { const r = app.run('org.setWorkloadCapacity', { capacity: Number(el.value) }); if (r.ok) app.toast(app.t('wl.saved')); },
};
