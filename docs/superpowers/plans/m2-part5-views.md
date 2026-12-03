# M2 Part 5 — Views (Tasks 11–13)

### Task 11: Shared helpers and the work-order views

**File:** `js/ui/views/common.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { pill, statusBadge, statusBar, orderedCounts } from '../components/badge.js';
import { dataTable } from '../components/table.js';
import { woStatusBadge, priorityBadge } from '../components/woBadges.js';
import { qrSvg } from '../components/qr.js';
import { qrUrl, qrHash } from '../../domain/qr.js';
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
    { key: 'number', label: t('wo.number'), render: (r) => html`<a class="mono" href="#/work-orders/${r.id}">${r.number}</a>` },
    { key: 'title', label: t('wo.title') },
    { key: 'code', label: t('common.position'), render: (r) => html`<span class="mono">${r.code}</span>` },
    { key: 'priority', label: t('wo.priority'), text: (r) => t(`priority.${r.priority}`), sortValue: (r) => PRIORITIES.indexOf(r.priority), render: (r) => priorityBadge(app, r.priority) },
    { key: 'status', label: t('common.status'), text: (r) => t(`wo.status.${r.status}`), render: (r) => html`${woStatusBadge(app, r.status)}${r.overdue ? html` <span class="badge badge-danger">${t('wo.overdue')}</span>` : ''}` },
    { key: 'assignee', label: t('wo.assignee'), render: (r) => r.assignee || html`<span class="muted">${t('wo.unassigned')}</span>` },
    { key: 'reportedAt', label: t('wo.reported'), searchable: false, render: (r) => i18n.date(r.reportedAt) },
    { key: 'dueDate', label: t('wo.due'), searchable: false, render: (r) => i18n.date(r.dueDate) },
    { key: 'total', label: t('wo.cost'), num: true, searchable: false, render: (r) => i18n.money(r.total) },
  ];
}

export function woTable(app, wos, id) {
  return html`<section class="card flush">${dataTable(app, { id, columns: woColumns(app), rows: woRows(app, wos), state: app.tableState(id, { sort: 'reportedAt', dir: 'desc', pageSize: 15 }), empty: app.t('wo.none') })}</section>`;
}

// ---- QR ----
export function qrPanel(app, id, label, help) {
  const url = qrUrl(location.href, id);
  return html`<div class="card"><div class="qr-panel"><div class="qr-img">${qrSvg(url, { size: 220, label })}</div>
    <div class="stack" style="flex:1;min-width:240px"><p>${help}</p><p class="muted small">${app.t('qr.help')}</p>
      <dl class="dl"><dt>ID</dt><dd class="mono small">${id}</dd><dt>${app.t('qr.encoded')}</dt><dd class="mono small">${url}</dd></dl>
      <div class="btn-row">
        <button class="btn btn-sm" type="button" data-action="qrPng" data-id="${id}" data-label="${label}">${icon('download', 14)}${app.t('common.downloadPng')}</button>
        <button class="btn btn-sm" type="button" data-action="qrSvg" data-id="${id}" data-label="${label}">${icon('download', 14)}${app.t('common.downloadSvg')}</button>
        <a class="btn btn-sm" href="${qrHash(id)}">${icon('qr-code', 14)}${app.t('scan.simulate')}</a>
      </div></div></div></div>`;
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
    default: return e.kind;
  }
}

export function lifecycleList(app, events) {
  if (!events.length) return html`<div class="empty-state">—</div>`;
  return html`<ol class="timeline">${[...events].reverse().map((e) => html`<li><div><div>${lifecycleText(app, e)}</div><div class="when">${app.i18n.dateTime(e.at)}</div></div></li>`)}</ol>`;
}
```

**File:** `js/ui/views/workorders.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import { ACTIVE, isOverdue } from '../../domain/workorders.js';
import { woTable } from './common.js';

const CHIPS = ['open', 'mine', 'unassigned', 'overdue', 'completed', 'all'];
let chip = 'open';
let lastQuery = null;

export const title = (app) => app.t('nav.workOrders');

function filters(app) {
  const today = app.clock.todayIso();
  const me = app.user.id;
  return {
    open: (w) => ACTIVE.includes(w.status),
    mine: (w) => ACTIVE.includes(w.status) && w.assigneeId === me,
    unassigned: (w) => w.status === 'open',
    overdue: (w) => isOverdue(w, today),
    completed: (w) => w.status === 'completed',
    all: () => true,
  };
}

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const qk = JSON.stringify(query);
  if (qk !== lastQuery) {
    lastQuery = qk;
    if (CHIPS.includes(query.filter)) chip = query.filter;
    app.tableState('wo-list', { sort: 'reportedAt', dir: 'desc', pageSize: 15 }).page = 1;
  }
  const F = filters(app);
  const all = repo.all('workOrders');
  const rows = all.filter(F[chip]);
  return html`<div class="page-head"><div><h1>${t('nav.workOrders')}</h1><div class="sub">${t('wo.sub')}</div></div>
    <div class="page-actions">${app.can('createWO') ? html`<a class="btn btn-primary" href="#/work-orders/new">${icon('plus', 16)}${t('wo.new')}</a>` : ''}</div></div>
  <div class="chips" role="group" aria-label="${t('common.status')}">${CHIPS.map((c) =>
    html`<button type="button" data-action="chip" data-chip="${c}" aria-pressed="${c === chip}">${t(`wo.chips.${c}`)}<span class="n">${i18n.num(all.filter(F[c]).length)}</span></button>`)}</div>
  ${woTable(app, rows, 'wo-list')}`;
}

export const actions = {
  chip(app, el) { chip = el.dataset.chip; app.tableState('wo-list').page = 1; app.renderMain(); },
};
```

