import { html } from '../html.js';
import { person } from '../components/person.js';
import { occWorkLink } from './pmCommon.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { pill, statusBadge, statusBar, orderedCounts } from '../components/badge.js';
import { dataTable } from '../components/table.js';
import { woStatusBadge, priorityBadge } from '../components/woBadges.js';
import { qrSvg } from '../components/qr.js';
import { qrUrl, qrHash, qrBase, tokenFor, printsOf } from '../../domain/qr.js';
import { LAYOUT_IDS } from '../../domain/labels.js';
import { isOverdue, woCost } from '../../domain/workorders.js';
import { PRIORITIES } from '../../domain/priority.js';
import { codeLabel } from '../../domain/taxonomy.js';

export function hrefFor(p) {
  if (!p) return '#/';
  if (p.kind === 'site') return `#/sites/${p.id}`;
  if (p.kind === 'block') return `#/blocks/${p.id}`;
  return `#/positions/${p.id}`;
}

export const byAtDesc = (a, b) => b.at.localeCompare(a.at);

export function crumbs(app, p) {
  const path = H.positionPath(app.repo, p.id);
  return html`<nav class="crumbs" aria-label="${app.t('common.breadcrumb')}"><a href="#/sites">${app.t('nav.sites')}</a>${path.slice(0, -1).map((x) =>
    html`${icon('chevron-right', 12)}<a href="${hrefFor(x)}">${x.code}</a>`)}${icon('chevron-right', 12)}<span aria-current="page">${p.code}</span></nav>`;
}

export const userName = (app, id) => app.repo.get('users', id)?.name || app.t('common.system');

export function tParams(app, params = {}) {
  const out = {};
  for (const [k, v] of Object.entries(params)) out[k] = v && typeof v === 'object' && v.t ? app.t(v.t) : v;
  return out;
}

export const auditText = (app, a) => app.t(a.summary?.key || 'audit.unknown', tParams(app, a.summary?.params));

export function auditTimeline(app, entries) {
  if (!entries.length) return html`<div class="empty-state">${app.t('activity.empty')}</div>`;
  return html`<ol class="timeline">${entries.map((a) => html`<li><div><div>${auditText(app, a)}</div><div class="when">${app.i18n.dateTime(a.at)} · ${userName(app, a.actorId)}${a.reason ? html` · “${a.reason}”` : ''}</div></div></li>`)}</ol>`;
}

export function notFound(app) {
  return html`<div class="empty-state"><h1>${app.t('notfound.title')}</h1><p>${app.t('notfound.body')}</p><a class="btn" href="#/">${app.t('notfound.home')}</a></div>`;
}

export function editButton(app, id) {
  return app.can('editRecords')
    ? html`<button class="btn" type="button" data-action="edit" data-id="${id}">${icon('pencil', 16)}${app.t('profile.edit')}</button>`
    : '';
}

const EDIT_FIELDS = {
  site: [['name', 'text', true], ['city', 'text', true], ['address', 'text', false], ['description', 'textarea', false]],
  block: [['name', 'text', true], ['notes', 'textarea', false]],
  inverter: [['name', 'text', true], ['notes', 'textarea', false]],
  mppt: [['name', 'text', true], ['notes', 'textarea', false]],
  string: [['name', 'text', true], ['notes', 'textarea', false]],
  module: [['notes', 'textarea', false]],
};

export async function editPosition(app, id) {
  const { t, repo } = app;
  const p = repo.get('positions', id);
  const values = await app.form({
    title: `${t('profile.edit')} · ${p.code}`,
    fields: EDIT_FIELDS[p.kind].map(([name, type, required]) => ({ name, type, required, label: t(`common.${name}`), value: p[name] || '' })),
  });
  if (!values) return;
  const r = app.run('position.update', { positionId: id, changes: values });
  if (r.ok) app.toast(t('profile.saved'));
}

