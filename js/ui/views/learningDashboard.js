import { html } from '../html.js';
import { icon } from '../icons.js';
import { card, kpiTile } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { dataTable } from '../components/table.js';
import { learningRows, summary, pathBreakdown, lessonStats, exportRows, EXPORT_COLUMNS, FILTER_STATES } from '../../domain/learning.js';
import { buildXlsx } from '../../core/xlsxWrite.js';
import { deliver, deliverCsv, fileStamp } from '../exportFile.js';
import { lessonTitle, L, bar } from './academy.js';

// V3.12 learning dashboard (learning visibility only: status, progress, dates, certificates; no scores or rankings).
const TONE = { not_started: 'neutral', in_progress: 'info', completed: 'ok' };
const filtersOf = (q) => ({ role: q.role || '', pathKey: q.path || '', status: FILTER_STATES.includes(q.status) ? q.status : '', departmentId: q.dept || '' });

export function progressTab(app, q = {}) {
  const { t, repo, i18n } = app;
  const f = filtersOf(q);
  const today = app.clock.todayIso();
  const rows = learningRows(repo, { ...f, today });
  const all = learningRows(repo, { today });
  const sum = summary(repo, rows);
  const sel = (key, label, opts, cur) => html`<label><span class="sr-only">${label}</span><select class="select" id="lf-${key}" data-change="learnFilter" data-key="${key}"><option value="">${label}</option>${opts.map(([v, l]) => html`<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const toolbar = html`${sel('role', t('onb.role'), ['technician', 'viewer', 'admin'].map((r) => [r, t(`role.${r}`)]), f.role)}${sel('path', t('acad.path'), repo.all('lrnPaths').filter((p) => p.active).sort((a, b) => a.order - b.order).map((p) => [p.key, L(app, p.title)]), f.pathKey)}${sel('status', t('kb.statusCol'), FILTER_STATES.map((s) => [s, t(`learn.state.${s}`)]), f.status)}${sel('dept', t('learn.department'), repo.all('departments').map((d) => [d.id, d.name]), f.departmentId)}`;
  const cols = [
    { key: 'name', label: t('acad.person'), render: (r) => (app.can('viewEmployees') ? html`<a href="#/employees/${r.userId}">${r.name}</a>` : r.name) },
    { key: 'role', label: t('onb.role'), render: (r) => t(`role.${r.role}`), sortValue: (r) => t(`role.${r.role}`) },
    { key: 'pathKey', label: t('acad.path'), render: (r) => L(app, repo.get('lrnPaths', r.pathId).title), sortValue: (r) => r.pathKey },
    { key: 'via', label: t('learn.source'), render: (r) => t(`acad.via.${r.via}`), searchable: false },
    { key: 'pct', label: t('acad.progressCol'), num: true, searchable: false, render: (r) => html`<div class="learn-prog">${bar(r.pct, `${r.done}/${r.total}`)}<small>${r.done}/${r.total}</small></div>` },
    { key: 'state', label: t('kb.statusCol'), searchable: false, render: (r) => html`${pill(t(`learn.state.${r.state}`), TONE[r.state])}${r.overdue ? html` ${pill(t('learn.state.overdue'), 'danger')}` : ''}`, sortValue: (r) => r.state },
    { key: 'dueDate', label: t('acad.dueDate'), searchable: false, render: (r) => (r.dueDate ? html`<span class="nowrap">${i18n.date(r.dueDate)}</span>` : '—') },
    { key: 'lastActivity', label: t('learn.last'), searchable: false, render: (r) => (r.lastActivity ? html`<span class="nowrap">${i18n.date(r.lastActivity)}</span>` : '—') },
    { key: 'certificate', label: t('cert.title'), searchable: false, render: (r) => r.certificate || '—' },
    { key: 'onboarding', label: t('onb.title'), searchable: false, render: (r) => t(`onb.state.${r.onboarding}`), sortValue: (r) => r.onboarding },
  ];
  const tiles = html`<div class="kpi-grid">${kpiTile({ label: t('learn.kpi.people'), value: i18n.num(sum.people), icon: 'user' })}${kpiTile({ label: t('learn.kpi.completed'), value: i18n.num(sum.completed), icon: 'circle-check', tone: 'ok' })}${kpiTile({ label: t('learn.kpi.inProgress'), value: i18n.num(sum.in_progress), icon: 'play' })}${kpiTile({ label: t('learn.kpi.notStarted'), value: i18n.num(sum.not_started), icon: 'circle-pause' })}${kpiTile({ label: t('learn.kpi.overdue'), value: i18n.num(sum.overdue), icon: 'alert-triangle', tone: sum.overdue ? 'warn' : undefined })}${kpiTile({ label: t('learn.kpi.certificates'), value: i18n.num(sum.certificates), icon: 'graduation-cap' })}${kpiTile({ label: t('learn.kpi.passRate'), value: sum.quizPassRate === null ? '—' : `${sum.quizPassRate}%`, icon: 'clipboard-check', sub: t('learn.kpi.passRateHelp') })}</div>`;
  const breakdown = card({ title: t('learn.byPath'), icon: 'book-open', flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('acad.path')}</th><th class="num">${t('learn.state.not_started')}</th><th class="num">${t('learn.state.in_progress')}</th><th class="num">${t('learn.state.completed')}</th><th class="num">${t('learn.people')}</th></tr></thead><tbody>${pathBreakdown(repo, rows).map((b) => html`<tr data-path-row="${b.path.key}"><td>${L(app, b.path.title)}</td><td class="num">${b.not_started}</td><td class="num">${b.in_progress}</td><td class="num">${b.completed}</td><td class="num">${b.total}</td></tr>`)}</tbody></table></div>` });
  const stats = lessonStats(repo, rows).filter((x) => x.eligible);
  const content = html`<details class="learn-content"><summary>${t('learn.content')}</summary><p class="muted small">${t('learn.contentHelp')}</p><div class="table-wrap"><table class="dt"><thead><tr><th>${t('acad.path')}</th><th>${t('acad.lesson')}</th><th class="num">${t('learn.completedOf')}</th></tr></thead><tbody>${stats.map((x) => html`<tr><td>${L(app, repo.get('lrnPaths', x.pathId).title)}</td><td>${lessonTitle(app, x.lesson)}</td><td class="num">${x.done} / ${x.eligible}</td></tr>`)}</tbody></table></div></details>`;
  const canExport = app.can('exportData');
  const exp = canExport ? html`<div class="btn-row"><button class="btn" type="button" data-action="learnExport" data-format="csv">${icon('download', 16)}CSV</button><button class="btn" type="button" data-action="learnExport" data-format="xlsx">${icon('download', 16)}Excel</button></div>` : '';
  return html`<p class="notice" role="note">${icon('shield-check', 14)} ${t('learn.notScoring')}</p>${tiles}${breakdown}
    <section class="card flush learn-people">${dataTable(app, { id: 'learn', columns: cols, rows, toolbar, state: app.tableState('learn'), empty: all.length ? t('common.noResults') : t('learn.none') })}</section>${exp}${content}`;
}

const exportCtx = (app) => ({ yes: app.t('learn.yes'), no: app.t('learn.no'), role: (r) => app.t(`role.${r}`), state: (s) => app.t(`learn.state.${s}`) === `learn.state.${s}` ? app.t(`onb.state.${s}`) : app.t(`learn.state.${s}`), via: (v) => app.t(`acad.via.${v}`), path: (p) => (p ? L(app, p.title) : '') });

export const learnActions = {
  learnFilter(app, el) {
    const q = new URLSearchParams((location.hash.split('?')[1]) || '');
    q.set('tab', 'progress');
    if (el.value) q.set(el.dataset.key, el.value); else q.delete(el.dataset.key);
    app.tableState('learn').page = 1;
    location.hash = `#/academy?${q.toString()}`;
  },
  // Goes through the same export gate as every other file (capability check, numbered, logged in Import & export history).
  async learnExport(app, el) {
    const { t } = app;
    const q = Object.fromEntries(new URLSearchParams((location.hash.split('?')[1]) || ''));
    const f = filtersOf(q);
    const rows = learningRows(app.repo, { ...f, today: app.clock.todayIso() });
    const out = exportRows(app.repo, rows, exportCtx(app));
    const label = (k) => t(`learn.col.${k}`);
    const day = fileStamp(app);
    const scope = { sites: [], blocks: [], categories: ['learning'], datasets: ['learning'], filters: Object.fromEntries(Object.entries({ role: f.role, path: f.pathKey, status: f.status, department: f.departmentId }).filter(([, v]) => v)) };
    try {
      if (el.dataset.format === 'csv') {
        deliverCsv(app, `solarops-learning-${day}.csv`, [EXPORT_COLUMNS.map(label), ...out.map((r) => EXPORT_COLUMNS.map((k) => r[k]))], { datasets: ['learning'], filters: scope.filters });
      } else {
        const columns = EXPORT_COLUMNS.map((k) => ({ label: label(k), key: k, width: k === 'person' || k === 'path' ? 30 : 16, type: ['lessonsDone', 'lessonsTotal', 'progressPct'].includes(k) ? 'number' : 'text' }));
        const bytes = await buildXlsx([{ name: t('learn.tab'), columns, rows: out }], { title: t('learn.tab'), creator: app.user.name });
        const res = deliver(app, { format: 'xlsx', name: `solarops-learning-${day}.xlsx`, bytes, scope, counts: { processed: out.length } });
        if (res) app.toast(t('exp.done', { number: res.number }));
      }
    } catch (e) { app.toast(t('err.internal_error'), 'err'); }
  },
};
