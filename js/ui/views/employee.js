import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { auditTimeline, notFound, byAtDesc, woTable } from './common.js';
import { inspectionTable } from './inspections.js';
import { employeeFields } from './employees.js';
import { CAPABILITIES, DEFAULT_ROLES, ROLE_IDS, NON_DELEGABLE, can } from '../../domain/permissions.js';
import { ACTIVE } from '../../domain/workorders.js';
import { INS_OPEN } from '../../domain/inspections.js';

export const title = (app, { id }) => app.repo.get('users', id)?.name || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t, i18n } = app;
  const u = repo.get('users', id);
  if (!u) return notFound(app);
  const manage = app.can('manageEmployees');
  const self = u.id === app.user.id;
  const tabs = [['overview', t('common.overview')], ['permissions', t('emp.permissions')], ['work', t('emp.work')], ['activity', t('emp.activity')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const btns = [];
  if (manage) btns.push(html`<button class="btn" type="button" data-action="edit" data-id="${u.id}">${icon('pencil', 16)}${t('common.edit')}</button>`);
  if (manage && !self) btns.push(html`<button class="btn" type="button" data-action="role" data-id="${u.id}">${icon('shield-check', 16)}${t('emp.changeRole')}</button>`);
  if (manage && !self) btns.push(html`<button class="btn ${u.active ? 'btn-danger' : 'btn-primary'}" type="button" data-action="toggleActive" data-id="${u.id}">${icon(u.active ? 'ban' : 'check', 16)}${t(u.active ? 'emp.deactivate' : 'emp.activate')}</button>`);
  const dept = repo.get('departments', u.departmentId);
  const head = html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/employees">${t('nav.employees')}</a>${icon('chevron-right', 12)}<span aria-current="page">${u.name}</span></nav>
  <div class="page-head"><div><h1>${u.name}</h1><div class="sub">${pill(t(`role.${u.role}`), 'info')}${pill(t(u.active ? 'emp.active' : 'emp.inactive'), u.active ? 'ok' : 'neutral')}<span>${[u.jobTitle, dept?.name].filter(Boolean).join(' · ')}</span></div></div>
    <div class="page-actions">${btns}</div></div>${tabsNav(tabs, tab, `#/employees/${u.id}`)}`;
  let body;
  if (tab === 'permissions') body = permissions(app, u);
  else if (tab === 'work') {
    body = html`<h2 class="section-title">${t('emp.openWos')}</h2>${woTable(app, repo.where('workOrders', (w) => w.assigneeId === u.id && ACTIVE.includes(w.status)), `emp-wo-${u.id}`)}
      <h2 class="section-title">${t('emp.openInspections')}</h2>${inspectionTable(app, repo.where('inspections', (i) => i.assigneeId === u.id && INS_OPEN.includes(i.status)), `emp-ins-${u.id}`)}`;
  } else if (tab === 'activity') {
    const entries = repo.all('audit').filter((a) => a.actorId === u.id || (a.entityType === 'user' && a.entityId === u.id)).sort(byAtDesc).slice(0, 200);
    body = card({ title: t('emp.activity'), icon: 'activity', body: auditTimeline(app, entries) });
  } else body = overview(app, u, manage);
  return html`${head}${body}`;
}

function overview(app, u, manage) {
  const { repo, t, i18n } = app;
  const sites = repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const scheds = repo.where('pmSchedules', (s) => s.assigneeId === u.id && s.active);
  const lastLogin = repo.all('audit').filter((a) => a.actorId === u.id && a.summary?.key === 'audit.auth.login').sort(byAtDesc)[0];
  const details = card({ title: t('common.details'), icon: 'user', body: html`<dl class="dl">
    <dt>${t('emp.no')}</dt><dd class="mono">${u.employeeNo || '—'}</dd>
    <dt>${t('emp.email')}</dt><dd>${u.email || '—'}</dd>
    <dt>${t('emp.phone')}</dt><dd>${u.phone || '—'}</dd>
    <dt>${t('emp.department')}</dt><dd>${repo.get('departments', u.departmentId)?.name || '—'}</dd>
    <dt>${t('emp.lastLogin')}</dt><dd>${lastLogin ? i18n.dateTime(lastLogin.at) : '—'}</dd>
    ${u.active ? '' : html`<dt>${t('emp.deactivatedReason')}</dt><dd>${u.deactivatedReason || '—'}${u.deactivatedAt ? html` <span class="muted small">· ${i18n.dateTime(u.deactivatedAt)}</span>` : ''}</dd>`}</dl>` });
  const resp = card({ title: t('emp.responsibilities'), icon: 'map-pin', body: html`<p class="muted small">${t('emp.responsibilitiesHelp')}</p>
    <form data-submit="sites" data-id="${u.id}"><ul class="checklist">${sites.map((s) => html`<li><label><input type="checkbox" name="site" value="${s.id}" ${(u.siteIds || []).includes(s.id) ? 'checked' : ''} ${manage ? '' : 'disabled'}>${s.code} · ${s.name}</label></li>`)}</ul>
    ${manage ? html`<div class="btn-row"><button class="btn btn-sm btn-primary" type="submit">${t('common.save')}</button></div>` : ''}</form>
    <p class="muted small" style="margin-top:var(--sp-3)">${t('emp.defaultTechFor', { n: i18n.num(scheds.length) })}</p>` });
  return html`<div class="grid-2">${details}${resp}</div>`;
}

// Effective permissions: role default, the override (if any) and the result, grouped by module.
function permissions(app, u) {
  const { t } = app;
  const settings = app.settings();
  const roleCaps = (settings.roles || DEFAULT_ROLES)[u.role]?.caps || [];
  const edit = app.can('manageRoles') && u.role !== 'admin';
  const yes = (b) => (b ? html`<span class="badge badge-ok">${icon('check', 12)}${t('common.yes')}</span>` : html`<span class="muted">—</span>`);
  const rows = Object.entries(CAPABILITIES).map(([mod, caps]) => html`<tr class="group"><th colspan="4" scope="colgroup">${t(`perm.modules.${mod}`)}</th></tr>${caps.map((c) => {
    const ov = u.permOverrides?.[c];
    const ctrl = edit && !NON_DELEGABLE.includes(c) ? html`<select class="select select-sm" id="ov-${c}" data-change="override" data-id="${u.id}" data-cap="${c}" aria-label="${t(`perm.caps.${c}`)}">
      <option value="" ${ov === undefined ? 'selected' : ''}>${t('emp.ovRole')}</option><option value="1" ${ov === true ? 'selected' : ''}>${t('emp.ovAllow')}</option><option value="0" ${ov === false ? 'selected' : ''}>${t('emp.ovDeny')}</option></select>`
      : ov === undefined ? html`<span class="muted">—</span>` : pill(t(ov ? 'emp.ovAllow' : 'emp.ovDeny'), ov ? 'ok' : 'danger');
    return html`<tr><td>${t(`perm.caps.${c}`)}</td><td>${u.role === 'admin' ? yes(true) : yes(roleCaps.includes(c))}</td><td>${ctrl}</td><td>${yes(can(u, c, settings))}</td></tr>`;
  })}`);
  return html`<section class="card flush"><div class="card-head"><h2>${icon('shield-check', 18)}${t('emp.permissions')}</h2>${u.role === 'admin' ? pill(t('perm.adminAll'), 'info') : ''}</div>
    <div class="table-wrap"><table class="dt perm"><thead><tr><th>${t('perm.capability')}</th><th>${t('perm.fromRole', { role: t(`role.${u.role}`) })}</th><th>${t('perm.override')}</th><th>${t('perm.effective')}</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

export const actions = {
  async edit(app, el) {
    const u = app.repo.get('users', el.dataset.id);
    const v = await app.form({ title: `${app.t('common.edit')} · ${u.name}`, fields: employeeFields(app, u) });
    if (v && app.run('employee.update', { userId: u.id, changes: { ...v, departmentId: v.departmentId || null } }).ok) app.toast(app.t('emp.saved'));
  },
  async role(app, el) {
    const { t } = app;
    const u = app.repo.get('users', el.dataset.id);
    const v = await app.form({ title: t('emp.changeRole'), body: html`<p class="muted small">${t('emp.roleHelp')}</p>`, fields: [{ name: 'role', label: t('emp.role'), type: 'select', value: u.role, options: ROLE_IDS.map((r) => ({ value: r, label: t(`role.${r}`) })) }] });
    if (v && app.run('employee.setRole', { userId: u.id, role: v.role }).ok) app.toast(t('emp.saved'));
  },
  async toggleActive(app, el) {
    const { t } = app;
    const u = app.repo.get('users', el.dataset.id);
    if (u.active) {
      const v = await app.form({ title: t('emp.deactivate'), danger: true, submitLabel: t('emp.deactivate'), body: html`<p>${t('emp.deactivateHelp', { name: u.name })}</p>`, fields: [{ name: 'reason', label: t('common.reason'), type: 'textarea', required: true }] });
      if (v && app.run('employee.setActive', { userId: u.id, active: false, reason: v.reason }).ok) app.toast(t('emp.deactivated'));
    } else if (app.run('employee.setActive', { userId: u.id, active: true }).ok) app.toast(t('emp.activated'));
  },
  override(app, el) {
    const v = el.value === '' ? null : el.value === '1';
    if (app.run('employee.setOverrides', { userId: el.dataset.id, overrides: { [el.dataset.cap]: v } }).ok) app.toast(app.t('emp.saved'));
  },
  sites(app, form) {
    if (app.run('employee.setResponsibilities', { userId: form.dataset.id, siteIds: new FormData(form).getAll('site') }).ok) app.toast(app.t('emp.saved'));
  },
};