export function installationTable(app, installations, mode) {
  const { repo, t, i18n } = app;
  const rows = [...installations].sort((a, b) => b.from.localeCompare(a.from));
  if (!rows.length) return html`<div class="empty-state">—</div>`;
  const cell = (i) => {
    if (mode === 'unit') {
      const e = repo.get('equipment', i.equipmentId);
      return html`<a class="mono" href="#/units/${e.id}">${e.serial}</a>`;
    }
    const p = repo.get('positions', i.positionId);
    return html`<a class="mono" href="${hrefFor(p)}">${p.code}</a>`;
  };
  return html`<div class="table-wrap"><table class="dt"><thead><tr><th>${mode === 'unit' ? t('profile.unit') : t('common.position')}</th><th>${t('common.from')}</th><th>${t('common.to')}</th></tr></thead><tbody>${rows.map((i) =>
    html`<tr><td>${cell(i)}</td><td>${i18n.date(i.from)}</td><td>${i.to ? i18n.date(i.to) : pill(t('common.current'), 'ok')}</td></tr>`)}</tbody></table></div>`;
}

export function invertersTable(app, rootId, tableId) {
  const { repo, t, i18n } = app;
  const rows = H.subtree(repo, rootId).filter((p) => p.kind === 'inverter').map((p) => {
    const e = H.currentEquipment(repo, p.id);
    const m = e && repo.get('models', e.modelId);
    return { id: p.id, code: p.code, block: H.ancestors(repo, p.id).find((a) => a.kind === 'block')?.code || '', model: m ? `${m.manufacturer} ${m.model}` : '', serial: e?.serial || '', unitId: e?.id, status: e?.status || 'empty', kwp: H.kwp(repo, p.id) };
  });
  const cols = [
    { key: 'code', label: t('common.position'), render: (r) => html`<a class="mono" href="#/positions/${r.id}">${r.code}</a>` },
    { key: 'block', label: t('common.block') },
    { key: 'model', label: t('common.model') },
    { key: 'serial', label: t('common.serial'), render: (r) => (r.unitId ? html`<a class="mono" href="#/units/${r.unitId}">${r.serial}</a>` : '—') },
    { key: 'status', label: t('common.status'), text: (r) => t(`status.${r.status}`), render: (r) => statusBadge(app, r.status) },
    { key: 'kwp', label: 'kWp', num: true, render: (r) => i18n.num(r.kwp, { maximumFractionDigits: 1 }) },
  ];
  return html`<section class="card flush">${dataTable(app, { id: tableId, columns: cols, rows, state: app.tableState(tableId, { sort: 'code' }) })}</section>`;
}

export function blocksTable(app, siteId) {
  const { repo, t, i18n } = app;
  const rows = H.childrenOf(repo, siteId).map((b) => ({
    id: b.id, code: b.code, name: b.name, inverters: H.countByKind(repo, b.id).inverter, kwp: H.kwp(repo, b.id),
    st: orderedCounts(app, H.statusCounts(repo, b.id, 'inverter')),
  }));
  const cols = [
    { key: 'code', label: t('common.code'), render: (r) => html`<a class="mono" href="#/blocks/${r.id}">${r.code}</a>` },
    { key: 'name', label: t('common.name') },
    { key: 'inverters', label: t('dash.inverters'), num: true },
    { key: 'kwp', label: 'kWp', num: true, render: (r) => i18n.num(r.kwp, { maximumFractionDigits: 0 }) },
    { key: 'st', label: t('common.status'), sortable: false, searchable: false, render: (r) => statusBar(app, r.st) },
  ];
  const id = `blocks-${siteId}`;
  return html`<section class="card flush">${dataTable(app, { id, columns: cols, rows, state: app.tableState(id, { sort: 'code' }) })}</section>`;
}

// ---- Work orders ----
export function woRows(app, wos) {
  const { repo } = app;
  const today = app.clock.todayIso();
  return wos.map((w) => ({
    ...w, code: repo.get('positions', w.positionId)?.code || '', site: repo.get('positions', w.siteId)?.code || '',
    assignee: w.assigneeId ? userName(app, w.assigneeId) : '', overdue: isOverdue(w, today), total: woCost(repo, w.id).total,
  }));
}

