import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { dataTable } from '../components/table.js';
import { CLASSES, SEVERITIES, downtimeReport } from '../../domain/incidents.js';
import { hrefFor } from './common.js';

// V4.6 incidents list, report form and downtime report.
export const title = (app) => app.t('inc.title');
const SEV = { minor: 'neutral', major: 'warn', critical: 'danger' };
export const hours = (min, i18n) => `${i18n.num(Math.round(min / 6) / 10, 1)} h`;
const localIso = (v) => (v ? new Date(v).toISOString() : '');

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const tab = q.tab === 'downtime' ? 'downtime' : 'list';
  const tabs = html`<nav class="tabs" aria-label="${t('inc.title')}"><a href="#/incidents" ${tab === 'list' ? 'aria-current="page"' : ''}>${t('inc.title')}</a><a href="#/incidents?tab=downtime" ${tab === 'downtime' ? 'aria-current="page"' : ''}>${t('inc.downtime')}</a></nav>`;
  const head = html`<div class="page-head"><div><h1>${t('inc.title')}</h1><div class="sub">${t(tab === 'downtime' ? 'inc.downtimeSub' : 'inc.sub')}</div></div>${app.can('editRecords') ? html`<div class="btn-row"><a class="btn btn-primary" href="#/incidents/new">${icon('plus', 16)}${t('inc.new')}</a></div>` : ''}</div>${tabs}`;
  return html`${head}${tab === 'downtime' ? downtimeTab(app, q) : listTab(app)}`;
}

function listTab(app) {
  const { t, repo, i18n } = app;
  const rows = repo.all('incidents').sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const cols = [
    { key: 'number', label: t('sup.number'), render: (r) => html`<a class="mono" href="#/incidents/${r.id}">${r.number}</a>` },
    { key: 'title', label: t('kb.articleTitle'), render: (r) => html`<a href="#/incidents/${r.id}">${r.title}</a>` },
    { key: 'classification', label: t('inc.class'), render: (r) => t(`inc.classes.${r.classification}`), searchable: false },
    { key: 'severity', label: t('inc.severity'), render: (r) => pill(t(`inc.sev.${r.severity}`), SEV[r.severity]), searchable: false },
    { key: 'status', label: t('kb.statusCol'), render: (r) => t(`inc.status.${r.status}`), searchable: false },
    { key: 'startedAt', label: t('inc.started'), render: (r) => html`<span class="nowrap">${i18n.dateTime(r.startedAt)}</span>`, searchable: false },
    { key: 'resolvedAt', label: t('inc.resolved'), render: (r) => (r.resolvedAt ? html`<span class="nowrap">${i18n.dateTime(r.resolvedAt)}</span>` : '—'), searchable: false },
  ];
  return html`<section class="card flush">${dataTable(app, { id: 'incidents', columns: cols, rows, state: app.tableState('incidents'), empty: t('inc.none') })}</section>`;
}