**File:** `js/ui/views/woNew.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { suggestPriority } from '../../domain/workorders.js';
import { PRIORITIES } from '../../domain/priority.js';
import { statusBadge, statusInfo, pill } from '../components/badge.js';
import { readImage } from '../photo.js';

const EMPTY = () => ({ siteId: '', blockId: '', positionId: '', title: '', description: '', problemCode: '', priority: '', priorityOverrideReason: '', assigneeId: '', markNotWorking: '', photos: [] });
let draft = null;
let lastKey = null;

export const title = (app) => app.t('wo.report');

function init(app, query) {
  draft = EMPTY();
  const p = query.position && app.repo.get('positions', query.position);
  if (!p) return;
  const path = H.positionPath(app.repo, p.id);
  draft.siteId = path[0]?.id || '';
  draft.blockId = path.find((x) => x.kind === 'block')?.id || '';
  if (!['site', 'block'].includes(p.kind)) draft.positionId = p.id;
  if (H.currentEquipment(app.repo, p.id)?.status === 'not_working') draft.markNotWorking = 'yes';
}

function capture(form) {
  if (!form) return;
  const fd = new FormData(form);
  for (const k of ['title', 'description', 'problemCode', 'priority', 'priorityOverrideReason', 'assigneeId']) if (fd.has(k)) draft[k] = String(fd.get(k));
  draft.markNotWorking = fd.get('markNotWorking') ? 'yes' : '';
}

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const key = JSON.stringify(query);
  if (!draft || key !== lastKey) { init(app, query); lastKey = key; }
  const lang = i18n.lang;
  const sites = H.childrenOf(repo, null);
  const blocks = draft.siteId ? H.childrenOf(repo, draft.siteId) : [];
  const invs = draft.blockId ? H.childrenOf(repo, draft.blockId) : [];
  const targetId = draft.positionId || draft.blockId;
  const target = targetId ? repo.get('positions', targetId) : null;
  const deep = target && !['site', 'block', 'inverter'].includes(target.kind);
  const eq = target ? H.currentEquipment(repo, target.id) : null;
  const sug = target ? suggestPriority(repo, app.settings(), target.id, app.clock.nowIso()) : null;
  const problems = repo.where('failureCodes', (c) => c.kind === 'problem').sort((a, b) => a.code.localeCompare(b.code));
  const opt = (v, label, sel) => html`<option value="${v}" ${String(sel) === String(v) ? 'selected' : ''}>${label}</option>`;
  const picker = deep
    ? html`<p>${pill(t(`kind.${target.kind}`), 'info')} <span class="mono">${target.code}</span> <button type="button" class="btn btn-sm btn-ghost" data-action="clearDeep">${icon('pencil', 14)}${t('common.edit')}</button></p>`
    : html`<div class="grid-3c">
        <div class="field"><label for="nw-site">${t('wo.pickSite')}</label><select class="select" id="nw-site" name="siteId" data-change="pick">${opt('', t('common.choose'), draft.siteId)}${sites.map((s) => opt(s.id, `${s.code} · ${s.name}`, draft.siteId))}</select></div>
        <div class="field"><label for="nw-block">${t('wo.pickBlock')}</label><select class="select" id="nw-block" name="blockId" data-change="pick" ${draft.siteId ? '' : 'disabled'}>${opt('', t('common.choose'), draft.blockId)}${blocks.map((b) => opt(b.id, `${b.code} · ${b.name}`, draft.blockId))}</select></div>
        <div class="field"><label for="nw-inv">${t('wo.pickInverter')}</label><select class="select" id="nw-inv" name="positionId" data-change="pick" ${draft.blockId ? '' : 'disabled'}>${opt('', t('wo.wholeBlock'), draft.positionId)}${invs.map((p) => {
          const e = H.currentEquipment(repo, p.id);
          return opt(p.id, `${p.code}${e ? ` · ${statusInfo(app, e.status).label}` : ''}`, draft.positionId);
        })}</select></div></div>`;
  return html`<div class="page-head"><div><h1>${t('wo.report')}</h1><div class="sub">${t('wo.new')}</div></div></div>
  <form class="card stack form-page" id="wo-form" data-submit="create" novalidate>
    <fieldset><legend>${t('wo.position')}</legend>${picker}
      ${eq ? html`<p class="muted">${t('profile.unit')}: <span class="mono">${eq.serial}</span> ${statusBadge(app, eq.status)}</p>` : ''}</fieldset>
    <div class="field"><label for="nw-title">${t('wo.title')}<span class="req" aria-hidden="true">*</span></label><input class="input" id="nw-title" name="title" required value="${draft.title}"></div>
    <div class="field"><label for="nw-desc">${t('wo.description')}</label><textarea class="input" id="nw-desc" name="description" rows="3">${draft.description}</textarea></div>
    <div class="field"><label for="nw-problem">${t('wo.problem')}</label><select class="select" id="nw-problem" name="problemCode">${opt('', t('common.choose'), draft.problemCode)}${problems.map((c) => opt(c.id, `${c.code} · ${c.label[lang] || c.label.en}`, draft.problemCode))}</select></div>
    <div class="grid-2" style="margin:0">
      <div class="field"><label for="nw-priority">${t('wo.priority')}</label><select class="select" id="nw-priority" name="priority">${opt('', t('wo.autoPriority', { priority: sug ? t(`priority.${sug.priority}`) : '—' }), draft.priority)}${PRIORITIES.map((p) => opt(p, t(`priority.${p}`), draft.priority))}</select>
        ${sug ? html`<small class="muted">${t('wo.lossHint', { kwh: i18n.num(sug.kwh), value: i18n.money(sug.value) })}</small>` : ''}</div>
      <div class="field"><label for="nw-reason">${t('wo.overrideReason')}</label><input class="input" id="nw-reason" name="priorityOverrideReason" value="${draft.priorityOverrideReason}"><small class="muted">${t('wo.overrideHelp')}</small></div>
    </div>
    ${eq ? html`<label class="check"><input type="checkbox" name="markNotWorking" ${draft.markNotWorking ? 'checked' : ''}>${t('wo.markNotWorking')}</label>` : ''}
    ${app.can('assignWO') ? html`<div class="field"><label for="nw-assignee">${t('wo.assignee')}</label><select class="select" id="nw-assignee" name="assigneeId">${opt('', t('wo.unassigned'), draft.assigneeId)}${repo.where('users', (u) => u.active).map((u) => opt(u.id, u.name, draft.assigneeId))}</select></div>` : ''}
    ${app.can('woAttachments') ? html`<div class="field"><span>${t('wo.photos')}</span>
      ${draft.photos.length ? html`<div class="thumbs">${draft.photos.map((p, i) => html`<div class="thumb"><img src="${p.dataUrl}" alt="${p.name}"><button type="button" class="btn btn-sm btn-icon" data-action="removePhoto" data-i="${i}" aria-label="${t('common.remove')}">${icon('x', 14)}</button></div>`)}</div>` : ''}
      <label class="btn btn-sm file-btn" style="justify-self:start">${icon('camera', 14)}${t('wo.addPhoto')}<input type="file" accept="image/*" capture="environment" multiple data-change="photo" hidden></label></div>` : ''}
    <div class="btn-row"><button class="btn btn-primary" type="submit" ${targetId ? '' : 'disabled'}>${icon('check', 16)}${t('wo.create')}</button><a class="btn" href="#/work-orders">${t('common.cancel')}</a></div>
  </form>`;
}

export const actions = {
  pick(app, el) {
    capture(el.form);
    draft[el.name] = el.value;
    if (el.name === 'siteId') { draft.blockId = ''; draft.positionId = ''; }
    if (el.name === 'blockId') draft.positionId = '';
    app.renderMain();
  },
  clearDeep(app) { capture(document.getElementById('wo-form')); draft.positionId = ''; app.renderMain(); },
  async photo(app, el) {
    capture(el.form);
    for (const f of el.files) {
      try { draft.photos.push(await readImage(f)); } catch { app.toast(app.t('err.invalid_file'), 'err'); }
    }
    app.renderMain();
  },
  removePhoto(app, el) { capture(document.getElementById('wo-form')); draft.photos.splice(Number(el.dataset.i), 1); app.renderMain(); },
  create(app, form) {
    capture(form);
    const r = app.run('wo.create', {
      positionId: draft.positionId || draft.blockId, title: draft.title, description: draft.description,
      problemCode: draft.problemCode || undefined, priority: draft.priority || undefined, priorityOverrideReason: draft.priorityOverrideReason,
      assigneeId: draft.assigneeId || undefined, markNotWorking: draft.markNotWorking === 'yes', photos: draft.photos,
    });
    if (!r.ok) return;
    draft = null;
    lastKey = null;
    app.toast(app.t('wo.created', { number: r.result.number }));
    app.navigate(`#/work-orders/${r.result.id}`);
  },
};
```

**File:** `js/ui/views/wo.js`

```js
import { html, raw } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { woStatusBadge, priorityBadge } from '../components/woBadges.js';
import { pill } from '../components/badge.js';
import { auditTimeline, notFound, userName, hrefFor, byAtDesc } from './common.js';
import { PERMIT_ITEMS, isActive, isOverdue, needsPermit, permitComplete, woCost, costLinesOf } from '../../domain/workorders.js';
import { codeLabel } from '../../domain/taxonomy.js';
import { partQty } from '../../domain/inventory.js';
import { CLAIM_FLOW } from '../../domain/actions/warranty.js';
import { readImage } from '../photo.js';

const STEPS = ['open', 'assigned', 'in_progress', 'completed'];

