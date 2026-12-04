import { html } from '../html.js';
import { person } from '../components/person.js';
import { icon } from '../icons.js';
import { dataTable } from '../components/table.js';
import { tabsNav } from '../components/tabs.js';
import { pill } from '../components/badge.js';
import { insStatusBadge } from '../components/pmBadges.js';
import { hrefFor, userName } from './common.js';
import { INS_OPEN, INS_TARGET_KINDS, isInsOverdue, inspectionSummary } from '../../domain/inspections.js';
import { addDays, isoDate } from '../../core/dates.js';

const CHIPS = ['mine', 'open', 'overdue', 'review', 'reviewed', 'all'];
let chip = 'open';
let lastQuery = null;

export const title = (app) => app.t('nav.inspections');

export function inspectionRows(app, list) {
  const { repo } = app;
  const today = app.clock.todayIso();
  return list.map((i) => {
    const p = repo.get('positions', i.positionId);
    return { ...i, code: p?.code || '', pos: p, site: repo.get('positions', i.siteId)?.code || '', assignee: userName(app, i.assigneeId), overdue: isInsOverdue(i, today), sum: inspectionSummary(i) };
  });
}

export function inspectionColumns(app) {
  const { t, i18n } = app;
  return [
    { key: 'number', label: t('ins.number'), render: (r) => html`<a class="mono" href="#/inspections/${r.id}">${r.number}</a>` },
    { key: 'templateName', label: t('ins.template') },
    { key: 'code', label: t('common.position'), render: (r) => html`<a class="mono" href="${hrefFor(r.pos)}">${r.code}</a>` },
    { key: 'assignee', label: t('wo.assignee'), render: (r) => person(app, r.assigneeId) },
    { key: 'dueDate', label: t('wo.due'), searchable: false, render: (r) => html`<span class="nowrap">${i18n.date(r.dueDate)}</span>` },
    { key: 'status', label: t('common.status'), text: (r) => t(`ins.status.${r.status}`), render: (r) => html`<span class="nowrap">${insStatusBadge(app, r.status)}${r.overdue ? html` <span class="badge badge-danger">${t('wo.overdue')}</span>` : ''}</span>` },
    { key: 'result', label: t('ins.result'), searchable: false, sortValue: (r) => r.sum.fail, render: (r) => (r.sum.answered
      ? html`<span class="nowrap">${r.sum.fail ? pill(t('ins.failCount', { n: r.sum.fail }), 'danger') : pill(t('ins.allPass'), 'ok')} <span class="muted small">${r.sum.answered}/${r.sum.total}</span></span>` : '—') },
  ];
}