export function woColumns(app) {
  const { t, i18n } = app;
  return [
    { key: 'number', label: t('wo.number'), render: (r) => html`<a class="mono nowrap" href="#/work-orders/${r.id}">${r.number}</a>` },
    { key: 'title', label: t('wo.title') },
    { key: 'type', label: t('wo.type'), priority: 3, text: (r) => t(`wo.types.${r.type}`) },
    { key: 'code', label: t('common.position'), render: (r) => html`<span class="mono">${r.code}</span>` },
    { key: 'priority', label: t('wo.priority'), text: (r) => t(`priority.${r.priority}`), sortValue: (r) => PRIORITIES.indexOf(r.priority), render: (r) => priorityBadge(app, r.priority) },
    { key: 'status', label: t('common.status'), text: (r) => t(`wo.status.${r.status}`), render: (r) => html`${woStatusBadge(app, r.status)}${r.overdue ? html` <span class="badge badge-danger">${t('wo.overdue')}</span>` : ''}` },
    { key: 'assignee', label: t('wo.assignee'), render: (r) => person(app, r.assigneeId) },
    { key: 'reportedAt', label: t('wo.reported'), priority: 3, searchable: false, render: (r) => i18n.date(r.reportedAt) },
    { key: 'dueDate', label: t('wo.due'), searchable: false, render: (r) => i18n.date(r.dueDate) },
    { key: 'total', label: t('wo.cost'), priority: 2, num: true, searchable: false, render: (r) => i18n.money(r.total) },
  ];
}

export function woTable(app, wos, id) {
  return html`<section class="card flush">${dataTable(app, { id, columns: woColumns(app), rows: woRows(app, wos), rowHref: (r) => `#/work-orders/${r.id}`, state: app.tableState(id, { sort: 'reportedAt', dir: 'desc', pageSize: 15 }), empty: app.t('wo.none') })}</section>`;
}

// ---- QR ----
// Header QR menu: download/print in one click from any tab; "View QR code" opens the full QR tab.
export function qrButton(app, base, type, rec) {
  const { t } = app;
  if (!type || !rec) return html`<a class="btn" href="${base}?tab=qr">${icon('qr-code', 16)}${t('qr.title')}</a>`;
  return html`<details class="act-more qr-menu"><summary class="btn" aria-label="${t('qr.title')}">${icon('qr-code', 16)}${t('qr.title')}<span class="caret" aria-hidden="true">▾</span></summary>
    <div class="act-more-pop" role="menu">${qrDownloadButtons(app, type, rec, 'act-more-item')}<a class="btn act-more-item" role="menuitem" href="${base}?tab=qr">${icon('eye', 16)}${t('qr.view')}</a></div></details>`;
}

const qrTitle = (type, rec) => (type === 'equipment' ? rec.assetCode || rec.serial : rec.code);
// V5.2: image downloads (recorded) for anyone with "downloadQr"; label PDFs for "printQrLabels".
function qrDownloadButtons(app, type, rec, cls = '') {
  const { t } = app;
  const b = (action, ic, label) => html`<button class="btn ${cls}" type="button" role="menuitem" data-action="${action}" data-type="${type}" data-id="${rec.id}">${icon(ic, 16)}${label}</button>`;
  return html`${app.can('downloadQr') ? html`${b('qrPng', 'download', t('qr.downloadImage'))}${b('qrSvg', 'download', t('qr.downloadVector'))}` : ''}${app.can('printQrLabels') ? b('qrLabel', 'printer', t('qr.printLabel')) : ''}`;
}

