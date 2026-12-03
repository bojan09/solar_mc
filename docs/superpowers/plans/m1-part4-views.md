# M1 Part 4 — Views (Tasks 14–16)

### Task 14: Shared view helpers and the dashboard

**File:** `js/ui/views/common.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { pill, statusBadge, statusBar, orderedCounts } from '../components/badge.js';
import { dataTable } from '../components/table.js';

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

export function auditText(app, a) {
  const params = {};
  for (const [k, v] of Object.entries(a.summary?.params || {})) params[k] = v && typeof v === 'object' && v.t ? app.t(v.t) : v;
  return app.t(a.summary?.key || 'audit.unknown', params);
}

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

// Inverters under any position (site or block), as a sortable/searchable table.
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
```

**File:** `js/ui/views/dashboard.js`

```js
import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { kpiTile, card } from '../components/cards.js';
import { statusBadge, statusBar, orderedCounts } from '../components/badge.js';
import { statusPanel } from '../components/statusPanel.js';
import { auditTimeline, hrefFor, byAtDesc } from './common.js';

let siteFilter = '';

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
  const attention = H.subtree(repo, root).filter((p) => p.kind === 'inverter')
    .map((p) => ({ p, e: H.currentEquipment(repo, p.id) }))
    .filter((x) => x.e && x.e.status !== 'operational')
    .sort((a, b) => a.p.code.localeCompare(b.p.code, undefined, { numeric: true }));
  const recent = repo.all('audit').filter((a) => !root || a.siteId === root).sort(byAtDesc).slice(0, 8);

  const attentionBody = attention.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.position')}</th><th>${t('common.model')}</th><th>${t('common.status')}</th></tr></thead><tbody>${attention.slice(0, 8).map(({ p, e }) =>
      html`<tr><td><a class="mono" href="${hrefFor(p)}">${p.code}</a></td><td>${repo.get('models', e.modelId)?.model}</td><td>${statusBadge(app, e.status)}</td></tr>`)}</tbody></table></div>
      ${attention.length > 8 ? html`<p><a href="#/equipment?type=inverter&status=attention${sq}">${t('common.viewAll')} (${n(attention.length)})</a></p>` : ''}`
    : html`<div class="empty-state">${t('dash.allOk')}</div>`;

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
  <div class="grid-3">
    ${card({ title: t('dash.attention'), icon: 'alert-triangle', body: attentionBody })}
    ${card({ title: t('dash.statusTitle'), icon: 'zap', body: statusPanel(app, inv, t('dash.inverters')) })}
  </div>
  <div class="grid-3">
    ${root ? card({ title: t('dash.blocks'), icon: 'layers', body: html`<a href="#/sites/${root}?tab=blocks">${t('common.viewAll')}</a>` }) : card({ title: t('dash.bySite'), icon: 'map-pin', body: sitesBody })}
    ${card({ title: t('dash.recent'), icon: 'activity', actions: html`<a href="#/activity">${t('common.viewAll')}</a>`, body: auditTimeline(app, recent) })}
  </div>`;
}

export const actions = {
  site(app, el) { siteFilter = el.value; app.renderMain(); },
};
```

- [ ] Create the files.
- [ ] Commit: `feat(views): shared helpers and dashboard`.

### Task 15: Sites, site detail, block detail

**File:** `js/ui/views/sites.js`

