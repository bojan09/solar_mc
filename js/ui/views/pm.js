import { html } from '../html.js';
import { person } from '../components/person.js';
import { icon } from '../icons.js';
import { kpiTile } from '../components/cards.js';
import { dataTable } from '../components/table.js';
import { tabsNav } from '../components/tabs.js';
import { pill } from '../components/badge.js';
import { occBadge } from '../components/pmBadges.js';
import { hrefFor, userName } from './common.js';
import { occOwner, isOccOpen, isOccOverdue, isOccDueSoon, pmCompliance, PM_TARGET_KINDS, PLAN_TYPES, INTERVAL_UNITS, intervalText, openOccurrence } from '../../domain/pm.js';
import { PRIORITIES } from '../../domain/priority.js';
import { renderCalendar, calendarActions } from './pmCalendar.js';
import { planTypeBadge, planTarget, occWorkLink, perSiteCompliance } from './pmCommon.js';
import { addDays, isoDate } from '../../core/dates.js';

const CHIPS = ['due', 'overdue', 'upcoming', 'done', 'skipped', 'all'];
let chip = 'due';
let lastQuery = null;
const shift = (today, n) => isoDate(addDays(new Date(`${today}T00:00:00Z`), n));

export const title = (app) => app.t('pm.title');

export function filters(app) {
  const today = app.clock.todayIso();
  const lead = app.settings().pmLeadDays;
  return {
    due: (o) => isOccDueSoon(o, today, lead),
    overdue: (o) => isOccOverdue(o, today),
    upcoming: (o) => isOccOpen(o) && !isOccOverdue(o, today) && !isOccDueSoon(o, today, lead),
    done: (o) => o.status === 'done',
    skipped: (o) => o.status === 'skipped',
    all: () => true,
  };
}