// Who saved this code and when (audit entries of qr.download), for people who may read the audit log.
function qrDownloads(app, type, rec) {
  const { t, i18n, repo } = app;
  const rows = repo.where('audit', (a) => a.action === 'qr.download' && a.entityId === rec.id && a.entityType === type).sort((a, b) => b.at.localeCompare(a.at));
  if (!rows.length) return html`<div class="empty-state">${t('qr.noDownloads')}</div>`;
  return html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.date')}</th><th>${t('common.user')}</th><th>${t('qr.role')}</th><th>${t('qr.format')}</th></tr></thead><tbody>
    ${rows.slice(0, 50).map((a) => { const u = repo.get('users', a.actorId); return html`<tr><td class="nowrap">${i18n.dateTime(a.at)}</td><td>${userName(app, a.actorId)}</td><td>${u ? t(`role.${u.role}`) : '—'}</td><td>${(a.after?.format || '').toUpperCase()}</td></tr>`; })}</tbody></table></div>`;
}

export function qrPanel(app, type, rec, help) {
  const { t, i18n, repo } = app;
  const token = tokenFor(type, rec);
  const url = qrUrl(qrBase(app.settings(), location.href), token);
  const title = qrTitle(type, rec);
  const prints = printsOf(repo, type, rec.id);
  const history = prints.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('qr.generation')}</th><th>${t('common.date')}</th><th>${t('common.user')}</th><th>${t('qr.format')}</th><th>${t('qr.reason')}</th></tr></thead><tbody>
      ${prints.map((g) => { const it = g.items.find((x) => x.type === type && x.id === rec.id); return html`<tr><td class="mono">${g.number}</td><td class="nowrap">${i18n.dateTime(g.createdAt)}</td><td>${userName(app, g.createdBy)}</td>
        <td>${g.format.toUpperCase()}${g.layout ? html` · ${t(`qr.layouts.${g.layout}`)}` : ''}</td><td>${it?.reprint ? html`${pill(t('qr.reprint'), 'warn')} ${g.reason ? t(`qr.reasons.${g.reason.code}`) : ''}${g.reason?.note ? ` · ${g.reason.note}` : ''}` : t('qr.first')}</td></tr>`; })}</tbody></table></div>`
    : html`<div class="empty-state">${t('qr.neverPrinted')}</div>`;
  const btn = (action, ic, label, cls = '') => html`<button class="btn ${cls}" type="button" data-action="${action}" data-type="${type}" data-id="${rec.id}">${icon(ic, 16)}${label}</button>`;
  const canDl = app.can('downloadQr');
  const canPrint = app.can('printQrLabels');
  const actions = html`${canDl ? html`${btn('qrPng', 'download', t('qr.downloadImage'), 'btn-primary')}${btn('qrSvg', 'download', t('qr.downloadVector'))}` : ''}
      ${canPrint ? html`<div class="field qr-layout-field"><label for="qr-layout">${t('qr.layout')}</label><select class="select" id="qr-layout">${LAYOUT_IDS.map((l) => html`<option value="${l}" ${l === 'single_50x30' ? 'selected' : ''}>${t(`qr.layouts.${l}`)}</option>`)}</select></div>
      ${btn('qrLabel', 'printer', t('qr.printLabel'), canDl ? '' : 'btn-primary')}` : ''}`;
  return html`<div class="card"><div class="qr-panel">
    <div class="qr-save"><div class="qr-img">${qrSvg(url, { size: 220, label: title })}</div>
      ${canDl || canPrint ? html`<h3 class="qr-save-title">${t('qr.quickTitle')}</h3><p class="muted small">${t('qr.quickHelp')}</p>
      <div class="qr-actions">${actions}</div>` : html`<p class="muted small">${t('qr.noDownloadRight')}</p>`}
      <a class="btn btn-ghost btn-sm" href="${qrHash(token)}">${icon('qr-code', 14)}${t('scan.simulate')}</a></div>
    <div class="stack qr-info"><p>${help}</p><p class="muted small">${t('qr.help')}</p>
      <dl class="dl"><dt>${t('qr.token')}</dt><dd class="mono">${token}</dd><dt>${t('qr.encoded')}</dt><dd class="mono small">${url}</dd>
        <dt>${t('qr.printed')}</dt><dd>${prints.length ? t('qr.printedTimes', { n: prints.length, date: i18n.date(prints[0].createdAt) }) : t('qr.neverPrinted')}</dd></dl>
    </div></div>
    <h3 class="section-title">${t('qr.history')}</h3>${history}
    ${app.can('viewAudit') ? html`<h3 class="section-title">${t('qr.downloads')}</h3>${qrDownloads(app, type, rec)}` : ''}</div>`;
}