export const inspectionTable = (app, list, id) => html`<section class="card flush">${dataTable(app, { id, columns: inspectionColumns(app), rows: inspectionRows(app, list), state: app.tableState(id, { sort: 'number', dir: 'desc', pageSize: 15 }), empty: app.t('ins.none') })}</section>`;

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const tabs = [['list', t('ins.tabs.list')], ['templates', t('ins.tabs.templates')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'list';
  const qk = JSON.stringify(query);
  if (qk !== lastQuery) { lastQuery = qk; if (CHIPS.includes(query.filter)) chip = query.filter; app.tableState('ins-list', { sort: 'number', dir: 'desc', pageSize: 15 }).page = 1; }
  const btn = app.can('assignWO') ? html`<button class="btn btn-primary" type="button" data-action="newInspection">${icon('plus', 16)}${t('ins.new')}</button>` : '';
  const head = html`<div class="page-head"><div><h1>${t('nav.inspections')}</h1><div class="sub">${t('ins.sub')}</div></div><div class="page-actions">${btn}</div></div>${tabsNav(tabs, tab, '#/inspections')}`;
  if (tab === 'templates') return html`${head}${templates(app)}`;
  const today = app.clock.todayIso();
  const me = app.user.id;
  const F = {
    mine: (i) => INS_OPEN.includes(i.status) && i.assigneeId === me,
    open: (i) => INS_OPEN.includes(i.status),
    overdue: (i) => isInsOverdue(i, today),
    review: (i) => i.status === 'submitted',
    reviewed: (i) => i.status === 'reviewed',
    all: () => true,
  };
  const all = repo.all('inspections');
  return html`${head}<div class="chips" role="group" aria-label="${t('common.status')}">${CHIPS.map((c) =>
    html`<button type="button" data-action="chip" data-chip="${c}" aria-pressed="${c === chip}">${t(`ins.chips.${c}`)}<span class="n">${i18n.num(all.filter(F[c]).length)}</span></button>`)}</div>
  ${inspectionTable(app, all.filter(F[chip]), 'ins-list')}`;
}

function templates(app) {
  const { repo, t } = app;
  const rows = repo.all('inspectionTemplates').map((x) => ({ ...x, typeLabel: t(`ins.kinds.${x.kind || 'preventive'}`), kindLabel: t(`kind.${x.targetKind}`), itemCount: x.items.length, used: repo.where('inspections', (i) => i.templateId === x.id).length }));
  const cols = [
    { key: 'name', label: t('common.name'), render: (r) => html`<a href="#/inspections/templates/${r.id}">${r.name}</a>` },
    { key: 'typeLabel', label: t('ins.kindLabel') },
    { key: 'kindLabel', label: t('ins.targetKind') },
    { key: 'itemCount', label: t('ins.items'), num: true },
    { key: 'used', label: t('nav.inspections'), num: true },
    { key: 'active', label: t('common.status'), text: (r) => t(r.active ? 'pm.active' : 'pm.inactive'), render: (r) => pill(t(r.active ? 'pm.active' : 'pm.inactive'), r.active ? 'ok' : 'neutral') },
  ];
  const toolbar = app.can('managePlans') ? html`<button class="btn btn-primary" type="button" data-action="newTemplate">${icon('plus', 16)}${t('ins.newTemplate')}</button>` : '';
  return html`<section class="card flush">${dataTable(app, { id: 'ins-templates', columns: cols, rows, toolbar, state: app.tableState('ins-templates', { sort: 'name' }) })}</section>`;
}

// Two steps: the template decides which positions are valid targets.
export async function newInspectionDialog(app, positionId = null) {
  const { t, repo } = app;
  const pos = positionId ? repo.get('positions', positionId) : null;
  const tpls = repo.where('inspectionTemplates', (x) => x.active && x.items.length && (!pos || x.targetKind === pos.kind)).sort((a, b) => a.name.localeCompare(b.name));
  if (!tpls.length) { app.toast(t('ins.noTemplateFor'), 'err'); return; }
  const v1 = await app.form({ title: t('ins.new'), submitLabel: t('ins.continue'), fields: [{ name: 'templateId', label: t('ins.template'), type: 'select', required: true, placeholder: t('common.choose'),
    options: tpls.map((x) => ({ value: x.id, label: `${x.name} · ${t(`kind.${x.targetKind}`)}` })) }] });
  if (!v1) return;
  const tpl = repo.get('inspectionTemplates', v1.templateId);
  const targets = pos ? [pos] : repo.where('positions', (p) => p.kind === tpl.targetKind && !p.decommissioned).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const v2 = await app.form({ title: `${t('ins.new')} · ${tpl.name}`, submitLabel: t('ins.create'), fields: [
    { name: 'positionId', label: t('common.position'), type: 'select', required: true, value: pos?.id || '', placeholder: t('common.choose'), options: targets.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` })) },
    { name: 'assigneeId', label: t('wo.assignee'), type: 'select', required: true, placeholder: t('common.choose'), options: repo.where('users', (u) => u.active).map((u) => ({ value: u.id, label: u.name })) },
    { name: 'dueDate', label: t('wo.due'), type: 'date', required: true, value: isoDate(addDays(app.clock.today(), 7)) },
  ] });
  if (!v2) return;
  const r = app.run('inspection.create', { templateId: tpl.id, ...v2 });
  if (r.ok) { app.toast(t('ins.created', { number: r.result.number })); app.navigate(`#/inspections/${r.result.id}`); }
}

export const actions = {
  chip(app, el) { chip = el.dataset.chip; app.tableState('ins-list').page = 1; app.renderMain(); },
  newInspection: (app) => newInspectionDialog(app),
  async newTemplate(app) {
    const { t } = app;
    const v = await app.form({ title: t('ins.newTemplate'), fields: [
      { name: 'name', label: t('common.name'), required: true },
      { name: 'targetKind', label: t('ins.targetKind'), type: 'select', required: true, value: 'inverter', options: INS_TARGET_KINDS.map((k) => ({ value: k, label: t(`kind.${k}`) })) },
    ] });
    if (!v) return;
    const r = app.run('insTemplate.create', v);
    if (r.ok) app.navigate(`#/inspections/templates/${r.result.id}`);
  },
};