export const title = (app, { id }) => app.repo.get('workOrders', id)?.number || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t } = app;
  const wo = repo.get('workOrders', id);
  if (!wo) return notFound(app);
  const pos = repo.get('positions', wo.positionId);
  const site = repo.get('positions', wo.siteId);
  const eq = wo.equipmentId ? repo.get('equipment', wo.equipmentId) : null;
  const active = isActive(wo);
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/work-orders">${t('nav.workOrders')}</a>${icon('chevron-right', 12)}<span aria-current="page">${wo.number}</span></nav>
  <div class="page-head"><div><h1><span class="mono">${wo.number}</span> · ${wo.title}</h1>
    <div class="sub">${woStatusBadge(app, wo.status)}${priorityBadge(app, wo.priority)}${isOverdue(wo, app.clock.todayIso()) ? pill(t('wo.overdue'), 'danger') : ''}<a class="mono" href="${hrefFor(pos)}">${pos.code}</a></div></div>
    <div class="page-actions">${actionButtons(app, wo)}</div></div>
  ${stepper(app, wo)}
  <div class="grid-2">${detailsCard(app, wo, pos, site, eq)}${needsPermit(wo, app.settings()) ? permitCard(app, wo, active) : diagnosisCard(app, wo, active)}</div>
  <div class="grid-2">${needsPermit(wo, app.settings()) ? diagnosisCard(app, wo, active) : ''}${costsCard(app, wo, active)}</div>
  ${wo.status === 'completed' ? completionCard(app, wo) : ''}
  <div class="grid-2">${commentsCard(app, wo)}${photosCard(app, wo)}</div>
  <div class="grid-2">${warrantyCard(app, wo, eq)}${card({ title: t('common.history'), icon: 'history', body: auditTimeline(app, repo.all('audit').filter((a) => a.entityId === wo.id).sort(byAtDesc)) })}</div>`;
}

function actionButtons(app, wo) {
  const { t } = app;
  const b = (action, label, ic, primary = false) => html`<button class="btn${primary ? ' btn-primary' : ''}" type="button" data-action="${action}" data-id="${wo.id}">${icon(ic, 16)}${label}</button>`;
  const out = [];
  if (isActive(wo) && app.can('cancelWO')) out.push(b('cancel', t('wo.actions.cancel'), 'ban'));
  if (isActive(wo) && app.can('assignWO')) out.push(b('assign', wo.assigneeId ? t('wo.actions.reassign') : t('wo.actions.assign'), 'user-check', wo.status === 'open'));
  if (wo.status === 'assigned') out.push(b('start', t('wo.actions.start'), 'play', true));
  if (wo.status === 'on_hold') out.push(b('start', t('wo.actions.resume'), 'play', true));
  if (wo.status === 'in_progress') { out.push(b('hold', t('wo.actions.hold'), 'pause')); out.push(b('complete', t('wo.actions.complete'), 'check', true)); }
  return out;
}

function stepper(app, wo) {
  const { t } = app;
  const idx = wo.status === 'on_hold' ? 2 : STEPS.indexOf(wo.status);
  const cls = (i) => (wo.status === 'completed' || i < idx ? 'done' : i === idx ? 'current' : '');
  return html`<ol class="stepper" aria-label="${t('wo.steps')}">${STEPS.map((s, i) => html`<li class="${cls(i)}" ${i === idx ? raw('aria-current="step"') : ''}>${t(`wo.status.${s}`)}</li>`)}</ol>
  ${wo.status === 'on_hold' ? html`<p class="warn-note">${icon('pause', 14)}${t('wo.holdReason')}: ${wo.holdReason}</p>` : ''}
  ${wo.status === 'cancelled' ? html`<p class="warn-note">${icon('ban', 14)}${t('wo.cancelReason')}: ${wo.cancelReason}</p>` : ''}`;
}

function detailsCard(app, wo, pos, site, eq) {
  const { t, i18n, repo } = app;
  const m = eq && repo.get('models', eq.modelId);
  return card({ title: t('wo.details'), icon: 'file-text', body: html`<dl class="dl">
    <dt>${t('common.position')}</dt><dd><a class="mono" href="${hrefFor(pos)}">${pos.code}</a> · ${pos.name}</dd>
    <dt>${t('common.site')}</dt><dd><a href="#/sites/${site.id}">${site.code} · ${site.name}</a></dd>
    <dt>${t('profile.unit')}</dt><dd>${eq ? html`<a class="mono" href="#/units/${eq.id}">${eq.serial}</a> · ${m.manufacturer} ${m.model}` : '—'}</dd>
    <dt>${t('wo.type')}</dt><dd>${t(`wo.types.${wo.type}`)}</dd>
    <dt>${t('wo.description')}</dt><dd>${wo.description || '—'}</dd>
    <dt>${t('wo.reportedBy')}</dt><dd>${userName(app, wo.reportedBy)} · ${i18n.dateTime(wo.reportedAt)}</dd>
    <dt>${t('wo.assignee')}</dt><dd>${wo.assigneeId ? userName(app, wo.assigneeId) : html`<span class="muted">${t('wo.unassigned')}</span>`}</dd>
    <dt>${t('wo.due')}</dt><dd>${i18n.date(wo.dueDate)}</dd>
    <dt>${t('wo.priority')}</dt><dd>${priorityBadge(app, wo.priority)} <span class="muted small">${t('wo.suggested', { priority: t(`priority.${wo.suggestedPriority}`) })}</span>${wo.priorityOverrideReason ? html`<br><span class="muted small">“${wo.priorityOverrideReason}”</span>` : ''}</dd>
    <dt>${t('wo.estLoss')}</dt><dd class="mono">${i18n.num(wo.estLostKWh)} kWh · ${i18n.money(wo.estLostValue)}</dd></dl>` });
}

function permitCard(app, wo, active) {
  const { t } = app;
  return card({ title: t('wo.permit'), icon: 'shield-check', actions: permitComplete(wo) ? pill(t('wo.permitDone'), 'ok') : '', body: html`<p class="muted small">${t('wo.permitHelp')}</p>
    <ul class="checklist">${PERMIT_ITEMS.map((k) => html`<li><label><input type="checkbox" id="permit-${k}" data-change="permit" data-id="${wo.id}" data-item="${k}" ${wo.permit?.[k] ? 'checked' : ''} ${active ? '' : 'disabled'}>${t(`permit.${k}`)}</label></li>`)}</ul>` });
}

function diagnosisCard(app, wo, active) {
  const { t, repo } = app;
  const lang = app.i18n.lang;
  const codes = (kind) => repo.where('failureCodes', (c) => c.kind === kind).sort((a, b) => a.code.localeCompare(b.code));
  const sel = (name, kind, label) => html`<div class="field"><label for="dg-${name}">${label}</label><select class="select" id="dg-${name}" name="${name}" ${active ? '' : 'disabled'}><option value="">${t('common.choose')}</option>${codes(kind).map((c) =>
    html`<option value="${c.id}" ${wo[name] === c.id ? 'selected' : ''}>${c.code} · ${c.label[lang] || c.label.en}</option>`)}</select></div>`;
  return card({ title: t('wo.diagnosis'), icon: 'clipboard-check', body: html`<form class="stack" data-submit="diagnosis" data-id="${wo.id}">
    ${sel('problemCode', 'problem', t('wo.problem'))}${sel('causeCode', 'cause', t('wo.cause'))}${sel('remedyCode', 'remedy', t('wo.remedy'))}
    <div class="field"><label for="dg-findings">${t('wo.findings')}</label><textarea class="input" id="dg-findings" name="findings" rows="3" ${active ? '' : 'disabled'}>${wo.findings}</textarea></div>
    ${active ? html`<div><button class="btn btn-primary" type="submit">${t('wo.saveDiagnosis')}</button></div>` : ''}</form>` });
}

function costsCard(app, wo, active) {
  const { t, i18n, repo } = app;
  const lines = costLinesOf(repo, wo.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const sum = woCost(repo, wo.id);
  const desc = (l) => {
    if (l.kind === 'labour') return `${userName(app, l.userId)} · ${l.hours} h${l.note ? ` · ${l.note}` : ''}`;
    if (l.kind === 'part') return `${l.quantity} × ${l.note}`;
    if (l.kind === 'external') return `${l.note}${l.vendor ? ` · ${l.vendor}` : ''}`;
    return l.note;
  };
  const btn = (a, ic, label) => html`<button class="btn btn-sm" type="button" data-action="${a}" data-id="${wo.id}">${icon(ic, 14)}${label}</button>`;
  const table = lines.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.date')}</th><th>${t('common.type')}</th><th>${t('common.description')}</th><th class="num">${t('common.amount')}</th></tr></thead>
      <tbody>${lines.map((l) => html`<tr><td>${i18n.date(l.date)}</td><td>${t(`wo.kinds.${l.kind}`)}</td><td>${desc(l)}</td><td class="num">${i18n.money(l.amount)}</td></tr>`)}</tbody>
      <tfoot><tr><th colspan="3">${t('common.total')}</th><th class="num" data-role="wo-total">${i18n.money(sum.total)}</th></tr></tfoot></table></div>`
    : html`<div class="empty-state">${t('wo.noCosts')}</div>`;
  return card({ title: t('wo.costs'), icon: 'package', body: html`${table}${active ? html`<div class="btn-row">${btn('addLabour', 'clock', t('wo.addLabour'))}${btn('issuePart', 'package', t('wo.issuePart'))}${btn('addExternal', 'plus', t('wo.addExternal'))}</div>` : ''}` });
}

function completionCard(app, wo) {
  const { t, i18n, repo } = app;
  return card({ title: t('wo.completion'), icon: 'circle-check', body: html`<p>${wo.completionNote}</p>
    <dl class="dl"><dt>${t('wo.problem')}</dt><dd>${codeLabel(repo, wo.problemCode, i18n.lang)}</dd><dt>${t('wo.cause')}</dt><dd>${codeLabel(repo, wo.causeCode, i18n.lang)}</dd><dt>${t('wo.remedy')}</dt><dd>${codeLabel(repo, wo.remedyCode, i18n.lang)}</dd><dt>${t('wo.findings')}</dt><dd>${wo.findings}</dd></dl>
    <p class="muted small">${t('wo.completedBy', { date: i18n.dateTime(wo.completedAt), name: userName(app, wo.assigneeId) })}</p>` });
}

function warrantyCard(app, wo, eq) {
  const { t, i18n, repo } = app;
  const claim = repo.where('warrantyClaims', (c) => c.workOrderId === wo.id)[0];
  const inWarranty = eq && eq.warrantyEnd >= app.clock.todayIso();
  if (!claim && !inWarranty) return '';
  if (!claim) {
    return card({ title: t('warranty.title'), icon: 'shield-check', body: html`<p>${t('warranty.eligibleHint', { date: i18n.date(eq.warrantyEnd) })}</p><button class="btn" type="button" data-action="warrantyCreate" data-id="${wo.id}">${t('warranty.open')}</button>` });
  }
  const next = CLAIM_FLOW[claim.status] || [];
  const tone = claim.status === 'credited' ? 'ok' : claim.status === 'rejected' ? 'danger' : 'info';
  return card({ title: t('warranty.title'), icon: 'shield-check', actions: pill(t(`warranty.status.${claim.status}`), tone), body: html`<dl class="dl">
      <dt>${t('common.manufacturer')}</dt><dd>${claim.manufacturer}</dd><dt>${t('warranty.rma')}</dt><dd class="mono">${claim.rmaNumber || '—'}</dd>
      ${claim.creditedAmount ? html`<dt>${t('warranty.credited')}</dt><dd class="mono">${i18n.money(claim.creditedAmount)}</dd>` : ''}</dl>
    <ol class="timeline compact" style="margin-top:var(--sp-4)">${[...claim.history].reverse().map((h) => html`<li><div><div>${t(`warranty.status.${h.status}`)}</div><div class="when">${i18n.dateTime(h.at)} · ${userName(app, h.by)}</div></div></li>`)}</ol>
    ${next.length ? html`<div class="btn-row">${next.map((to) => html`<button class="btn btn-sm" type="button" data-action="warrantyAdvance" data-id="${claim.id}" data-to="${to}">${t(`warranty.advance.${to}`)}</button>`)}</div>` : ''}` });
}

function photosCard(app, wo) {
  const { t, repo } = app;
  const docs = repo.where('documents', (d) => d.ownerType === 'workOrder' && d.ownerId === wo.id && d.kind === 'photo');
  return card({ title: t('wo.photos'), icon: 'image', body: html`${docs.length ? html`<div class="thumbs">${docs.map((d) => html`<img src="${d.dataUrl}" alt="${d.name}" loading="lazy">`)}</div>` : html`<div class="empty-state">—</div>`}
    ${app.can('woAttachments') ? html`<label class="btn btn-sm file-btn">${icon('camera', 14)}${t('wo.addPhoto')}<input type="file" accept="image/*" capture="environment" data-change="photo" data-id="${wo.id}" hidden></label>` : ''}` });
}