// ---- Lifecycle ----
function lifecycleText(app, e) {
  const { t, repo } = app;
  const unitLink = (id) => (id ? html` <a class="mono" href="#/units/${id}">${repo.get('equipment', id)?.serial || ''}</a>` : '');
  const woLink = html` <a class="mono" href="#/work-orders/${e.woId}">${e.number}</a>`;
  switch (e.kind) {
    case 'installed': return e.replacesId ? html`${t('lifecycle.ev.installedReplacing', { code: e.code })}${unitLink(e.replacesId)}` : t('lifecycle.ev.installed', { code: e.code });
    case 'transferred': return t('lifecycle.ev.transferred', { code: e.code });
    case 'removed': return t('lifecycle.ev.removed', { code: e.code });
    case 'replaced': return html`${t('lifecycle.ev.replaced', { code: e.code, disposition: t(`lifecycle.${e.disposition}`) })}${unitLink(e.replacedById)}`;
    case 'repaired': return html`${t('lifecycle.ev.repaired')} —${woLink} · ${codeLabel(repo, e.remedyCode, app.i18n.lang)}`;
    case 'inspected': return html`${t('lifecycle.ev.inspected')} —${woLink}`;
    case 'status': return html`${t('lifecycle.ev.status', { from: t(`status.${e.from}`), to: t(`status.${e.to}`) })}${e.reason ? html` · “${e.reason}”` : ''}`;
    case 'warranty': return t('lifecycle.ev.warranty', { status: t(`warranty.status.${e.status}`) });
    case 'registered': return t('life.ev.registered');
    case 'commissioned': return t('life.ev.commissioned', { date: app.i18n.date(e.date) });
    case 'disposition': return html`${t('life.ev.disposition', { state: t(`lifecycle.${e.disposition}`) })}${e.reason ? html` · “${e.reason}”` : ''}`;
    case 'retired': return html`${t('life.ev.retired')}${e.reason ? html` · “${e.reason}”` : ''}`;
    case 'serial': return html`${t('life.ev.serial')} <span class="mono">${e.from}</span> → <span class="mono">${e.to}</span>`;
    default: return e.kind;
  }
}

export function lifecycleList(app, events) {
  if (!events.length) return html`<div class="empty-state">—</div>`;
  return html`<ol class="timeline">${[...events].reverse().map((e) => html`<li><div><div>${lifecycleText(app, e)}</div><div class="when">${app.i18n.dateTime(e.at)}</div></div></li>`)}</ol>`;
}

// ---- Planned maintenance on a position (and everything below it) ----
export function pmPanel(app, positionId) {
  const { repo, t, i18n } = app;
  const ids = new Set(H.subtree(repo, positionId).map((p) => p.id));
  const scheds = repo.where('pmSchedules', (s) => ids.has(s.positionId) && s.active);
  const occs = repo.where('pmOccurrences', (o) => ids.has(o.positionId)).sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const tplName = (id) => repo.get('pmTemplates', id)?.name || '';
  const today = app.clock.todayIso();
  const sched = scheds.length
    ? html`<ul class="plain-list">${scheds.slice(0, 8).map((s) => {
      const o = occs.find((x) => x.scheduleId === s.id && ['upcoming', 'due', 'overdue', 'wo_created'].includes(x.status));
      return html`<li><a href="#/maintenance/plans/${s.templateId}"><strong>${tplName(s.templateId)}</strong></a> · <span class="mono">${repo.get('positions', s.positionId)?.code}</span> · ${t('pm.nextDue')}: ${o ? i18n.date(o.dueDate) : '—'}${o && o.dueDate < today ? html` <span class="badge badge-danger">${t('wo.overdue')}</span>` : ''}</li>`;
    })}</ul>${scheds.length > 8 ? html`<p class="muted small">+${scheds.length - 8}</p>` : ''}`
    : html`<p class="muted">${t('pm.noSchedules')}</p>`;
  const rows = occs.slice(0, 50).map((o) => {
    return html`<tr><td class="nowrap">${i18n.date(o.dueDate)}</td><td>${tplName(o.templateId)}</td><td class="mono">${repo.get('positions', o.positionId)?.code}</td><td>${t(`pm.status.${o.status}`)}</td><td>${occWorkLink(app, o)}</td></tr>`;
  });
  return html`<div class="grid-2">
    <section class="card"><div class="card-head"><h2>${icon('calendar-check', 18)}${t('pm.tabs.schedules')}</h2><a href="#/maintenance?tab=schedules">${t('common.viewAll')}</a></div>${sched}</section>
    <section class="card"><div class="card-head"><h2>${icon('history', 18)}${t('pm.history')}</h2></div>${occs.length
      ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('pm.due')}</th><th>${t('pm.template')}</th><th>${t('common.position')}</th><th>${t('common.status')}</th><th>${t('pm.workOrder')}</th></tr></thead><tbody>${rows}</tbody></table></div>`
      : html`<p class="muted">${t('pm.none')}</p>`}</section></div>`;
}