function downtimeTab(app, q) {
  const { t, repo, i18n } = app;
  const f = { from: q.from || '', to: q.to || '', siteId: q.site || '' };
  const rep = downtimeReport(repo, { ...f, nowIso: app.clock.nowIso() });
  const sites = repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const bar = html`<div class="toolbar"><label><span class="sr-only">${t('ov.plant')}</span><select class="select" id="dt-site" data-change="dtFilter" data-key="site"><option value="">${t('ov.plant')}</option>${sites.map((s) => html`<option value="${s.id}" ${f.siteId === s.id ? 'selected' : ''}>${s.code}</option>`)}</select></label>
    <label><span class="sr-only">${t('ov.from')}</span><input class="input" type="date" id="dt-from" data-change="dtFilter" data-key="from" value="${f.from}"></label><label><span class="sr-only">${t('ov.to')}</span><input class="input" type="date" id="dt-to" data-change="dtFilter" data-key="to" value="${f.to}"></label></div>`;
  const rows = rep.rows.map((r) => {
    const site = repo.get('positions', r.siteId), eq = r.equipmentId && repo.get('equipment', r.equipmentId), pos = r.positionId && repo.get('positions', r.positionId);
    return html`<tr data-dt="${r.key}"><td>${r.scope === 'plant' ? t('inc.scope.plant') : t('inc.scope.equipment')}</td><td>${site ? html`<a href="${hrefFor(site)}">${site.code}</a>` : '—'}</td><td>${eq ? html`<a class="mono" href="#/units/${eq.id}">${eq.assetCode || eq.serial}</a>` : pos?.code || '—'}</td><td class="num">${r.events}</td><td class="num">${hours(r.minutes, i18n)}</td><td>${r.open ? pill(t('inc.ongoing'), 'warn') : ''} ${r.causes.slice(0, 2).join('; ')}</td></tr>`;
  });
  return html`${bar}${card({ title: t('inc.downtime'), icon: 'clock', flush: true, body: rows.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('inc.scopeCol')}</th><th>${t('ov.plant')}</th><th>${t('common.position')}</th><th class="num">${t('inc.events')}</th><th class="num">${t('inc.duration')}</th><th>${t('inc.cause')}</th></tr></thead><tbody>${rows}</tbody></table></div><p class="muted small" style="padding:12px 16px">${t('inc.totals', { plant: hours(rep.plantMinutes, i18n), eq: hours(rep.equipmentMinutes, i18n) })}</p>` : html`<p class="muted" style="padding:16px">${t('common.noResults')}</p>` })}<p class="muted small">${icon('info', 14)} ${t('inc.method')}</p>`;
}

export function newForm(app, _p, q = {}) {
  const { t, repo } = app;
  if (!app.can('editRecords')) return html`<div class="empty-state" role="alert">${t('err.forbidden')}</div>`;
  const fault = q.fault ? repo.get('faults', q.fault) : null;
  const pos = repo.where('positions', (p) => ['site', 'block', 'inverter', 'device'].includes(p.kind)).sort((a, b) => a.code.localeCompare(b.code));
  const now = new Date(app.clock.nowIso()); const loc = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/incidents">${t('inc.title')}</a>${icon('chevron-right', 12)}<span aria-current="page">${t('inc.new')}</span></nav>
    <div class="page-head"><div><h1>${t('inc.new')}</h1></div></div>
    <form class="card stack" data-submit="incCreate" data-fault="${fault?.id || ''}"><div class="form-grid">
      <div class="field"><label for="i-pos">${t('common.position')}</label><select class="select" id="i-pos" name="positionId" required>${pos.map((p) => html`<option value="${p.id}" ${fault?.positionId === p.id ? 'selected' : ''}>${p.code} · ${p.name}</option>`)}</select></div>
      <div class="field"><label for="i-class">${t('inc.class')}</label><select class="select" id="i-class" name="classification">${CLASSES.map((c) => html`<option value="${c}">${t(`inc.classes.${c}`)}</option>`)}</select></div>
      <div class="field"><label for="i-sev">${t('inc.severity')}</label><select class="select" id="i-sev" name="severity">${SEVERITIES.map((c) => html`<option value="${c}">${t(`inc.sev.${c}`)}</option>`)}</select></div>
      <div class="field"><label for="i-start">${t('inc.started')}</label><input class="input" id="i-start" name="startedAt" type="datetime-local" value="${loc}" max="${loc}" required></div></div>
      <div class="field"><label for="i-title">${t('kb.articleTitle')}</label><input class="input" id="i-title" name="title" maxlength="160" required value="${fault?.title || ''}"></div>
      <div class="field"><label for="i-desc">${t('wo.description')}</label><textarea class="input" id="i-desc" name="description" rows="4">${fault?.description || ''}</textarea></div>
      <div class="btn-row"><button class="btn btn-primary" type="submit">${t('inc.create')}</button><a class="btn btn-ghost" href="#/incidents">${t('common.cancel')}</a></div></form>`;
}

export const actions = {
  dtFilter(app, el) { const q = new URLSearchParams((location.hash.split('?')[1]) || ''); q.set('tab', 'downtime'); if (el.value) q.set(el.dataset.key, el.value); else q.delete(el.dataset.key); location.hash = `#/incidents?${q.toString()}`; },
  incCreate(app, form) {
    const fd = new FormData(form);
    const r = app.run('incident.create', { positionId: fd.get('positionId'), classification: fd.get('classification'), severity: fd.get('severity'), startedAt: localIso(fd.get('startedAt')), title: fd.get('title'), description: fd.get('description'), faultId: form.dataset.fault || undefined });
    if (r.ok) { app.toast(app.t('inc.createdToast', { number: r.result.number })); location.hash = `#/incidents/${r.result.id}`; }
  },
};