function commentsCard(app, wo) {
  const { t, i18n } = app;
  const list = [...(wo.comments || [])].reverse();
  return card({ title: t('wo.comments'), icon: 'message-square', body: html`<form class="comment-form" data-submit="comment" data-id="${wo.id}">
      <label class="sr-only" for="cmt-text">${t('wo.addComment')}</label><textarea class="input" id="cmt-text" name="text" rows="2" placeholder="${t('wo.commentPlaceholder')}"></textarea>
      <div><button class="btn btn-sm btn-primary" type="submit">${t('wo.addComment')}</button></div></form>
    ${list.length ? html`<ul class="comments">${list.map((c) => html`<li><div class="who">${userName(app, c.userId)}<span class="when">${i18n.dateTime(c.at)}</span></div><div>${c.text}</div></li>`)}</ul>` : html`<p class="muted">${t('wo.noComments')}</p>`}` });
}

const get = (app, el) => app.repo.get('workOrders', el.dataset.id);

export const actions = {
  async assign(app, el) {
    const { t, repo } = app;
    const wo = get(app, el);
    const v = await app.form({ title: t('wo.assignTitle'), fields: [{ name: 'assigneeId', label: t('wo.assignee'), type: 'select', required: true, placeholder: t('common.choose'), value: wo.assigneeId || '',
      options: repo.where('users', (u) => u.active).map((u) => ({ value: u.id, label: `${u.name} · ${t(`role.${u.role}`)}` })) }] });
    if (v && app.run('wo.assign', { woId: wo.id, assigneeId: v.assigneeId }).ok) app.toast(t('wo.saved'));
  },
  start(app, el) {
    if (app.run('wo.transition', { woId: el.dataset.id, to: 'in_progress' }).ok) app.toast(app.t('wo.saved'));
  },
  async hold(app, el) {
    const v = await app.form({ title: app.t('wo.holdTitle'), fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v) app.run('wo.transition', { woId: el.dataset.id, to: 'on_hold', reason: v.reason });
  },
  async cancel(app, el) {
    const v = await app.form({ title: app.t('wo.cancelTitle'), danger: true, submitLabel: app.t('wo.actions.cancel'), fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v) app.run('wo.transition', { woId: el.dataset.id, to: 'cancelled', reason: v.reason });
  },
  async complete(app, el) {
    const { t, repo } = app;
    const wo = get(app, el);
    const eq = wo.equipmentId && repo.get('equipment', wo.equipmentId);
    const fields = [{ name: 'completionNote', label: t('wo.completionNote'), type: 'textarea', required: true, help: t('wo.completionHelp') }];
    if (eq && eq.status !== 'operational') fields.push({ name: 'restore', label: t('wo.restore'), type: 'select', value: 'yes', options: [{ value: 'yes', label: t('common.yes') }, { value: 'no', label: t('common.no') }] });
    const v = await app.form({ title: t('wo.completeTitle'), fields, submitLabel: t('wo.actions.complete') });
    if (!v) return;
    const r = app.run('wo.transition', { woId: wo.id, to: 'completed', completionNote: v.completionNote, restoreOperational: v.restore === 'yes' });
    if (!r.ok) return;
    app.toast(t('wo.saved'));
    if (r.result?.warrantyEligible && await app.confirm({ title: t('warranty.title'), body: t('warranty.askOpen'), confirmLabel: t('warranty.open') })) {
      if (app.run('warranty.create', { woId: wo.id }).ok) app.toast(t('warranty.created'));
    }
  },
  permit(app, el) { app.run('wo.permit', { woId: el.dataset.id, item: el.dataset.item, done: el.checked }); },
  diagnosis(app, form) {
    const fd = new FormData(form);
    const changes = { problemCode: fd.get('problemCode'), causeCode: fd.get('causeCode'), remedyCode: fd.get('remedyCode'), findings: fd.get('findings') };
    if (app.run('wo.update', { woId: form.dataset.id, changes }).ok) app.toast(app.t('wo.saved'));
  },
  async addLabour(app, el) {
    const { t, repo } = app;
    const v = await app.form({ title: t('wo.addLabour'), fields: [
      { name: 'userId', label: t('wo.technician'), type: 'select', required: true, value: app.user.id, options: repo.where('users', (u) => u.active).map((u) => ({ value: u.id, label: u.name })) },
      { name: 'hours', label: t('wo.hours'), type: 'number', required: true, value: '1' },
      { name: 'date', label: t('common.date'), type: 'date', required: true, value: app.clock.todayIso() },
      { name: 'note', label: t('wo.labourNote'), type: 'text' },
    ] });
    if (v && app.run('wo.addLabour', { woId: el.dataset.id, userId: v.userId, hours: Number(v.hours), date: v.date, note: v.note }).ok) app.toast(t('wo.saved'));
  },
  async issuePart(app, el) {
    const { t, repo } = app;
    const parts = repo.all('parts').sort((a, b) => a.name.localeCompare(b.name));
    const v = await app.form({ title: t('wo.issuePart'), fields: [
      { name: 'partId', label: t('wo.part'), type: 'select', required: true, placeholder: t('common.choose'), options: parts.map((p) => ({ value: p.id, label: `${p.partNumber} · ${p.name} (${t('wo.onHand', { qty: partQty(repo, p.id) })})` })) },
      { name: 'qty', label: t('common.quantity'), type: 'number', required: true, value: '1' },
    ] });
    if (!v) return;
    const r = app.run('wo.issuePart', { woId: el.dataset.id, partId: v.partId, qty: Number(v.qty) });
    if (r.ok) app.toast(r.result.lowStock ? t('wo.lowStock', { part: repo.get('parts', v.partId).name, qty: r.result.qtyAfter }) : t('wo.saved'));
  },
  async addExternal(app, el) {
    const { t } = app;
    const v = await app.form({ title: t('wo.addExternal'), fields: [
      { name: 'description', label: t('common.description'), type: 'text', required: true },
      { name: 'vendor', label: t('common.vendor'), type: 'text' },
      { name: 'amount', label: `${t('common.amount')} (MKD)`, type: 'number', required: true },
    ] });
    if (v && app.run('wo.addExternal', { woId: el.dataset.id, description: v.description, vendor: v.vendor, amount: Number(v.amount) }).ok) app.toast(t('wo.saved'));
  },
  comment(app, form) {
    const text = new FormData(form).get('text');
    app.run('wo.comment', { woId: form.dataset.id, text });
  },
  async photo(app, el) {
    const file = el.files?.[0];
    if (!file) return;
    try {
      const ph = await readImage(file);
      if (app.run('wo.attach', { woId: el.dataset.id, name: ph.name, dataUrl: ph.dataUrl }).ok) app.toast(app.t('wo.saved'));
    } catch { app.toast(app.t('err.invalid_file'), 'err'); }
  },
  warrantyCreate(app, el) { if (app.run('warranty.create', { woId: el.dataset.id }).ok) app.toast(app.t('warranty.created')); },
  async warrantyAdvance(app, el) {
    const { t } = app;
    const to = el.dataset.to;
    let extra = {};
    if (to === 'approved') {
      const v = await app.form({ title: t('warranty.advance.approved'), fields: [{ name: 'rmaNumber', label: t('warranty.rma'), required: true }] });
      if (!v) return;
      extra = v;
    }
    if (to === 'credited') {
      const v = await app.form({ title: t('warranty.advance.credited'), fields: [{ name: 'creditedAmount', label: t('warranty.credited'), type: 'number', required: true }] });
      if (!v) return;
      extra = { creditedAmount: Number(v.creditedAmount) };
    }
    if (app.run('warranty.advance', { claimId: el.dataset.id, to, ...extra }).ok) app.toast(t('wo.saved'));
  },
};
```

- [ ] Create the files; check them in the browser (the e2e tests come in Task 14).
- [ ] Commit: `feat(views): work order list, report form, detail with permit, diagnosis, costs, warranty, photos, comments`.

### Task 12: Approvals, scan, QR resolver, equipment actions

**File:** `js/ui/views/equipmentActions.js`

```js
import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { isActive } from '../../domain/workorders.js';

const dispositions = (t) => ['rma', 'removed', 'scrapped'].map((d) => ({ value: d, label: t(`replace.dispositions.${d}`) }));
const modelOptions = (app, type) => app.repo.where('models', (m) => m.type === type).map((m) => ({ value: m.id, label: `${m.manufacturer} ${m.model}` }));
const cost = (v) => (v === '' || v === undefined ? undefined : Number(v));

async function submit(app, action, type, payload, note, okKey) {
  if (app.can('directEquipment')) {
    if (app.run(action, payload).ok) app.toast(app.t(okKey));
  } else if (app.run('approval.request', { type, payload, note }).ok) app.toast(app.t('approvals.requested'));
}

export async function replaceDialog(app, positionId) {
  const { repo, t } = app;
  const pos = repo.get('positions', positionId);
  const old = H.currentEquipment(repo, pos.id);
  const direct = app.can('directEquipment');
  const wos = repo.where('workOrders', (w) => w.positionId === pos.id && isActive(w));
  const fields = [
    { name: 'modelId', label: t('common.model'), type: 'select', required: true, value: old.modelId, options: modelOptions(app, pos.kind) },
    { name: 'serial', label: t('replace.serial'), type: 'text', required: true },
    { name: 'disposition', label: t('replace.disposition'), type: 'select', required: true, value: 'rma', options: dispositions(t) },
    { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
    { name: 'woId', label: t('replace.linkWo'), type: 'select', placeholder: '—', value: wos[0]?.id || '', options: wos.map((w) => ({ value: w.id, label: `${w.number} · ${w.title}` })) },
    { name: 'cost', label: t('replace.cost'), type: 'number', help: t('replace.costHelp') },
  ];
  if (!direct) fields.push({ name: 'note', label: t('common.note'), type: 'textarea' });
  const v = await app.form({
    title: direct ? t('replace.title') : t('replace.requestTitle'),
    body: html`<p class="muted">${t('approvals.current')}: <span class="mono">${old.serial}</span></p>${direct ? '' : html`<p class="warn-note">${t('replace.needsApproval')}</p>`}`,
    fields, submitLabel: direct ? t('replace.title') : t('common.submit'),
  });
  if (!v) return;
  await submit(app, 'equipment.replace', 'replace_equipment', { positionId: pos.id, modelId: v.modelId, serial: v.serial, disposition: v.disposition, reason: v.reason, woId: v.woId || undefined, cost: cost(v.cost) }, v.note, 'replace.done');
}

export async function installDialog(app, positionId) {
  const { repo, t } = app;
  const pos = repo.get('positions', positionId);
  const direct = app.can('directEquipment');
  const fields = [
    { name: 'modelId', label: t('common.model'), type: 'select', required: true, options: modelOptions(app, pos.kind) },
    { name: 'serial', label: t('common.serial'), type: 'text', required: true },
    { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
    { name: 'cost', label: t('replace.cost'), type: 'number', help: t('replace.costHelp') },
  ];
  if (!direct) fields.push({ name: 'note', label: t('common.note'), type: 'textarea' });
  const v = await app.form({ title: direct ? t('replace.installTitle') : t('replace.requestInstallTitle'), body: direct ? '' : html`<p class="warn-note">${t('replace.needsApproval')}</p>`, fields, submitLabel: direct ? t('replace.installTitle') : t('common.submit') });
  if (!v) return;
  await submit(app, 'equipment.create', 'create_equipment', { positionId: pos.id, modelId: v.modelId, serial: v.serial, reason: v.reason, cost: cost(v.cost) }, v.note, 'replace.installed');
}

export async function transferDialog(app, equipmentId) {
  const { repo, t } = app;
  const eq = repo.get('equipment', equipmentId);
  const type = repo.get('models', eq.modelId).type;
  const targets = repo.where('positions', (p) => p.kind === type && !H.currentEquipment(repo, p.id));
  if (!targets.length) { app.toast(t('replace.noTargets'), 'err'); return; }
  const direct = app.can('directEquipment');
  const fields = [
    { name: 'toPositionId', label: t('replace.target'), type: 'select', required: true, placeholder: t('common.choose'), options: targets.map((p) => ({ value: p.id, label: p.code })) },
    { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
  ];
  if (!direct) fields.push({ name: 'note', label: t('common.note'), type: 'textarea' });
  const v = await app.form({ title: direct ? t('replace.transferTitle') : t('replace.requestTransferTitle'), body: direct ? '' : html`<p class="warn-note">${t('replace.needsApproval')}</p>`, fields, submitLabel: direct ? t('replace.transferTitle') : t('common.submit') });
  if (!v) return;
  await submit(app, 'equipment.transfer', 'transfer_equipment', { equipmentId, toPositionId: v.toPositionId, reason: v.reason }, v.note, 'replace.transferred');
}
```

**File:** `js/ui/views/approvals.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { userName, hrefFor } from './common.js';

export const title = (app) => app.t('approvals.title');

function details(app, a) {
  const { repo, t, i18n } = app;
  const p = a.payload;
  const model = (id) => { const m = repo.get('models', id); return m ? `${m.manufacturer} ${m.model}` : '—'; };
  const pos = repo.get('positions', a.positionId);
  const rows = [[t('common.position'), html`<a class="mono" href="${hrefFor(pos)}">${pos?.code}</a>`]];
  if (a.type === 'replace_equipment') {
    const old = repo.get('equipment', repo.where('installations', (i) => i.positionId === a.positionId && !i.to)[0]?.equipmentId);
    rows.push([t('approvals.current'), old ? html`<a class="mono" href="#/units/${old.id}">${old.serial}</a>` : '—']);
    rows.push([t('approvals.newUnit'), html`${model(p.modelId)} · <span class="mono">${p.serial}</span>`]);
    rows.push([t('replace.disposition'), t(`replace.dispositions.${p.disposition}`)]);
    if (p.woId) { const wo = repo.get('workOrders', p.woId); rows.push([t('approvals.linkedWo'), html`<a class="mono" href="#/work-orders/${p.woId}">${wo?.number}</a>`]); }
  }
  if (a.type === 'create_equipment') rows.push([t('approvals.newUnit'), html`${model(p.modelId)} · <span class="mono">${p.serial}</span>`]);
  if (a.type === 'transfer_equipment') {
    const e = repo.get('equipment', p.equipmentId);
    rows.push([t('profile.unit'), html`<span class="mono">${e?.serial}</span>`]);
  }
  if (p.cost !== undefined) rows.push([t('replace.cost'), i18n.money(p.cost)]);
  rows.push([t('common.reason'), p.reason]);
  if (a.note) rows.push([t('common.note'), a.note]);
  return html`<dl class="dl">${rows.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>`;
}

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const tab = query.tab === 'decided' ? 'decided' : 'pending';
  const all = repo.all('approvals');
  const pending = all.filter((a) => a.status === 'pending');
  const list = (tab === 'pending' ? pending : all.filter((a) => a.status !== 'pending')).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  const canDecide = app.can('approveEquipment');
  const tone = { pending: 'warn', approved: 'ok', rejected: 'danger' };
  return html`<div class="page-head"><div><h1>${t('approvals.title')}</h1><div class="sub">${t('approvals.sub')}</div></div></div>
  ${tabsNav([['pending', `${t('approvals.pending')} (${pending.length})`], ['decided', t('approvals.decided')]], tab, '#/approvals')}
  <div class="approval-list">${list.length ? list.map((a) => card({
    title: t(`approvals.type.${a.type}`), icon: 'user-check', actions: pill(t(`approvals.status.${a.status}`), tone[a.status]),
    body: html`<p class="muted small">${t('approvals.requestedBy', { name: userName(app, a.requestedBy) })} · ${i18n.dateTime(a.requestedAt)}</p>${details(app, a)}
      ${a.status !== 'pending' ? html`<p class="muted small" style="margin-top:var(--sp-3)">${t('approvals.decidedBy', { status: t(`approvals.status.${a.status}`), name: userName(app, a.decidedBy) })} · ${i18n.dateTime(a.decidedAt)}${a.decisionNote ? html` · “${a.decisionNote}”` : ''}</p>` : ''}
      ${a.status === 'pending' ? (canDecide
        ? html`<div class="btn-row"><button class="btn btn-primary" type="button" data-action="approve" data-id="${a.id}">${icon('check', 16)}${t('common.approve')}</button><button class="btn" type="button" data-action="reject" data-id="${a.id}">${icon('ban', 16)}${t('common.reject')}</button></div>`
        : html`<p class="warn-note" style="margin-top:var(--sp-3)">${icon('clock', 14)}${t('approvals.waiting')}</p>`) : ''}`,
  })) : html`<div class="card empty-state">${t('approvals.none')}</div>`}</div>`;
}

export const actions = {
  async approve(app, el) {
    const v = await app.form({ title: app.t('approvals.approveTitle'), submitLabel: app.t('common.approve'), fields: [{ name: 'note', label: app.t('approvals.decision'), type: 'textarea' }] });
    if (v && app.run('approval.decide', { approvalId: el.dataset.id, decision: 'approved', note: v.note }).ok) app.toast(app.t('approvals.approved'));
  },
  async reject(app, el) {
    const v = await app.form({ title: app.t('approvals.rejectTitle'), danger: true, submitLabel: app.t('common.reject'), fields: [{ name: 'note', label: app.t('approvals.decision'), type: 'textarea', required: true }] });
    if (v && app.run('approval.decide', { approvalId: el.dataset.id, decision: 'rejected', note: v.note }).ok) app.toast(app.t('approvals.rejected'));
  },
};
```

**File:** `js/ui/views/scan.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { extractId, qrHash, resolveQr } from '../../domain/qr.js';
import * as H from '../../domain/hierarchy.js';

let stream = null;
let raf = null;
function stop() {
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  stream?.getTracks().forEach((tr) => tr.stop());
  stream = null;
}
if (typeof window !== 'undefined') window.addEventListener('hashchange', stop);

function go(app, raw) {
  const id = extractId(raw);
  if (!resolveQr(app.repo, id)) { app.toast(app.t('scan.notFound'), 'err'); return; }
  stop();
  app.navigate(qrHash(id));
}

export const title = (app) => app.t('scan.title');

export function render(app) {
  const { repo, t } = app;
  const supported = typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
  const invs = H.subtree(repo, null).filter((p) => p.kind === 'inverter').slice(0, 3);
  const samples = [...invs.map((p) => [p.id, p.code]), ...invs.slice(0, 2).map((p) => { const e = H.currentEquipment(repo, p.id); return [e.id, e.serial]; })];
  return html`<div class="page-head"><div><h1>${t('scan.title')}</h1><div class="sub">${t('scan.sub')}</div></div></div>
  <div class="grid-2">
    ${card({ title: t('scan.camera'), icon: 'camera', body: supported
      ? html`<video class="scan" id="scan-video" playsinline muted></video><div class="btn-row"><button class="btn btn-primary" type="button" data-action="camera">${icon('camera', 16)}${t('scan.camera')}</button><button class="btn" type="button" data-action="stopCamera">${t('scan.stop')}</button></div>`
      : html`<p class="muted">${t('scan.unsupported')}</p>` })}
    ${card({ title: t('scan.manual'), icon: 'qr-code', body: html`<form class="stack" data-submit="manual"><label class="sr-only" for="scan-code">${t('scan.manual')}</label><input class="input" id="scan-code" name="code" autocomplete="off" placeholder="pos_… / eq_… / https://…#/q/…"><div><button class="btn btn-primary" type="submit">${t('scan.go')}</button></div></form>
      <h3 class="section-title small">${t('scan.demo')}</h3><div class="demo-list">${samples.map(([id, label]) => html`<button class="btn btn-sm" type="button" data-action="simulate" data-id="${id}">${icon('qr-code', 14)}<span class="mono">${label}</span></button>`)}</div>` })}
  </div>`;
}

export const actions = {
  async camera(app) {
    try {
      stop();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const video = document.getElementById('scan-video');
      video.srcObject = stream;
      await video.play();
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const tick = async () => {
        if (!stream) return;
        try {
          const codes = await detector.detect(video);
          if (codes.length) { go(app, codes[0].rawValue); return; }
        } catch { /* frame not ready */ }
        raf = requestAnimationFrame(tick);
      };
      tick();
    } catch { stop(); app.toast(app.t('scan.cameraError'), 'err'); }
  },
  stopCamera() { stop(); },
  manual(app, form) { go(app, new FormData(form).get('code')); },
  simulate(app, el) { go(app, el.dataset.id); },
};
```

**File:** `js/ui/views/q.js`

```js
import { html } from '../html.js';
import { resolveQr } from '../../domain/qr.js';
import { hrefFor, notFound } from './common.js';

// QR landing route. In production this sits behind authentication; the id is immutable.
export const title = (app) => app.t('scan.opening');

export function render(app, { id }) {
  const r = resolveQr(app.repo, id);
  if (!r) return notFound(app);
  const href = r.type === 'position' ? hrefFor(r.record) : `#/units/${r.record.id}`;
  queueMicrotask(() => location.replace(href));
  return html`<div class="empty-state" role="status">${app.t('scan.opening')}</div>`;
}
```

- [ ] Create the files.
- [ ] Commit: `feat(views): approvals, QR scan with camera fallback, QR resolver, equipment dialogs`.

### Task 13: Profile and dashboard updates

**File:** `js/ui/views/position.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { statusBadge, statusInfo, pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { dataTable } from '../components/table.js';
import { lifecycleEvents } from '../../domain/lifecycle.js';
import { crumbs, auditTimeline, hrefFor, notFound, editButton, editPosition, installationTable, byAtDesc, woTable, qrPanel, lifecycleList } from './common.js';
import { replaceDialog, installDialog } from './equipmentActions.js';

const UNIT_KINDS = ['inverter', 'module'];

export const title = (app, { id }) => app.repo.get('positions', id)?.code || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t } = app;
  const p = repo.get('positions', id);
  if (!p) return notFound(app);
  if (p.kind === 'site' || p.kind === 'block') { queueMicrotask(() => location.replace(hrefFor(p))); return ''; }
  const eq = H.currentEquipment(repo, p.id);
  const m = eq && repo.get('models', eq.modelId);
  const kids = H.childrenOf(repo, p.id);
  const tabs = [['overview', t('common.overview')], ...(kids.length ? [['contents', t('common.contents')]] : []), ['workorders', t('wo.workOrders')],
    ...(eq ? [['lifecycle', t('lifecycle.title')]] : []), ...(UNIT_KINDS.includes(p.kind) ? [['qr', t('qr.title')]] : []), ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const btns = [];
  if (app.can('createWO')) btns.push(html`<a class="btn btn-primary" href="#/work-orders/new?position=${p.id}">${icon('alert-triangle', 16)}${t('profile.reportFault')}</a>`);
  if (eq && app.can('editRecords')) btns.push(html`<button class="btn" type="button" data-action="changeStatus" data-id="${eq.id}">${icon('wrench', 16)}${t('profile.changeStatus')}</button>`);
  if (UNIT_KINDS.includes(p.kind) && eq) btns.push(html`<button class="btn" type="button" data-action="replace" data-id="${p.id}">${icon('repeat', 16)}${t('profile.replace')}</button>`);
  if (UNIT_KINDS.includes(p.kind) && !eq) btns.push(html`<button class="btn" type="button" data-action="install" data-id="${p.id}">${icon('plus', 16)}${t('profile.install')}</button>`);
  btns.push(editButton(app, p.id));
  const head = html`${crumbs(app, p)}<div class="page-head"><div><h1 class="mono">${p.code}</h1><div class="sub">${pill(t(`kind.${p.kind}`), 'info')}<span>${p.name}</span>${eq ? statusBadge(app, eq.status) : statusBadge(app, 'empty')}</div></div><div class="page-actions">${btns}</div></div>${tabsNav(tabs, tab, `#/positions/${p.id}`)}`;
  let body;
  if (tab === 'contents') body = contents(app, p, kids);
  else if (tab === 'workorders') {
    const ids = new Set(H.subtree(repo, p.id).map((x) => x.id));
    body = woTable(app, repo.where('workOrders', (w) => ids.has(w.positionId)), `pos-wo-${p.id}`);
  } else if (tab === 'lifecycle') body = card({ title: t('lifecycle.title'), icon: 'history', body: lifecycleList(app, lifecycleEvents(repo, eq.id)) });
  else if (tab === 'qr') body = qrPanel(app, p.id, p.code, t('qr.positionHelp'));
  else if (tab === 'history') body = history(app, p);
  else body = overview(app, p, eq, m);
  return html`${head}${body}`;
}

function overview(app, p, eq, m) {
  const { repo, t, i18n } = app;
  const inWarranty = eq && eq.warrantyEnd >= app.clock.todayIso();
  const unit = eq
    ? html`<dl class="dl">
      <dt>${t('common.manufacturer')}</dt><dd>${m.manufacturer}</dd>
      <dt>${t('common.model')}</dt><dd>${m.model}</dd>
      <dt>${t('common.serial')}</dt><dd><a class="mono" href="#/units/${eq.id}">${eq.serial}</a></dd>
      <dt>${t('common.status')}</dt><dd>${statusBadge(app, eq.status)}</dd>
      <dt>${t('common.installed')}</dt><dd>${i18n.date(H.currentInstallation(repo, p.id).from)}</dd>
      <dt>${t('common.warrantyUntil')}</dt><dd>${i18n.date(eq.warrantyEnd)} ${pill(inWarranty ? t('common.inWarranty') : t('common.outOfWarranty'), inWarranty ? 'ok' : 'neutral')}</dd>
      <dt>${t('common.purchaseCost')}</dt><dd class="mono">${i18n.money(eq.purchaseCost)}</dd></dl>`
    : html`<div class="empty-state">${t('profile.noUnit')}</div>`;
  const specs = [];
  const add = (k, v) => specs.push(html`<dt>${k}</dt><dd>${v}</dd>`);
  const c = H.countByKind(repo, p.id);
  if (p.kind === 'inverter' && m) { add(t('profile.ratedKw'), `${m.ratedKw} kW`); add(t('profile.mppts'), m.mppts); }
  if (['inverter', 'mppt', 'string'].includes(p.kind)) {
    add(t('profile.dcKwp'), `${i18n.num(H.kwp(repo, p.id), { maximumFractionDigits: 2 })} kWp`);
    if (c.string && p.kind !== 'string') add(t('profile.strings'), c.string);
    if (c.module) add(t('profile.modules'), c.module);
  }
  if (p.kind === 'module' && m) {
    add(t('profile.moduleWp'), `${m.wp} Wp`);
    if (eq.flashPmax) add(t('profile.flashPmax'), `${i18n.num(eq.flashPmax, { minimumFractionDigits: 1 })} W`);
  }
  add(t('common.notes'), p.notes || '—');
  return html`<div class="grid-2">${card({ title: t('profile.installedUnit'), icon: 'cpu', body: unit })}${card({ title: t('profile.specs'), icon: 'zap', body: html`<dl class="dl">${specs}</dl>` })}</div>`;
}

function contents(app, p, kids) {
  const { repo, t, i18n } = app;
  const rows = kids.map((k) => {
    const e = H.currentEquipment(repo, k.id);
    return { id: k.id, kind: k.kind, code: k.code, name: k.name, status: e?.status || (UNIT_KINDS.includes(k.kind) ? 'empty' : null), kwp: H.kwp(repo, k.id) };
  });
  const cols = [
    { key: 'code', label: t('common.code'), render: (r) => html`<a class="mono" href="#/positions/${r.id}">${r.code}</a>` },
    { key: 'name', label: t('common.name') },
    { key: 'kind', label: t('common.kind'), text: (r) => t(`kind.${r.kind}`) },
    { key: 'status', label: t('common.status'), text: (r) => (r.status ? statusInfo(app, r.status).label : ''), render: (r) => (r.status ? statusBadge(app, r.status) : '—') },
    { key: 'kwp', label: 'kWp', num: true, render: (r) => i18n.num(r.kwp, { maximumFractionDigits: 2 }) },
  ];
  const id = `contents-${p.id}`;
  return html`<section class="card flush">${dataTable(app, { id, columns: cols, rows, state: app.tableState(id, { sort: 'code' }) })}</section>`;
}

function history(app, p) {
  const { repo, t } = app;
  const ins = repo.all('installations').filter((i) => i.positionId === p.id);
  const ids = new Set([p.id, ...ins.map((i) => i.equipmentId)]);
  const entries = repo.all('audit').filter((a) => ids.has(a.entityId) || a.positionId === p.id).sort(byAtDesc);
  return html`<div class="grid-2">${card({ title: t('profile.installHistory'), icon: 'layers', body: installationTable(app, ins, 'unit') })}${card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, entries) })}</div>`;
}

export const actions = {
  async changeStatus(app, el) {
    const { t } = app;
    const eq = app.repo.get('equipment', el.dataset.id);
    const pos = H.currentPosition(app.repo, eq.id);
    const values = await app.form({
      title: t('profile.changeStatus'),
      fields: [
        { name: 'status', label: t('profile.newStatus'), type: 'select', required: true, placeholder: t('common.choose'),
          options: app.settings().statuses.filter((s) => s.id !== eq.status).map((s) => ({ value: s.id, label: statusInfo(app, s.id).label })) },
        { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
      ],
    });
    if (!values) return;
    const r = app.run('equipment.setStatus', { equipmentId: eq.id, status: values.status, reason: values.reason });
    if (!r.ok) return;
    app.toast(t('profile.statusChanged'));
    const f = r.result?.followUp;
    if (f === 'auto') app.toast(t('wo.autoCreated', { number: r.result.woNumber }));
    if (f === 'existing') app.toast(t('wo.existing'));
    if (f === 'ask' && pos && app.can('createWO') && await app.confirm({ title: t('wo.askCreate'), body: t('wo.askCreateBody'), confirmLabel: t('wo.create') })) {
      app.navigate(`#/work-orders/new?position=${pos.id}`);
    }
  },
  replace: (app, el) => replaceDialog(app, el.dataset.id),
  install: (app, el) => installDialog(app, el.dataset.id),
  edit: (app, el) => editPosition(app, el.dataset.id),
};
```

**File:** `js/ui/views/unit.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { statusBadge, pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { lifecycleEvents } from '../../domain/lifecycle.js';
import { auditTimeline, hrefFor, notFound, installationTable, byAtDesc, woTable, qrPanel, lifecycleList } from './common.js';
import { transferDialog } from './equipmentActions.js';

export const title = (app, { id }) => app.repo.get('equipment', id)?.serial || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t, i18n } = app;
  const e = repo.get('equipment', id);
  if (!e) return notFound(app);
  const m = repo.get('models', e.modelId);
  const pos = H.currentPosition(repo, e.id);
  const tabs = [['overview', t('common.overview')], ['lifecycle', t('lifecycle.title')], ['workorders', t('wo.workOrders')], ['qr', t('qr.title')], ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const btns = [];
  if (pos) btns.push(html`<a class="btn" href="${hrefFor(pos)}">${t('profile.openPosition')}</a>`);
  if (e.lifecycle !== 'scrapped' && app.can('editRecords')) btns.push(html`<button class="btn" type="button" data-action="transfer" data-id="${e.id}">${icon('arrow-right-left', 16)}${t('profile.transfer')}</button>`);
  const head = html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/equipment">${t('nav.equipment')}</a>${icon('chevron-right', 12)}<span aria-current="page">${e.serial}</span></nav>
  <div class="page-head"><div><h1 class="mono">${e.serial}</h1><div class="sub">${pill(t('profile.unit'), 'info')}<span>${m.manufacturer} ${m.model}</span>${statusBadge(app, e.status)}${pill(t(`lifecycle.${e.lifecycle}`), 'neutral')}</div></div>
    <div class="page-actions">${btns}</div></div>${tabsNav(tabs, tab, `#/units/${e.id}`)}`;
  if (tab === 'lifecycle') return html`${head}${card({ title: t('lifecycle.title'), icon: 'history', body: lifecycleList(app, lifecycleEvents(repo, e.id)) })}`;
  if (tab === 'workorders') return html`${head}${woTable(app, repo.where('workOrders', (w) => w.equipmentId === e.id), `unit-wo-${e.id}`)}`;
  if (tab === 'qr') return html`${head}${qrPanel(app, e.id, e.serial, t('qr.unitHelp'))}`;
  if (tab === 'history') return html`${head}${card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, repo.all('audit').filter((a) => a.entityId === e.id).sort(byAtDesc)) })}`;
  const ins = repo.all('installations').filter((i) => i.equipmentId === e.id);
  const link = (uid) => { const u = uid && repo.get('equipment', uid); return u ? html`<a class="mono" href="#/units/${u.id}">${u.serial}</a>` : '—'; };
  return html`${head}<div class="grid-2">
    ${card({ title: t('common.details'), icon: 'cpu', body: html`<dl class="dl">
      <dt>${t('common.manufacturer')}</dt><dd>${m.manufacturer}</dd>
      <dt>${t('common.model')}</dt><dd>${m.model}</dd>
      <dt>${t('common.serial')}</dt><dd class="mono">${e.serial}</dd>
      <dt>${t('common.lifecycle')}</dt><dd>${t(`lifecycle.${e.lifecycle}`)}</dd>
      <dt>${t('common.status')}</dt><dd>${statusBadge(app, e.status)}</dd>
      <dt>${t('profile.currentPosition')}</dt><dd>${pos ? html`<a class="mono" href="${hrefFor(pos)}">${pos.code}</a>` : t('profile.notInstalled')}</dd>
      <dt>${t('common.warrantyUntil')}</dt><dd>${i18n.date(e.warrantyEnd)}</dd>
      <dt>${t('common.purchaseCost')}</dt><dd class="mono">${i18n.money(e.purchaseCost)}</dd>
      ${e.replacesId ? html`<dt>${t('profile.replaces')}</dt><dd>${link(e.replacesId)}</dd>` : ''}
      ${e.replacedById ? html`<dt>${t('profile.replacedBy')}</dt><dd>${link(e.replacedById)}</dd>` : ''}</dl>` })}
    ${card({ title: t('profile.installHistory'), icon: 'layers', body: installationTable(app, ins, 'position') })}
  </div>`;
}

export const actions = { transfer: (app, el) => transferDialog(app, el.dataset.id) };
```

**File:** `js/ui/views/block.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { kpiTile, card } from '../components/cards.js';
import { orderedCounts } from '../components/badge.js';
import { statusPanel } from '../components/statusPanel.js';
import { tabsNav } from '../components/tabs.js';
import { crumbs, auditTimeline, notFound, editButton, editPosition, invertersTable, byAtDesc, woTable, qrPanel } from './common.js';

export const title = (app, { id }) => app.repo.get('positions', id)?.code || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t, i18n } = app;
  const b = repo.get('positions', id);
  if (!b || b.kind !== 'block') return notFound(app);
  const site = H.siteOf(repo, b.id);
  const tabs = [['overview', t('common.overview')], ['workorders', t('wo.workOrders')], ['qr', t('qr.title')], ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const report = app.can('createWO') ? html`<a class="btn btn-primary" href="#/work-orders/new?position=${b.id}">${icon('alert-triangle', 16)}${t('profile.reportFault')}</a>` : '';
  const head = html`${crumbs(app, b)}<div class="page-head"><div><h1 class="mono">${b.code}</h1><div class="sub"><span>${b.name}</span>·<a href="#/sites/${site.id}">${site.name}</a></div></div><div class="page-actions">${report}${editButton(app, b.id)}</div></div>${tabsNav(tabs, tab, `#/blocks/${b.id}`)}`;
  const ids = new Set(H.subtree(repo, b.id).map((p) => p.id));
  if (tab === 'workorders') return html`${head}${woTable(app, repo.where('workOrders', (w) => ids.has(w.positionId)), `block-wo-${b.id}`)}`;
  if (tab === 'qr') return html`${head}${qrPanel(app, b.id, b.code, t('qr.positionHelp'))}`;
  if (tab === 'history') {
    const entries = repo.all('audit').filter((a) => ids.has(a.positionId) || a.entityId === b.id).sort(byAtDesc);
    return html`${head}${card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, entries) })}`;
  }
  const c = H.countByKind(repo, b.id);
  const inv = orderedCounts(app, H.statusCounts(repo, b.id, 'inverter'));
  return html`${head}
  <section class="kpi-grid">
    ${kpiTile({ label: t('dash.inverters'), value: i18n.num(c.inverter), icon: 'zap' })}
    ${kpiTile({ label: t('dash.modules'), value: c.module ? i18n.num(c.module) : '—', icon: 'grid', sub: c.module ? t('dash.modulesSub') : t('sites.notTracked') })}
    ${kpiTile({ label: t('dash.capacity'), value: `${i18n.num(H.kwp(repo, b.id), { maximumFractionDigits: 0 })} kWp`, icon: 'sun' })}
  </section>
  <div class="grid-2">
    ${card({ title: t('common.details'), icon: 'layers', body: html`<dl class="dl">
      <dt>${t('common.code')}</dt><dd class="mono">${b.code}</dd>
      <dt>${t('common.name')}</dt><dd>${b.name}</dd>
      <dt>${t('common.site')}</dt><dd><a href="#/sites/${site.id}">${site.code} · ${site.name}</a></dd>
      <dt>${t('common.notes')}</dt><dd>${b.notes || '—'}</dd></dl>` })}
    ${card({ title: t('dash.statusTitle'), icon: 'zap', body: statusPanel(app, inv, t('dash.inverters')) })}
  </div>
  <h2 class="section-title">${t('dash.inverters')}</h2>
  ${invertersTable(app, b.id, `block-inv-${b.id}`)}`;
}

export const actions = { edit: (app, el) => editPosition(app, el.dataset.id) };
```

