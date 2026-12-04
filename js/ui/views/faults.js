import { html } from '../html.js';
import { icon } from '../icons.js';
import { SEVERITIES, FAULT_OPEN } from '../../domain/faults.js';
import { FAULT_CATEGORIES, isActive } from '../../domain/workorders.js';
import { severityBadge, faultStatusBadge } from './faultCommon.js';
import { userName } from './common.js';

export const title = (app) => app.t('nav.faults');
const CHIPS = ['new', 'triaged', 'wo_created', 'resolved', 'dismissed', 'all'];
const PAGE = 50;
const selected = new Set();
let page = 1;

const curQuery = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
const go = (app, q) => app.navigate(`#/faults?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`);

function rowsFor(app, q) {
  return app.repo.all('faults').filter((f) => (q.status === 'all' || f.status === q.status) && (!q.sev || f.severity === q.sev) && (!q.cat || f.category === q.cat) && (!q.site || f.siteId === q.site))
    .sort((a, b) => (FAULT_OPEN.includes(a.status) ? SEVERITIES.indexOf(b.severity) - SEVERITIES.indexOf(a.severity) : 0) || b.createdAt.localeCompare(a.createdAt));
}

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const q = { status: CHIPS.includes(query.status) ? query.status : 'new', sev: query.sev || '', cat: query.cat || '', site: query.site || '' };
  const all = repo.all('faults');
  const rows = rowsFor(app, q);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  if (page > pages) page = pages;
  const view = rows.slice((page - 1) * PAGE, page * PAGE);
  const sites = repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const canWo = app.can('createWO');
  const sel = [...selected].map((id) => repo.get('faults', id)).filter((f) => f && FAULT_OPEN.includes(f.status));
  const sameSite = new Set(sel.map((f) => f.siteId)).size <= 1;
  const select = (k, opts, allLabel) => html`<select class="select" id="fq-${k}" data-change="fqFilter" data-k="${k}" aria-label="${allLabel}"><option value="">${allLabel}</option>${opts.map(([v, l]) => html`<option value="${v}" ${v === q[k] ? 'selected' : ''}>${l}</option>`)}</select>`;
  const table = rows.length ? html`<div class="table-wrap"><table class="dt" id="faults"><thead><tr>${canWo ? html`<th><span class="sr-only">${t('flt.select')}</span></th>` : ''}<th>${t('flt.number')}</th><th>${t('flt.titleLabel')}</th><th>${t('common.position')}</th><th>${t('flt.severity')}</th><th>${t('wo.faultCategory')}</th><th>${t('common.status')}</th><th>${t('flt.reported')}</th><th>${t('wo.workOrders')}</th></tr></thead><tbody>
    ${view.map((f) => { const p = repo.get('positions', f.positionId); const wo = f.woId && repo.get('workOrders', f.woId); return html`<tr>
      ${canWo ? html`<td>${FAULT_OPEN.includes(f.status) ? html`<label class="check"><input type="checkbox" data-change="fqSel" data-id="${f.id}" ${selected.has(f.id) ? 'checked' : ''}><span class="sr-only">${f.number}</span></label>` : ''}</td>` : ''}
      <td><a class="mono nowrap" href="#/faults/${f.id}">${f.number}</a></td><td>${f.title}</td><td class="mono small">${p?.code || ''}</td><td>${severityBadge(app, f.severity)}</td><td>${t(`wo.categories.${f.category}`)}</td>
      <td>${faultStatusBadge(app, f.status)}</td><td class="nowrap small">${i18n.date(f.createdAt)}<br><span class="muted">${userName(app, f.createdBy)}</span></td><td>${wo ? html`<a class="mono" href="#/work-orders/${wo.id}">${wo.number}</a>` : '—'}</td></tr>`; })}</tbody></table></div>
    ${pages > 1 ? html`<div class="btn-row pager"><button class="btn btn-sm" type="button" data-action="fqPage" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${icon('chevron-left', 14)}</button><span class="muted small">${t('imp.page', { p: page, n: pages })}</span><button class="btn btn-sm" type="button" data-action="fqPage" data-p="${page + 1}" ${page >= pages ? 'disabled' : ''}>${icon('chevron-right', 14)}</button></div>` : ''}`
    : html`<div class="empty-state">${t('flt.none')}</div>`;
  const bar = canWo && sel.length ? html`<div class="card imp-confirm"><div><strong>${t('flt.selectedN', { n: sel.length })}</strong>${sameSite ? '' : html`<div class="err small">${t('err.cross_site')}</div>`}</div>
    <div class="btn-row"><button class="btn" type="button" data-action="fqClear">${t('qr.clear')}</button><button class="btn" type="button" data-action="fqLink" ${sameSite ? '' : 'disabled'}>${icon('wrench', 16)}${t('flt.linkWo')}</button>
    <button class="btn btn-primary" type="button" data-action="fqCreateWo" ${sameSite ? '' : 'disabled'}>${icon('plus', 16)}${t('flt.createWo')}</button></div></div>` : '';
  return html`<div class="page-head"><div><h1>${t('nav.faults')}</h1><div class="sub">${t('flt.sub')}</div></div>
    <div class="page-actions">${app.can('reportFault') ? html`<a class="btn btn-primary" href="#/faults/new">${icon('alert-triangle', 16)}${t('flt.report')}</a>` : ''}</div></div>
  <div class="chips" role="group" aria-label="${t('common.status')}">${CHIPS.map((c) => html`<button type="button" data-action="fqChip" data-chip="${c}" aria-pressed="${c === q.status}">${t(`flt.chips.${c}`)}<span class="n">${i18n.num(c === 'all' ? all.length : all.filter((f) => f.status === c).length)}</span></button>`)}</div>
  <div class="wo-filters">${select('sev', SEVERITIES.map((s) => [s, t(`flt.sev.${s}`)]), t('flt.allSeverities'))}${select('cat', FAULT_CATEGORIES.map((c) => [c, t(`wo.categories.${c}`)]), t('wo.allCategories'))}${select('site', sites.map((s) => [s.id, `${s.code} · ${s.name}`]), t('dash.allSites'))}</div>
  <section class="card flush">${table}</section>${bar}`;
}

