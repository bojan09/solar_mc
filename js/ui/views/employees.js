import { html } from '../html.js';
import { icon } from '../icons.js';
import { dataTable } from '../components/table.js';
import { tabsNav } from '../components/tabs.js';
import { pill } from '../components/badge.js';
import { userName } from './common.js';
import { ROLE_IDS } from '../../domain/permissions.js';
import { rules } from '../../core/validate.js';

const CHIPS = ['active', 'inactive', 'all'];
let chip = 'active';
let fl = { dept: '', role: '' };

export const title = (app) => app.t('nav.employees');

export function render(app, _, query) {
  const { t } = app;
  const tabs = [['list', t('emp.tabs.list')], ['departments', t('emp.tabs.departments')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'list';
  const btn = app.can('manageEmployees') ? html`<button class="btn btn-primary" type="button" data-action="${tab === 'departments' ? 'newDept' : 'newEmployee'}">${icon('plus', 16)}${t(tab === 'departments' ? 'dept.new' : 'emp.new')}</button>` : '';
  const head = html`<div class="page-head"><div><h1>${t('nav.employees')}</h1><div class="sub">${t('emp.sub')}</div></div><div class="page-actions">${app.can('viewEmployees') ? html`<a class="btn" href="#/roles">${icon('shield-check', 16)}${t('nav.roles')}</a>` : ''}${btn}</div></div>${tabsNav(tabs, tab, '#/employees')}`;
  return html`${head}${tab === 'departments' ? departments(app) : list(app)}`;
}

function list(app) {
  const { repo, t, i18n } = app;
  const all = repo.all('users');
  const match = (c, u) => (c === 'all' ? true : c === 'active' ? u.active : !u.active);
  const depts = repo.all('departments').sort((a, b) => a.name.localeCompare(b.name));
  const rows = all.filter((u) => match(chip, u) && (!fl.dept || u.departmentId === fl.dept) && (!fl.role || u.role === fl.role)).map((u) => ({
    ...u, dept: repo.get('departments', u.departmentId)?.name || '', roleLabel: t(`role.${u.role}`), sites: (u.siteIds || []).map((id) => repo.get('positions', id)?.code).join(', '),
  }));
  const cols = [
    { key: 'name', label: t('common.name'), render: (r) => html`<a href="#/employees/${r.id}">${r.name}</a>` },
    { key: 'employeeNo', label: t('emp.no'), render: (r) => html`<span class="mono">${r.employeeNo || '—'}</span>` },
    { key: 'jobTitle', label: t('emp.jobTitle') },
    { key: 'dept', label: t('emp.department') },
    { key: 'roleLabel', label: t('emp.role') },
    { key: 'sites', label: t('emp.sites') },
    { key: 'active', label: t('common.status'), text: (r) => t(r.active ? 'emp.active' : 'emp.inactive'), render: (r) => pill(t(r.active ? 'emp.active' : 'emp.inactive'), r.active ? 'ok' : 'neutral') },
  ];
  const sel = (key, label, opts) => html`<label><span class="sr-only">${label}</span><select class="select" id="emp-${key}" data-change="filter" data-key="${key}"><option value="">${label}</option>${opts.map(([v, l]) => html`<option value="${v}" ${fl[key] === v ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const toolbar = html`${sel('dept', t('emp.allDepartments'), depts.map((d) => [d.id, d.name]))}${sel('role', t('emp.allRoles'), ROLE_IDS.map((r) => [r, t(`role.${r}`)]))}`;
  return html`<div class="chips" role="group" aria-label="${t('common.status')}">${CHIPS.map((c) => html`<button type="button" data-action="chip" data-chip="${c}" aria-pressed="${c === chip}">${t(`emp.chips.${c}`)}<span class="n">${i18n.num(all.filter((u) => match(c, u)).length)}</span></button>`)}</div>
  <section class="card flush">${dataTable(app, { id: 'employees', columns: cols, rows, toolbar, state: app.tableState('employees', { sort: 'name' }) })}</section>`;
}

function departments(app) {
  const { repo, t } = app;
  const can = app.can('manageEmployees');
  const rows = repo.all('departments').map((d) => ({ ...d, head: d.headId ? userName(app, d.headId) : '—', members: repo.where('users', (u) => u.departmentId === d.id && u.active).length }));
  const cols = [
    { key: 'name', label: t('common.name') },
    { key: 'head', label: t('dept.head') },
    { key: 'members', label: t('dept.members'), num: true },
    { key: 'id', label: '', sortable: false, searchable: false, render: (r) => (can ? html`<button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="editDept" data-id="${r.id}" aria-label="${t('common.edit')}: ${r.name}" title="${t('common.edit')}">${icon('pencil', 14)}</button>` : '') },
  ];
  return html`<section class="card flush">${dataTable(app, { id: 'departments', columns: cols, rows, state: app.tableState('departments', { sort: 'name' }) })}</section>`;
}

export function employeeFields(app, u = {}) {
  const { t, repo } = app;
  return [
    { name: 'name', label: t('common.name'), required: true, value: u.name || '', rules: [rules.minLen(3)] },
    { name: 'email', label: t('emp.email'), type: 'email', required: true, value: u.email || '', rules: [rules.email()] },
    { name: 'phone', label: t('emp.phone'), value: u.phone || '' },
    { name: 'employeeNo', label: t('emp.no'), value: u.employeeNo || '' },
    { name: 'jobTitle', label: t('emp.jobTitle'), value: u.jobTitle || '' },
    { name: 'departmentId', label: t('emp.department'), type: 'select', value: u.departmentId || '', options: [{ value: '', label: '—' }, ...repo.all('departments').map((d) => ({ value: d.id, label: d.name }))] },
  ];
}

async function deptDialog(app, id) {
  const { t, repo } = app;
  const d = id ? repo.get('departments', id) : null;
  const v = await app.form({ title: d ? t('dept.edit') : t('dept.new'), fields: [
    { name: 'name', label: t('common.name'), required: true, value: d?.name || '', rules: [rules.minLen(2)] },
    { name: 'headId', label: t('dept.head'), type: 'select', value: d?.headId || '', options: [{ value: '', label: '—' }, ...repo.where('users', (u) => u.active).map((u) => ({ value: u.id, label: u.name }))] },
  ] });
  if (!v) return;
  const r = d ? app.run('department.update', { departmentId: d.id, changes: { name: v.name, headId: v.headId || null } }) : app.run('department.create', { name: v.name, headId: v.headId || null });
  if (r.ok) app.toast(t('emp.saved'));
}

export const actions = {
  chip(app, el) { chip = el.dataset.chip; app.tableState('employees').page = 1; app.renderMain(); },
  filter(app, el) { fl = { ...fl, [el.dataset.key]: el.value }; app.tableState('employees').page = 1; app.renderMain(); },
  async newEmployee(app) {
    const { t } = app;
    const fields = [...employeeFields(app), { name: 'role', label: t('emp.role'), type: 'select', required: true, value: 'technician', options: ROLE_IDS.map((r) => ({ value: r, label: t(`role.${r}`) })) }];
    const v = await app.form({ title: t('emp.new'), body: html`<p class="muted small">${t('emp.newHelp')}</p>`, fields });
    if (!v) return;
    const r = app.run('employee.create', { ...v, departmentId: v.departmentId || null });
    if (r.ok) { app.toast(t('emp.created')); app.navigate(`#/employees/${r.result.id}`); }
  },
  newDept: (app) => deptDialog(app),
  editDept: (app, el) => deptDialog(app, el.dataset.id),
};