```js
import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { dataTable } from '../components/table.js';
import { statusBar, orderedCounts } from '../components/badge.js';

export const title = (app) => app.t('nav.sites');

export function render(app) {
  const { repo, t, i18n } = app;
  const sites = H.childrenOf(repo, null);
  const rows = sites.map((s) => {
    const c = H.countByKind(repo, s.id);
    return { id: s.id, code: s.code, name: s.name, city: s.city, blocks: c.block, inverters: c.inverter, modules: c.module, kwp: H.kwp(repo, s.id), st: orderedCounts(app, H.statusCounts(repo, s.id, 'inverter')) };
  });
  const cols = [
    { key: 'code', label: t('common.code'), render: (r) => html`<a class="mono" href="#/sites/${r.id}">${r.code}</a>` },
    { key: 'name', label: t('common.name') },
    { key: 'city', label: t('common.city') },
    { key: 'kwp', label: 'kWp', num: true, render: (r) => i18n.num(r.kwp, { maximumFractionDigits: 0 }) },
    { key: 'blocks', label: t('dash.blocks'), num: true },
    { key: 'inverters', label: t('dash.inverters'), num: true },
    { key: 'modules', label: t('dash.modules'), num: true, render: (r) => (r.modules ? i18n.num(r.modules) : html`<span class="muted" title="${t('sites.notTracked')}">—</span>`) },
    { key: 'st', label: t('common.status'), sortable: false, searchable: false, render: (r) => statusBar(app, r.st) },
  ];
  return html`<div class="page-head"><div><h1>${t('nav.sites')}</h1><div class="sub">${t('sites.sub', { n: sites.length })}</div></div></div>
  <section class="card flush">${dataTable(app, { id: 'sites', columns: cols, rows, state: app.tableState('sites', { sort: 'code' }) })}</section>`;
}
```

**File:** `js/ui/views/site.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { kpiTile, card } from '../components/cards.js';
import { orderedCounts } from '../components/badge.js';
import { statusPanel } from '../components/statusPanel.js';
import { tabsNav } from '../components/tabs.js';
import { crumbs, auditTimeline, notFound, editButton, editPosition, invertersTable, blocksTable, byAtDesc } from './common.js';

export const title = (app, { id }) => app.repo.get('positions', id)?.name || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t } = app;
  const s = repo.get('positions', id);
  if (!s || s.kind !== 'site') return notFound(app);
  const tabs = [['overview', t('common.overview')], ['blocks', t('dash.blocks')], ['inverters', t('dash.inverters')], ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const head = html`${crumbs(app, s)}<div class="page-head"><div><h1>${s.name}</h1><div class="sub"><span class="mono">${s.code}</span>${icon('map-pin', 14)}<span>${s.city}</span></div></div><div class="page-actions">${editButton(app, s.id)}</div></div>${tabsNav(tabs, tab, `#/sites/${s.id}`)}`;
  let body;
  if (tab === 'blocks') body = blocksTable(app, s.id);
  else if (tab === 'inverters') body = invertersTable(app, s.id, `site-inv-${s.id}`);
  else if (tab === 'history') body = card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, repo.all('audit').filter((a) => a.siteId === s.id).sort(byAtDesc)) });
  else body = overview(app, s);
  return html`${head}${body}`;
}

function overview(app, s) {
  const { repo, t, i18n } = app;
  const c = H.countByKind(repo, s.id);
  const inv = orderedCounts(app, H.statusCounts(repo, s.id, 'inverter'));
  return html`<section class="kpi-grid">
    ${kpiTile({ label: t('dash.blocks'), value: i18n.num(c.block), icon: 'layers', href: `#/sites/${s.id}?tab=blocks` })}
    ${kpiTile({ label: t('dash.inverters'), value: i18n.num(c.inverter), icon: 'zap', href: `#/sites/${s.id}?tab=inverters` })}
    ${kpiTile({ label: t('dash.modules'), value: c.module ? i18n.num(c.module) : '—', icon: 'grid', sub: c.module ? t('dash.modulesSub') : t('sites.notTracked') })}
    ${kpiTile({ label: t('dash.capacity'), value: `${i18n.num(H.kwp(repo, s.id), { maximumFractionDigits: 0 })} kWp`, icon: 'sun' })}
  </section>
  <div class="grid-2">
    ${card({ title: t('common.details'), icon: 'map-pin', body: html`<dl class="dl">
      <dt>${t('common.code')}</dt><dd class="mono">${s.code}</dd>
      <dt>${t('common.name')}</dt><dd>${s.name}</dd>
      <dt>${t('common.city')}</dt><dd>${s.city}</dd>
      <dt>${t('common.address')}</dt><dd>${s.address || '—'}</dd>
      <dt>${t('common.commissioned')}</dt><dd>${i18n.date(s.commissionedAt)}</dd>
      <dt>${t('common.coordinates')}</dt><dd class="mono">${s.lat}, ${s.lng}</dd>
      <dt>${t('common.description')}</dt><dd>${s.description || '—'}</dd></dl>` })}
    ${card({ title: t('dash.statusTitle'), icon: 'zap', body: statusPanel(app, inv, t('dash.inverters')) })}
  </div>`;
}

export const actions = { edit: (app, el) => editPosition(app, el.dataset.id) };
```