export async function createWoFor(app, ids) {
  const { t, repo } = app;
  const fields = [{ name: 'title', label: t('wo.title'), value: ids.length === 1 ? repo.get('faults', ids[0]).title : '' }];
  if (app.can('assignWO')) fields.push({ name: 'assigneeId', label: t('wo.assignee'), type: 'select', placeholder: t('wo.unassigned'), options: repo.where('users', (u) => u.active).map((u) => ({ value: u.id, label: u.name })) });
  const v = await app.form({ title: t('flt.createWo'), body: html`<p class="muted small">${t('flt.createWoHelp', { n: ids.length })}</p>`, fields, submitLabel: t('flt.createWo') });
  if (!v) return null;
  const r = app.run('fault.createWo', { faultIds: ids, title: v.title, assigneeId: v.assigneeId || undefined });
  if (!r.ok) return null;
  app.toast(t('wo.created', { number: r.result.number }));
  return r.result;
}
export async function linkWoFor(app, ids) {
  const { t, repo } = app;
  const siteId = repo.get('faults', ids[0]).siteId;
  const wos = repo.where('workOrders', (w) => isActive(w) && w.siteId === siteId).sort((a, b) => b.number.localeCompare(a.number));
  if (!wos.length) { app.toast(t('flt.noActiveWo'), 'err'); return null; }
  const v = await app.form({ title: t('flt.linkWo'), fields: [{ name: 'woId', label: t('wo.workOrders'), type: 'select', required: true, options: wos.map((w) => ({ value: w.id, label: `${w.number} · ${w.title}` })) }] });
  if (!v) return null;
  const r = app.run('fault.linkWo', { faultIds: ids, woId: v.woId });
  if (r.ok) app.toast(t('wo.saved'));
  return r.ok ? v.woId : null;
}

export const actions = {
  fqChip(app, el) { page = 1; go(app, { ...curQuery(), status: el.dataset.chip }); },
  fqFilter(app, el) { page = 1; go(app, { ...curQuery(), [el.dataset.k]: el.value }); },
  fqPage(app, el) { page = Math.max(1, Number(el.dataset.p)); app.renderMain(); },
  fqSel(app, el) { if (el.checked) selected.add(el.dataset.id); else selected.delete(el.dataset.id); app.renderMain(); },
  fqClear(app) { selected.clear(); app.renderMain(); },
  async fqCreateWo(app) { const r = await createWoFor(app, [...selected]); if (r) { selected.clear(); app.navigate(`#/work-orders/${r.id}`); } },
  async fqLink(app) { const r = await linkWoFor(app, [...selected]); if (r) { selected.clear(); app.renderMain(); } },
};