**File:** `js/ui/views/dashboard.js`

```js
import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { kpiTile, card } from '../components/cards.js';
import { statusBadge, statusBar, orderedCounts } from '../components/badge.js';
import { statusPanel } from '../components/statusPanel.js';
import { woStatusBadge, priorityBadge } from '../components/woBadges.js';
import { auditTimeline, hrefFor, byAtDesc } from './common.js';
import { ACTIVE, isOverdue } from '../../domain/workorders.js';
import { isLowStock } from '../../domain/inventory.js';

let siteFilter = '';
const SEVERITY = { not_working: 0, out_of_service: 1, in_maintenance: 2 };

export const title = (app) => app.t('nav.dashboard');

export function render(app) {
  const { repo, t, i18n } = app;
  const sites = H.childrenOf(repo, null);
  const root = sites.some((s) => s.id === siteFilter) ? siteFilter : null;
  const counts = H.countByKind(repo, root);
  const inv = orderedCounts(app, H.statusCounts(repo, root, 'inverter'));
  const get = (id) => inv.find(([k]) => k === id)?.[1] || 0;
  const capacity = root ? H.kwp(repo, root) : sites.reduce((s, x) => s + H.kwp(repo, x.id), 0);
  const sq = root ? `&site=${root}` : '';
  const n = (v) => i18n.num(v);
  const today = app.clock.todayIso();
  const wos = repo.where('workOrders', (w) => !root || w.siteId === root);
  const active = wos.filter((w) => ACTIVE.includes(w.status));
  const overdue = active.filter((w) => isOverdue(w, today));
  const unassigned = active.filter((w) => w.status === 'open');
  const pending = repo.where('approvals', (a) => a.status === 'pending' && (!root || a.siteId === root));
  const low = repo.all('parts').filter((p) => isLowStock(repo, p));
  const attention = H.subtree(repo, root).filter((p) => p.kind === 'inverter')
    .map((p) => ({ p, e: H.currentEquipment(repo, p.id) }))
    .filter((x) => x.e && x.e.status !== 'operational')
    .sort((a, b) => (SEVERITY[a.e.status] ?? 9) - (SEVERITY[b.e.status] ?? 9) || a.p.code.localeCompare(b.p.code, undefined, { numeric: true }));
  const recent = repo.all('audit').filter((a) => !root || a.siteId === root).sort(byAtDesc).slice(0, 8);
  const recentWos = [...active].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)).slice(0, 6);

  const attentionBody = attention.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.position')}</th><th>${t('common.model')}</th><th>${t('common.status')}</th></tr></thead><tbody>${attention.slice(0, 8).map(({ p, e }) =>
      html`<tr><td><a class="mono" href="${hrefFor(p)}">${p.code}</a></td><td>${repo.get('models', e.modelId)?.model}</td><td>${statusBadge(app, e.status)}</td></tr>`)}</tbody></table></div>
      ${attention.length > 8 ? html`<p><a href="#/equipment?type=inverter&status=attention${sq}">${t('common.viewAll')} (${n(attention.length)})</a></p>` : ''}`
    : html`<div class="empty-state">${t('dash.allOk')}</div>`;
  const wosBody = recentWos.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('wo.number')}</th><th>${t('wo.title')}</th><th>${t('wo.priority')}</th><th>${t('common.status')}</th></tr></thead><tbody>${recentWos.map((w) =>
      html`<tr><td><a class="mono" href="#/work-orders/${w.id}">${w.number}</a></td><td>${w.title}<br><span class="muted small mono">${repo.get('positions', w.positionId)?.code}</span></td><td>${priorityBadge(app, w.priority)}</td><td>${woStatusBadge(app, w.status)}</td></tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('wo.none')}</div>`;
  const sitesBody = html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.code')}</th><th>${t('common.city')}</th><th class="num">kWp</th><th class="num">${t('dash.inverters')}</th><th>${t('common.status')}</th></tr></thead><tbody>${sites.map((s) =>
    html`<tr><td><a class="mono" href="#/sites/${s.id}">${s.code}</a></td><td>${s.city}</td><td class="num">${i18n.num(H.kwp(repo, s.id), { maximumFractionDigits: 0 })}</td><td class="num">${n(H.countByKind(repo, s.id).inverter)}</td><td>${statusBar(app, orderedCounts(app, H.statusCounts(repo, s.id, 'inverter')))}</td></tr>`)}</tbody></table></div>`;

  return html`
  <div class="page-head">
    <div><h1>${t('nav.dashboard')}</h1><div class="sub">${root ? repo.get('positions', root).name : t('dash.company', { name: app.org().name })}</div></div>
    <div class="page-actions"><label class="sr-only" for="dash-site">${t('common.site')}</label>
      <select class="select" id="dash-site" data-change="site"><option value="">${t('dash.allSites')}</option>${sites.map((s) =>
        html`<option value="${s.id}" ${s.id === root ? 'selected' : ''}>${s.code} · ${s.name}</option>`)}</select></div>
  </div>
  <section class="kpi-grid" aria-label="${t('dash.assets')}">
    ${root ? '' : kpiTile({ label: t('dash.sites'), value: n(counts.site), icon: 'map-pin', href: '#/sites' })}
    ${kpiTile({ label: t('dash.blocks'), value: n(counts.block), icon: 'layers', href: root ? `#/sites/${root}?tab=blocks` : '#/sites' })}
    ${kpiTile({ label: t('dash.inverters'), value: n(counts.inverter), icon: 'zap', href: `#/equipment?type=inverter${sq}` })}
    ${kpiTile({ label: t('dash.modules'), value: n(counts.module), icon: 'grid', href: `#/equipment?type=module${sq}`, sub: t('dash.modulesSub') })}
    ${kpiTile({ label: t('dash.capacity'), value: `${i18n.num(capacity / 1000, { maximumFractionDigits: 2 })} MWp`, icon: 'sun' })}
  </section>
  <section class="kpi-grid" aria-label="${t('dash.statusTitle')}">
    ${kpiTile({ label: t('status.operational'), value: n(get('operational')), icon: 'circle-check', tone: 'ok', href: `#/equipment?type=inverter&status=operational${sq}` })}
    ${kpiTile({ label: t('status.in_maintenance'), value: n(get('in_maintenance')), icon: 'wrench', tone: 'warn', href: `#/equipment?type=inverter&status=in_maintenance${sq}` })}
    ${kpiTile({ label: t('status.not_working'), value: n(get('not_working')), icon: 'circle-x', tone: 'danger', href: `#/equipment?type=inverter&status=not_working${sq}` })}
    ${kpiTile({ label: t('status.out_of_service'), value: n(get('out_of_service')), icon: 'circle-pause', href: `#/equipment?type=inverter&status=out_of_service${sq}` })}
  </section>
  <section class="kpi-grid" aria-label="${t('dash.maintenance')}">
    ${kpiTile({ label: t('dash.openWos'), value: n(active.length), icon: 'wrench', href: '#/work-orders?filter=open' })}
    ${kpiTile({ label: t('dash.overdueWos'), value: n(overdue.length), icon: 'clock', tone: overdue.length ? 'danger' : undefined, href: '#/work-orders?filter=overdue' })}
    ${kpiTile({ label: t('dash.unassignedWos'), value: n(unassigned.length), icon: 'user-check', tone: unassigned.length ? 'warn' : undefined, href: '#/work-orders?filter=unassigned' })}
    ${kpiTile({ label: t('dash.pendingApprovals'), value: n(pending.length), icon: 'clipboard-check', href: '#/approvals' })}
    ${kpiTile({ label: t('dash.lowStock'), value: n(low.length), icon: 'package', tone: low.length ? 'warn' : undefined })}
  </section>
  <div class="grid-3">
    ${card({ title: t('dash.recentWos'), icon: 'wrench', actions: html`<a href="#/work-orders">${t('common.viewAll')}</a>`, body: wosBody })}
    ${card({ title: t('dash.statusTitle'), icon: 'zap', body: statusPanel(app, inv, t('dash.inverters')) })}
  </div>
  <div class="grid-3">
    ${card({ title: t('dash.attention'), icon: 'alert-triangle', body: attentionBody })}
    ${card({ title: t('dash.recent'), icon: 'activity', actions: html`<a href="#/activity">${t('common.viewAll')}</a>`, body: auditTimeline(app, recent) })}
  </div>
  ${root ? '' : card({ title: t('dash.bySite'), icon: 'map-pin', body: sitesBody })}`;
}

export const actions = {
  site(app, el) { siteFilter = el.value; app.renderMain(); },
};
```

- [ ] Create the files, then click through as admin and as an employee. The console must show no errors.
- [ ] Commit: `feat(views): position/unit/block profiles with WOs, lifecycle, QR; dashboard maintenance KPIs`.