**File:** `js/ui/views/block.js`

```js
import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { kpiTile, card } from '../components/cards.js';
import { orderedCounts } from '../components/badge.js';
import { statusPanel } from '../components/statusPanel.js';
import { tabsNav } from '../components/tabs.js';
import { crumbs, auditTimeline, notFound, editButton, editPosition, invertersTable, byAtDesc } from './common.js';

export const title = (app, { id }) => app.repo.get('positions', id)?.code || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t, i18n } = app;
  const b = repo.get('positions', id);
  if (!b || b.kind !== 'block') return notFound(app);
  const site = H.siteOf(repo, b.id);
  const tabs = [['overview', t('common.overview')], ['inverters', t('dash.inverters')], ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const head = html`${crumbs(app, b)}<div class="page-head"><div><h1 class="mono">${b.code}</h1><div class="sub"><span>${b.name}</span>·<a href="#/sites/${site.id}">${site.name}</a></div></div><div class="page-actions">${editButton(app, b.id)}</div></div>${tabsNav(tabs, tab, `#/blocks/${b.id}`)}`;
  if (tab === 'inverters') return html`${head}${invertersTable(app, b.id, `block-inv-${b.id}`)}`;
  if (tab === 'history') {
    const ids = new Set(H.subtree(repo, b.id).map((p) => p.id));
    const entries = repo.all('audit').filter((a) => ids.has(a.positionId) || a.entityId === b.id).sort(byAtDesc);
    return html`${head}${card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, entries) })}`;
  }
  const c = H.countByKind(repo, b.id);
  const inv = orderedCounts(app, H.statusCounts(repo, b.id, 'inverter'));
  return html`${head}
  <section class="kpi-grid">
    ${kpiTile({ label: t('dash.inverters'), value: i18n.num(c.inverter), icon: 'zap', href: `#/blocks/${b.id}?tab=inverters` })}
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
  </div>`;
}

export const actions = { edit: (app, el) => editPosition(app, el.dataset.id) };
```

- [ ] Create the files.
- [ ] Commit: `feat(views): sites list, site and block profiles`.

### Task 16: Equipment, position, unit, activity, search, not found

**File:** `js/ui/views/equipment.js`