export function render(app, _, query) {
  const { t, repo } = app;
  const tabs = [['plan', t('pm.tabs.plan')], ['calendar', t('pm.tabs.calendar')], ['schedules', t('pm.tabs.schedules')], ['templates', t('pm.tabs.templates')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'plan';
  const qk = JSON.stringify(query);
  if (qk !== lastQuery) { lastQuery = qk; if (CHIPS.includes(query.filter)) chip = query.filter; app.tableState('pm-plan', { sort: 'dueDate' }).page = 1; }
  const sim = repo.get('meta', 'simToday')?.value;
  const sys = app.can('managePlans'), plans = app.can('managePlans');
  const btns = html`
    ${sys && sim ? html`<button class="btn" type="button" data-action="simClear">${icon('rotate-ccw', 16)}${t('pm.simClear')}</button>` : ''}
    ${sys ? html`<button class="btn" type="button" data-action="simDate">${icon('calendar', 16)}${t('pm.simulate')}</button>` : ''}
    ${plans ? html`<button class="btn" type="button" data-action="runCheck">${icon('repeat', 16)}${t('pm.runCheck')}</button>
    <a class="btn btn-primary" href="#/maintenance/apply">${icon('plus', 16)}${t('pm.apply')}</a>` : ''}`;
  const head = html`<div class="page-head"><div><h1>${t('pm.title')}</h1><div class="sub">${t('pm.sub', { date: app.i18n.date(app.clock.todayIso()) })}</div></div><div class="page-actions">${btns}</div></div>${tabsNav(tabs, tab, '#/maintenance')}`;
  const body = tab === 'schedules' ? schedules(app) : tab === 'templates' ? templates(app) : tab === 'calendar' ? renderCalendar(app, query) : plan(app);
  return html`${head}${body}`;
}

function plan(app) {
  const { repo, t, i18n } = app;
  const today = app.clock.todayIso();
  const F = filters(app);
  const all = repo.all('pmOccurrences');
  const n = (f) => all.filter(f).length;
  const tpls = new Map(repo.all('pmTemplates').map((x) => [x.id, x]));
  const canCfg = app.can('managePlans'), canWo = app.can('createWO');
  const rows = all.filter(F[chip]).map((o) => {
    const p = repo.get('positions', o.positionId);
    const tpl = tpls.get(o.templateId);
    const owner = occOwner(repo, o);
    return { ...o, tpl, owner, tech: owner ? userName(app, owner) : '', template: tpl?.name || '', code: p?.code || '', pos: p, site: repo.get('positions', o.siteId)?.code || '', overdue: isOccOverdue(o, today) };
  });
  const act = (r) => {
    if (r.workOrderId || r.inspectionId) return occWorkLink(app, r);
    if (isOccOpen(r)) {
      const insPlan = r.tpl?.planType === 'inspection';
      const can = insPlan ? canWo && app.can('assignWO') : canWo;
      return html`<span class="btn-row nowrap" style="margin:0">${can ? html`<button class="btn btn-sm" type="button" data-action="createWo" data-id="${r.id}">${icon(insPlan ? 'clipboard-list' : 'wrench', 14)}${t(insPlan ? 'pm.createIns' : 'pm.createWo')}</button>` : ''}${canCfg ? html`<button class="btn btn-sm btn-ghost" type="button" data-action="skip" data-id="${r.id}">${icon('skip-forward', 14)}${t('pm.skip')}</button>` : ''}</span>`;
    }
    return r.skipReason ? html`<span class="muted small">${r.skipReason}</span>` : '—';
  };
  const cols = [
    { key: 'dueDate', label: t('pm.due'), searchable: false, render: (r) => html`<span class="nowrap">${i18n.date(r.dueDate)}</span>` },
    { key: 'template', label: t('pm.template'), render: (r) => html`<a href="#/maintenance/plans/${r.templateId}">${r.template}</a>` },
    { key: 'code', label: t('common.position'), render: (r) => html`<a class="mono" href="${hrefFor(r.pos)}">${r.code}</a>` },
    { key: 'site', label: t('common.site') },
    { key: 'tech', label: t('pm.technician'), render: (r) => person(app, r.owner) },
    { key: 'status', label: t('common.status'), text: (r) => t(`pm.status.${r.status}`), render: (r) => html`<span class="nowrap">${occBadge(app, r.status)}${r.overdue ? html` <span class="badge badge-danger">${t('wo.overdue')}</span>` : ''}</span>` },
    { key: 'wo', label: t('pm.workOrder'), sortable: false, searchable: false, render: act },
  ];
  const comp = pmCompliance(repo, shift(today, -365), today, app.settings().pmGraceDays);
  const in30 = shift(today, 30);
  return html`<section class="kpi-grid" aria-label="${t('pm.kpis')}">
    ${kpiTile({ label: t('pm.chips.due'), value: i18n.num(n(F.due)), icon: 'calendar-check', tone: n(F.due) ? 'warn' : undefined })}
    ${kpiTile({ label: t('pm.chips.overdue'), value: i18n.num(n(F.overdue)), icon: 'clock', tone: n(F.overdue) ? 'danger' : undefined })}
    ${kpiTile({ label: t('pm.upcoming30'), value: i18n.num(all.filter((o) => F.upcoming(o) && o.dueDate <= in30).length), icon: 'calendar' })}
    ${kpiTile({ label: t('pm.compliance'), value: comp.rate === null ? '—' : `${i18n.num(Math.round(comp.rate * 100))} %`, icon: 'circle-check', sub: t('pm.complianceSub', { onTime: i18n.num(comp.onTime), due: i18n.num(comp.due) }) })}
  </section>
  <div class="chips" role="group" aria-label="${t('common.status')}">${CHIPS.map((c) => html`<button type="button" data-action="chip" data-chip="${c}" aria-pressed="${c === chip}">${t(`pm.chips.${c}`)}<span class="n">${i18n.num(n(F[c]))}</span></button>`)}</div>
  <section class="card flush">${dataTable(app, { id: 'pm-plan', columns: cols, rows, state: app.tableState('pm-plan', { sort: 'dueDate' }), empty: t('pm.none') })}</section>
  ${perSiteCompliance(app)}`;
}

function schedules(app) {
  const { repo, t, i18n } = app;
  const canCfg = app.can('managePlans');
  const rows = repo.all('pmSchedules').map((s) => {
    const tpl = repo.get('pmTemplates', s.templateId);
    const p = repo.get('positions', s.positionId);
    return { ...s, template: tpl?.name || '', interval: tpl ? intervalText(t, tpl.interval) : '', code: p?.code || '', pos: p, site: repo.get('positions', s.siteId)?.code || '',
      next: openOccurrence(repo, s.id)?.dueDate || '', tech: s.assigneeId ? userName(app, s.assigneeId) : '' };
  });
  const cols = [
    { key: 'template', label: t('pm.template'), render: (r) => html`<a href="#/maintenance/plans/${r.templateId}">${r.template}</a>` },
    { key: 'code', label: t('common.position'), render: (r) => html`<a class="mono" href="${hrefFor(r.pos)}">${r.code}</a>` },
    { key: 'site', label: t('common.site') },
    { key: 'interval', label: t('pm.interval') },
    { key: 'next', label: t('pm.nextDue'), searchable: false, render: (r) => (r.next ? html`<span class="nowrap">${i18n.date(r.next)}</span>` : '—') },
    { key: 'tech', label: t('pm.technician'), render: (r) => html`${person(app, r.assigneeId)}${canCfg ? html` <button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="assignSchedule" data-id="${r.id}" aria-label="${t('pm.changeTech')}: ${r.code}" title="${t('pm.changeTech')}">${icon('pencil', 14)}</button>` : ''}` },
    { key: 'active', label: t('common.status'), text: (r) => t(r.active ? 'pm.active' : 'pm.inactive'), render: (r) => html`${pill(t(r.active ? 'pm.active' : 'pm.inactive'), r.active ? 'ok' : 'neutral')}${canCfg ? html` <button class="btn btn-sm btn-ghost" type="button" data-action="toggleSchedule" data-id="${r.id}" data-active="${!r.active}">${t(r.active ? 'pm.deactivate' : 'pm.activate')}</button>` : ''}` },
  ];
  return html`<section class="card flush">${dataTable(app, { id: 'pm-schedules', columns: cols, rows, state: app.tableState('pm-schedules', { sort: 'template' }), empty: t('pm.noSchedules') })}</section>`;
}

function templates(app) {
  const { repo, t, i18n } = app;
  const canCfg = app.can('managePlans');
  const rows = repo.all('pmTemplates').map((x) => ({ ...x, typeLabel: t(`pm.types.${x.planType || 'preventive'}`), targetLabel: planTarget(app, x), intervalLabel: intervalText(t, x.interval ?? null),
    schedules: repo.where('pmSchedules', (s) => s.templateId === x.id && s.active).length }));
  const cols = [
    { key: 'name', label: t('common.name'), render: (r) => html`<a href="#/maintenance/plans/${r.id}">${r.name}</a>` },
    { key: 'typeLabel', label: t('pm.planType'), render: (r) => planTypeBadge(app, r.planType) },
    { key: 'targetLabel', label: t('pm.target') },
    { key: 'intervalLabel', label: t('pm.interval') },
    { key: 'estHours', label: t('pm.estHours'), num: true, render: (r) => `${i18n.num(r.estHours)} ${t('common.hoursShort')}` },
    { key: 'schedules', label: t('pm.tabs.schedules'), num: true },
    { key: 'active', label: t('common.status'), text: (r) => t(r.active ? 'pm.active' : 'pm.inactive'), render: (r) => html`${pill(t(r.active ? 'pm.active' : 'pm.inactive'), r.active ? 'ok' : 'neutral')}${canCfg ? html` <button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="editTemplate" data-id="${r.id}" aria-label="${t('pm.editTemplate')}: ${r.name}" title="${t('pm.editTemplate')}">${icon('pencil', 14)}</button>` : ''}` },
  ];
  const toolbar = canCfg ? html`<button class="btn btn-primary" type="button" data-action="newTemplate">${icon('plus', 16)}${t('pm.newTemplate')}</button>` : '';
  return html`<section class="card flush">${dataTable(app, { id: 'pm-templates', columns: cols, rows, toolbar, state: app.tableState('pm-templates', { sort: 'name' }) })}</section>`;
}

// Plan dialog (V2.8): new plans pick their type first; fields follow the type.
export async function templateDialog(app, id) {
  const { t, repo } = app;
  const tpl = id ? repo.get('pmTemplates', id) : null;
  let type = tpl?.planType || 'preventive';
  if (!tpl) {
    const v0 = await app.form({ title: t('pm.newTemplate'), submitLabel: t('pm.continue'), body: html`<p class="muted small">${t('pm.typeHelp')}</p>`,
      fields: [{ name: 'planType', label: t('pm.planType'), type: 'select', required: true, value: 'preventive', options: PLAN_TYPES.map((k) => ({ value: k, label: t(`pm.types.${k}`) })) }] });
    if (!v0) return;
    type = v0.planType;
  }
  const yesNo = [{ value: 'yes', label: t('common.yes') }, { value: 'no', label: t('common.no') }];
  const iv = tpl?.interval ?? null;
  const types = repo.all('equipmentTypes').filter((x) => PM_TARGET_KINDS.includes(x.positionKind));
  const kindOf = (typeId) => repo.get('equipmentTypes', typeId)?.positionKind;
  const models = repo.all('models').filter((m) => PM_TARGET_KINDS.includes(kindOf(m.typeId))).sort((a, b) => `${a.manufacturer} ${a.model}`.localeCompare(`${b.manufacturer} ${b.model}`));
  const insTpls = repo.where('inspectionTemplates', (x) => x.active && PM_TARGET_KINDS.includes(x.targetKind));
  const fields = [{ name: 'name', label: t('common.name'), required: true, value: tpl?.name || '' }];
  if (type === 'inspection') {
    fields.push({ name: 'inspectionTemplateId', label: t('pm.insTemplate'), type: 'select', required: true, value: tpl?.inspectionTemplateId || '', placeholder: t('common.choose'),
      options: insTpls.map((x) => ({ value: x.id, label: `${x.name} · ${t(`kind.${x.targetKind}`)}` })), help: t('pm.insTemplateHelp') });
  } else {
    fields.push({ name: 'targetKind', label: t('pm.targetKind'), type: 'select', required: true, value: tpl?.targetKind || 'inverter', options: PM_TARGET_KINDS.map((k) => ({ value: k, label: t(`kind.${k}`) })) });
  }
  fields.push(
    { name: 'typeId', label: t('pm.category'), type: 'select', value: tpl?.typeId || '', options: [{ value: '', label: t('pm.anyType') }, ...types.map((x) => ({ value: x.id, label: `${app.i18n.lang === 'en' ? x.nameEn || x.name : x.name} · ${t(`kind.${x.positionKind}`)}` }))], help: t('pm.categoryHelp') },
    { name: 'modelId', label: t('pm.model'), type: 'select', value: tpl?.modelId || '', options: [{ value: '', label: t('pm.anyModel') }, ...models.map((m) => ({ value: m.id, label: `${m.manufacturer} ${m.model}` }))] },
  );
  if (type !== 'corrective') {
    fields.push(
      { name: 'intervalN', label: t('pm.everyN'), type: 'number', required: true, value: String(iv?.n ?? 1) },
      { name: 'intervalUnit', label: t('pm.unit'), type: 'select', required: true, value: iv?.unit || 'year', options: INTERVAL_UNITS.map((u) => ({ value: u, label: t(`pm.units.${u}`) })) },
    );
  } else {
    fields.push({ name: 'priority', label: t('wo.priority'), type: 'select', required: true, value: tpl?.priority || 'medium', options: PRIORITIES.map((k) => ({ value: k, label: t(`priority.${k}`) })), help: t('pm.oneOffHelp') });
  }
  fields.push({ name: 'estHours', label: t('pm.estHours'), type: 'number', required: true, value: String(tpl?.estHours ?? 2) });
  if (type !== 'inspection') {
    fields.push(
      { name: 'requiresPermit', label: t('pm.requiresPermit'), type: 'select', value: tpl && !tpl.requiresPermit ? 'no' : 'yes', options: yesNo },
      { name: 'tasks', label: t('pm.tasks'), type: 'textarea', required: true, value: tpl ? tpl.tasks.join('\n') : '', help: t('pm.tasksHelp') },
    );
  }
  if (tpl) fields.push({ name: 'active', label: t('pm.activeLabel'), type: 'select', value: tpl.active ? 'yes' : 'no', options: yesNo });
  const v = await app.form({ title: `${tpl ? t('pm.editTemplate') : t('pm.newTemplate')} · ${t(`pm.types.${type}`)}`, fields });
  if (!v) return;
  const data = { name: v.name, planType: type, typeId: v.typeId || null, modelId: v.modelId || null, estHours: Number(v.estHours) };
  if (type === 'inspection') {
    data.inspectionTemplateId = v.inspectionTemplateId;
    data.targetKind = repo.get('inspectionTemplates', v.inspectionTemplateId)?.targetKind;
    data.requiresPermit = false;
  } else {
    data.targetKind = v.targetKind;
    data.requiresPermit = v.requiresPermit === 'yes';
    data.tasks = v.tasks.split('\n');
  }
  data.interval = type === 'corrective' ? null : { n: Number(v.intervalN), unit: v.intervalUnit };
  data.priority = type === 'corrective' ? v.priority : null;
  if (tpl) {
    data.active = v.active === 'yes';
    for (const k of ['planType', 'targetKind', 'typeId', 'modelId']) if ((data[k] || null) === (tpl[k] ?? null)) delete data[k];
  }
  const r = tpl ? app.run('pmTemplate.update', { templateId: tpl.id, changes: data }) : app.run('pmTemplate.create', data);
  if (r.ok) {
    app.toast(t('pm.templateSaved'));
    if (!tpl) app.navigate(`#/maintenance/plans/${r.result.id}`);
  }
}

// Issues the occurrence's work: a WO, or for inspection plans an inspection (asks for a technician when the schedule has none).
export async function createWork(app, occurrenceId) {
  const { t, repo } = app;
  const o = repo.get('pmOccurrences', occurrenceId);
  const tpl = repo.get('pmTemplates', o?.templateId);
  let assigneeId = null;
  if (tpl?.planType === 'inspection' && !repo.get('users', repo.get('pmSchedules', o.scheduleId)?.assigneeId)?.active) {
    const v = await app.form({ title: t('pm.createIns'), submitLabel: t('pm.createIns'), fields: [{ name: 'assigneeId', label: t('pm.technician'), type: 'select', required: true, placeholder: t('common.choose'),
      options: repo.where('users', (u) => u.active && u.role !== 'viewer').map((u) => ({ value: u.id, label: u.name })) }] });
    if (!v) return;
    assigneeId = v.assigneeId;
  }
  const r = app.run('pm.createWo', { occurrenceId, assigneeId });
  if (r.ok) app.toast(t(r.result.kind === 'inspection' ? 'pm.insCreated' : 'pm.woCreated', { number: r.result.number }));
}

export const actions = {
  chip(app, el) { chip = el.dataset.chip; app.tableState('pm-plan').page = 1; app.renderMain(); },
  runCheck(app) {
    const r = app.run('pm.evaluate', {});
    if (r.ok) app.toast(r.noop ? app.t('pm.checkNone') : app.t('pm.checkDone', { wos: r.result.created, occ: r.result.changed }));
  },
  async simDate(app) {
    const { t } = app;
    const v = await app.form({ title: t('pm.simTitle'), body: html`<p class="muted small">${t('pm.simHelp')}</p>`, submitLabel: t('pm.simApply'),
      fields: [{ name: 'date', label: t('pm.simDate'), type: 'date', required: true, value: app.clock.todayIso() }] });
    if (v && app.run('sim.setDate', { date: v.date }).ok) { app.renderShell(); app.toast(t('pm.simSet', { date: app.i18n.date(v.date) })); }
  },
  simClear(app) {
    if (app.run('sim.setDate', { date: null }).ok) { app.renderShell(); app.toast(app.t('pm.simCleared')); }
  },
  newTemplate: (app) => templateDialog(app),
  editTemplate: (app, el) => templateDialog(app, el.dataset.id),
  async skip(app, el) {
    const v = await app.form({ title: app.t('pm.skipTitle'), fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v && app.run('pm.skip', { occurrenceId: el.dataset.id, reason: v.reason }).ok) app.toast(app.t('pm.skipped'));
  },
  createWo: (app, el) => createWork(app, el.dataset.id),
  ...calendarActions,
  toggleSchedule(app, el) {
    if (app.run('pm.scheduleSet', { scheduleId: el.dataset.id, active: el.dataset.active === 'true' }).ok) app.toast(app.t('pm.saved'));
  },
  async assignSchedule(app, el) {
    const { t, repo } = app;
    const s = repo.get('pmSchedules', el.dataset.id);
    const v = await app.form({ title: t('pm.changeTech'), body: html`<p class="muted small">${t('pm.techHelp')}</p>`, fields: [{ name: 'assigneeId', label: t('pm.technician'), type: 'select', value: s.assigneeId || '',
      options: [{ value: '', label: t('wo.unassigned') }, ...repo.where('users', (u) => u.active).map((u) => ({ value: u.id, label: u.name }))] }] });
    if (v && app.run('pm.scheduleAssign', { scheduleId: s.id, assigneeId: v.assigneeId || null }).ok) app.toast(t('pm.saved'));
  },
};
