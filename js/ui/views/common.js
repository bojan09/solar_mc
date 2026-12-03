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