```js
import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { dataTable } from '../components/table.js';
import { statusBadge, statusInfo } from '../components/badge.js';

const DEF = { type: 'inverter', site: '', block: '', status: '', manufacturer: '', model: '' };
let f = { ...DEF };
let lastQuery = null;

export const title = (app) => app.t('nav.equipment');

function buildRows(app) {
  const { repo } = app;
  const out = [];
  for (const p of H.subtree(repo, f.block || f.site || null)) {
    if (p.kind !== f.type) continue;
    const e = H.currentEquipment(repo, p.id);
    const m = e && repo.get('models', e.modelId);
    const status = e?.status || 'empty';
    if (f.status === 'attention' ? status === 'operational' : f.status && status !== f.status) continue;
    if (f.manufacturer && m?.manufacturer !== f.manufacturer) continue;
    if (f.model && m?.model !== f.model) continue;
    const anc = H.ancestors(repo, p.id);
    out.push({
      id: p.id, code: p.code,
      site: anc.find((a) => a.kind === 'site')?.code || '',
      block: anc.find((a) => a.kind === 'block')?.code || '',
      inverter: anc.find((a) => a.kind === 'inverter')?.code || '',
      manufacturer: m?.manufacturer || '', model: m?.model || '', serial: e?.serial || '', unitId: e?.id || null,
      status, warrantyEnd: e?.warrantyEnd || '',
    });
  }
  return out;
}

export function render(app, params, query) {
  const { repo, t, i18n } = app;
  const qk = JSON.stringify(query);
  if (qk !== lastQuery) {
    f = { ...DEF };
    for (const k of Object.keys(DEF)) if (query[k] != null) f[k] = query[k];
    lastQuery = qk;
    app.tableState('equipment', { sort: 'code' }).page = 1;
  }
  const sites = H.childrenOf(repo, null);
  const blocks = f.site ? H.childrenOf(repo, f.site) : [];
  const models = repo.all('models').filter((m) => m.type === f.type);
  const manufacturers = [...new Set(models.map((m) => m.manufacturer))];
  const sel = (key, label, opts) => html`<label><span class="sr-only">${label}</span><select class="select" id="eqf-${key}" data-change="filter" data-key="${key}">${opts.map(([v, l]) =>
    html`<option value="${v}" ${String(f[key]) === String(v) ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const toolbar = html`
    ${sel('type', t('common.type'), [['inverter', t('kind.inverter')], ['module', t('kind.module')]])}
    ${sel('site', t('common.site'), [['', t('dash.allSites')], ...sites.map((s) => [s.id, s.code])])}
    ${f.site ? sel('block', t('common.block'), [['', t('equipment.allBlocks')], ...blocks.map((b) => [b.id, b.code])]) : ''}
    ${sel('status', t('common.status'), [['', t('equipment.allStatuses')], ['attention', t('status.attention')], ...app.settings().statuses.map((s) => [s.id, statusInfo(app, s.id).label])])}
    ${sel('manufacturer', t('common.manufacturer'), [['', t('equipment.allManufacturers')], ...manufacturers.map((m) => [m, m])])}
    ${sel('model', t('common.model'), [['', t('equipment.allModels')], ...models.filter((m) => !f.manufacturer || m.manufacturer === f.manufacturer).map((m) => [m.model, m.model])])}`;
  const cols = [
    { key: 'code', label: t('common.position'), render: (r) => html`<a class="mono" href="#/positions/${r.id}">${r.code}</a>` },
    { key: 'site', label: t('common.site') },
    { key: 'block', label: t('common.block') },
    ...(f.type === 'module' ? [{ key: 'inverter', label: t('kind.inverter') }] : []),
    { key: 'manufacturer', label: t('common.manufacturer') },
    { key: 'model', label: t('common.model') },
    { key: 'serial', label: t('common.serial'), render: (r) => (r.unitId ? html`<a class="mono" href="#/units/${r.unitId}">${r.serial}</a>` : '—') },
    { key: 'status', label: t('common.status'), text: (r) => statusInfo(app, r.status).label, render: (r) => statusBadge(app, r.status) },
    { key: 'warrantyEnd', label: t('common.warrantyUntil'), render: (r) => i18n.date(r.warrantyEnd) },
  ];
  return html`<div class="page-head"><div><h1>${t('nav.equipment')}</h1><div class="sub">${t('equipment.sub')}</div></div></div>
  <section class="card flush">${dataTable(app, { id: 'equipment', columns: cols, rows: buildRows(app), state: app.tableState('equipment', { sort: 'code' }), toolbar })}</section>`;
}

export const actions = {
  filter(app, el) {
    const k = el.dataset.key;
    f[k] = el.value;
    if (k === 'site') f.block = '';
    if (k === 'type') { f.manufacturer = ''; f.model = ''; }
    if (k === 'manufacturer') f.model = '';
    app.tableState('equipment').page = 1;
    app.renderMain();
  },
};
```

**File:** `js/ui/views/position.js`

```js
import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { statusBadge, statusInfo, pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { dataTable } from '../components/table.js';
import { crumbs, auditTimeline, hrefFor, notFound, editButton, editPosition, installationTable, byAtDesc } from './common.js';

export const title = (app, { id }) => app.repo.get('positions', id)?.code || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t } = app;
  const p = repo.get('positions', id);
  if (!p) return notFound(app);
  if (p.kind === 'site' || p.kind === 'block') { queueMicrotask(() => location.replace(hrefFor(p))); return ''; }
  const eq = H.currentEquipment(repo, p.id);
  const m = eq && repo.get('models', eq.modelId);
  const kids = H.childrenOf(repo, p.id);
  const tabs = [['overview', t('common.overview')], ...(kids.length ? [['contents', t('common.contents')]] : []), ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const statusBtn = eq && app.can('editRecords')
    ? html`<button class="btn btn-primary" type="button" data-action="changeStatus" data-id="${eq.id}">${icon('wrench', 16)}${t('profile.changeStatus')}</button>` : '';
  const head = html`${crumbs(app, p)}<div class="page-head"><div><h1 class="mono">${p.code}</h1><div class="sub">${pill(t(`kind.${p.kind}`), 'info')}<span>${p.name}</span>${eq ? statusBadge(app, eq.status) : ''}</div></div><div class="page-actions">${statusBtn}${editButton(app, p.id)}</div></div>${tabsNav(tabs, tab, `#/positions/${p.id}`)}`;
  if (tab === 'contents') return html`${head}${contents(app, p, kids)}`;
  if (tab === 'history') return html`${head}${history(app, p)}`;
  return html`${head}${overview(app, p, eq, m)}`;
}

function overview(app, p, eq, m) {
  const { repo, t, i18n } = app;
  const today = app.clock.todayIso();
  const inWarranty = eq && eq.warrantyEnd >= today;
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
  if (p.kind === 'inverter' || p.kind === 'mppt' || p.kind === 'string') {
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
    return { id: k.id, kind: k.kind, code: k.code, name: k.name, status: e?.status || null, kwp: H.kwp(repo, k.id) };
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
    if (r.ok) app.toast(t('profile.statusChanged'));
  },
  edit: (app, el) => editPosition(app, el.dataset.id),
};
```

**File:** `js/ui/views/unit.js`

```js
import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { statusBadge, pill } from '../components/badge.js';
import { auditTimeline, hrefFor, notFound, installationTable, byAtDesc } from './common.js';
import { icon } from '../icons.js';

export const title = (app, { id }) => app.repo.get('equipment', id)?.serial || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const e = repo.get('equipment', id);
  if (!e) return notFound(app);
  const m = repo.get('models', e.modelId);
  const pos = H.currentPosition(repo, e.id);
  const ins = repo.all('installations').filter((i) => i.equipmentId === e.id);
  const entries = repo.all('audit').filter((a) => a.entityId === e.id).sort(byAtDesc);
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/equipment">${t('nav.equipment')}</a>${icon('chevron-right', 12)}<span aria-current="page">${e.serial}</span></nav>
  <div class="page-head"><div><h1 class="mono">${e.serial}</h1><div class="sub">${pill(t('profile.unit'), 'info')}<span>${m.manufacturer} ${m.model}</span>${statusBadge(app, e.status)}</div></div>
    <div class="page-actions">${pos ? html`<a class="btn" href="${hrefFor(pos)}">${t('profile.openPosition')}</a>` : ''}</div></div>
  <div class="grid-2">
    ${card({ title: t('common.details'), icon: 'cpu', body: html`<dl class="dl">
      <dt>${t('common.manufacturer')}</dt><dd>${m.manufacturer}</dd>
      <dt>${t('common.model')}</dt><dd>${m.model}</dd>
      <dt>${t('common.serial')}</dt><dd class="mono">${e.serial}</dd>
      <dt>${t('common.lifecycle')}</dt><dd>${t(`lifecycle.${e.lifecycle}`)}</dd>
      <dt>${t('common.status')}</dt><dd>${statusBadge(app, e.status)}</dd>
      <dt>${t('profile.currentPosition')}</dt><dd>${pos ? html`<a class="mono" href="${hrefFor(pos)}">${pos.code}</a>` : t('profile.notInstalled')}</dd>
      <dt>${t('common.warrantyUntil')}</dt><dd>${i18n.date(e.warrantyEnd)}</dd>
      <dt>${t('common.purchaseCost')}</dt><dd class="mono">${i18n.money(e.purchaseCost)}</dd></dl>` })}
    ${card({ title: t('profile.installHistory'), icon: 'layers', body: installationTable(app, ins, 'position') })}
  </div>
  ${card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, entries) })}`;
}
```

**File:** `js/ui/views/activity.js`

```js
import { html } from '../html.js';
import { dataTable } from '../components/table.js';
import * as H from '../../domain/hierarchy.js';
import { auditText, userName } from './common.js';

const fl = { user: '', site: '' };

export const title = (app) => app.t('nav.activity');

export function render(app) {
  const { repo, t, i18n } = app;
  const sites = H.childrenOf(repo, null);
  const rows = repo.all('audit')
    .filter((a) => (!fl.user || a.actorId === fl.user) && (!fl.site || a.siteId === fl.site))
    .map((a) => ({ ...a, user: userName(app, a.actorId), text: auditText(app, a), site: a.siteId ? repo.get('positions', a.siteId)?.code || '' : '' }));
  const cols = [
    { key: 'at', label: t('common.when'), render: (r) => i18n.dateTime(r.at), searchable: false },
    { key: 'user', label: t('common.user') },
    { key: 'text', label: t('common.summary') },
    { key: 'site', label: t('common.site') },
    { key: 'reason', label: t('common.reason'), render: (r) => r.reason || '—' },
  ];
  const sel = (key, label, opts) => html`<label><span class="sr-only">${label}</span><select class="select" id="act-${key}" data-change="filter" data-key="${key}">${opts.map(([v, l]) =>
    html`<option value="${v}" ${fl[key] === v ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const toolbar = html`${sel('user', t('common.user'), [['', t('activity.allUsers')], ['system', t('common.system')], ...repo.all('users').map((u) => [u.id, u.name])])}${sel('site', t('common.site'), [['', t('dash.allSites')], ...sites.map((s) => [s.id, s.code])])}`;
  return html`<div class="page-head"><div><h1>${t('nav.activity')}</h1><div class="sub">${t('activity.sub')}</div></div></div>
  <section class="card flush">${dataTable(app, { id: 'activity', columns: cols, rows, state: app.tableState('activity', { sort: 'at', dir: 'desc' }), toolbar })}</section>`;
}

export const actions = {
  filter(app, el) { fl[el.dataset.key] = el.value; app.tableState('activity').page = 1; app.renderMain(); },
};
```

**File:** `js/ui/views/search.js`

```js
import { html } from '../html.js';
import { card } from '../components/cards.js';
import { statusBadge, pill } from '../components/badge.js';
import * as H from '../../domain/hierarchy.js';
import { hrefFor } from './common.js';

export const title = (app, _, q) => app.t('search.title', { q: q.q || '' });

export function render(app, _, query) {
  const { repo, t } = app;
  const q = (query.q || '').trim();
  const needle = q.toLowerCase();
  const positions = needle ? repo.all('positions').filter((p) => p.code.toLowerCase().includes(needle) || p.name.toLowerCase().includes(needle)).slice(0, 50) : [];
  const units = needle ? repo.all('equipment').filter((e) => e.serial.toLowerCase().includes(needle)).slice(0, 50) : [];
  const list = (items, row) => (items.length ? html`<ul class="results">${items.map(row)}</ul>` : html`<div class="empty-state">${t('search.none')}</div>`);
  return html`<div class="page-head"><div><h1>${t('search.title', { q })}</h1><div class="sub">${t('search.hint')}</div></div></div>
  <div class="grid-2">
    ${card({ title: t('search.positions'), icon: 'map-pin', body: list(positions, (p) => html`<li>${pill(t(`kind.${p.kind}`), 'info')}<a class="mono" href="${hrefFor(p)}">${p.code}</a><span class="muted">${p.name}</span></li>`) })}
    ${card({ title: t('search.units'), icon: 'cpu', body: list(units, (e) => {
      const pos = H.currentPosition(repo, e.id);
      return html`<li><a class="mono" href="#/units/${e.id}">${e.serial}</a>${statusBadge(app, e.status)}<span class="muted">${pos ? pos.code : t('profile.notInstalled')}</span></li>`;
    }) })}
  </div>`;
}
```

**File:** `js/ui/views/notfound.js`

```js
import { notFound } from './common.js';

export const title = (app) => app.t('notfound.title');
export const render = (app) => notFound(app);
```

- [ ] Create the files. Run `node tools/serve.mjs`, open the app and click through every page. The console should show no errors.
- [ ] Commit: `feat(views): equipment list, position/unit profiles, activity log, search`.
