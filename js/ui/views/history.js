import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { dataTable } from '../components/table.js';
import { chain, verifyChain, fileState, hashOf } from '../../domain/operations.js';
import { downloadCsv } from './importCommon.js';
import { save, dataUrlToBytes, humanSize } from '../exportFile.js';
import { userName } from './common.js';

// Import & Export History: every import and export, newest first. Read-only; there is no way to change a record.
export const title = (app) => app.t('hist.title');
const curQuery = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
const TONE = { success: 'ok', partial: 'warn', failed: 'danger' };

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const all = chain(repo).reverse();
  const check = verifyChain(repo);
  const users = [...new Map(all.map((o) => [o.userId, o.userName || userName(app, o.userId)])).entries()];
  const rows = all.filter((o) => (!q.type || o.type === q.type) && (!q.status || o.status === q.status) && (!q.user || o.userId === q.user) && (!q.from || o.at.slice(0, 10) >= q.from) && (!q.to || o.at.slice(0, 10) <= q.to))
    .map((o) => ({ id: o.id, number: o.number, at: o.at, type: o.type, status: o.status, user: o.userName || userName(app, o.userId), role: o.role, file: o.generatedName || o.fileName || '', format: o.format || '', scope: [...o.scope.sites, ...o.scope.datasets].join(', '),
      processed: o.counts.processed, created: o.counts.created, updated: o.counts.updated, skipped: o.counts.skipped, failed: o.counts.failed, fileState: fileState(repo, o) }));
  const cols = [
    { key: 'number', label: t('bak.number'), render: (r) => html`<a class="mono" href="#/history/${r.id}">${r.number}</a>` },
    { key: 'at', label: t('common.date'), text: (r) => i18n.dateTime(r.at), render: (r) => html`<span class="nowrap">${i18n.dateTime(r.at)}</span>` },
    { key: 'type', label: t('common.type'), text: (r) => t(`hist.type.${r.type}`), render: (r) => t(`hist.type.${r.type}`) },
    { key: 'status', label: t('common.status'), text: (r) => t(`hist.status.${r.status}`), render: (r) => pill(t(`hist.status.${r.status}`), TONE[r.status] || 'neutral') },
    { key: 'user', label: t('common.user') }, { key: 'file', priority: 2, label: t('bak.fileName'), render: (r) => html`<span class="mono small">${r.file || '—'}</span>` }, { key: 'format', priority: 3, label: t('bak.format') },
    { key: 'scope', priority: 3, label: t('hist.scope') },
    { key: 'processed', priority: 3, label: t('hist.processed'), num: true }, { key: 'created', priority: 2, label: t('hist.created'), num: true }, { key: 'updated', priority: 2, label: t('hist.updated'), num: true }, { key: 'skipped', priority: 3, label: t('hist.skipped'), num: true }, { key: 'failed', priority: 2, label: t('hist.failed'), num: true },
  ];
  const sel = (key, label, opts) => html`<div class="field"><label for="hf-${key}">${label}</label><select class="select" id="hf-${key}" data-change="histFilter" data-k="${key}"><option value="">${t('exp.all')}</option>${opts.map(([v, text]) => html`<option value="${v}" ${v === (q[key] || '') ? 'selected' : ''}>${text}</option>`)}</select></div>`;
  const filters = html`<div class="cost-filters">${sel('type', t('common.type'), ['export', 'import'].map((x) => [x, t(`hist.type.${x}`)]))}${sel('status', t('common.status'), ['success', 'partial', 'failed'].map((x) => [x, t(`hist.status.${x}`)]))}${sel('user', t('common.user'), users)}
    <div class="field"><label for="hf-from">${t('costs.from')}</label><input class="input" type="date" id="hf-from" data-change="histFilter" data-k="from" value="${q.from || ''}"></div><div class="field"><label for="hf-to">${t('costs.to')}</label><input class="input" type="date" id="hf-to" data-change="histFilter" data-k="to" value="${q.to || ''}"></div></div>`;
  return html`<div class="page-head"><div><h1>${t('hist.title')}</h1><div class="sub">${t('hist.sub')}</div></div><div class="page-actions">${check.ok ? pill(t('bak.chainOk', { n: check.count }), 'ok') : pill(t('bak.chainBroken', { n: check.brokenAt }), 'danger')}</div></div>
    <section class="card">${filters}</section>
    <section class="card flush">${dataTable(app, { id: 'history', columns: cols, rows, state: app.tableState('history', { sort: 'at', dir: 'desc' }), empty: t('hist.none') })}</section>`;
}

export const actions = {
  histFilter(app, el) {
    const q = curQuery();
    q[el.dataset.k] = el.value;
    app.navigate(`#/history?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`);
  },
};

// ---- detail ----
export const detail = {
  title: (app, { id }) => app.repo.get('operations', id)?.number || app.t('notfound.title'),
  render(app, { id }) {
    const { t, repo, i18n } = app;
    const o = repo.get('operations', id);
    if (!o) return html`<div class="empty-state" role="alert">${t('notfound.title')}</div>`;
    const fs = fileState(repo, o);
    const intact = hashOf(o) === o.hash;
    const dash = (x) => (x === null || x === undefined || x === '' ? '—' : x);
    const list = (a) => (a.length ? a.join(', ') : '—');
    const info = html`<dl class="dl"><dt>${t('hist.opId')}</dt><dd class="mono">${o.number} <span class="muted small">${o.id}</span></dd><dt>${t('common.type')}</dt><dd>${t(`hist.type.${o.type}`)}</dd><dt>${t('common.status')}</dt><dd>${pill(t(`hist.status.${o.status}`), TONE[o.status] || 'neutral')}</dd>
      <dt>${t('hist.performedBy')}</dt><dd>${o.userName || userName(app, o.userId)} · ${t(`role.${o.role}`)}</dd><dt>${t('common.date')}</dt><dd>${i18n.dateTime(o.at)}</dd>
      <dt>${t('hist.original')}</dt><dd class="mono small">${dash(o.fileName)}</dd><dt>${t('hist.generated')}</dt><dd class="mono small">${dash(o.generatedName)}</dd><dt>${t('bak.format')}</dt><dd>${dash(o.format?.toUpperCase())}</dd>
      <dt>${t('hist.sites')}</dt><dd>${list(o.scope.sites)}</dd><dt>${t('hist.blocks')}</dt><dd>${list(o.scope.blocks)}</dd><dt>${t('hist.categories')}</dt><dd>${list(o.scope.categories.map((c) => t(`exp.cat.${c}`)))}</dd>
      <dt>${t('hist.datasets')}</dt><dd>${list(o.scope.datasets.map((d) => (d && t(`exp.ds.${d}`) !== `exp.ds.${d}` ? t(`exp.ds.${d}`) : t(`imp.kinds.${d}`))))}</dd>
      ${Object.keys(o.scope.filters).length ? html`<dt>${t('exp.filters')}</dt><dd>${Object.entries(o.scope.filters).map(([k, v]) => `${t(`exp.filter.${k}`)}: ${v}`).join(' · ')}</dd>` : ''}
      ${o.ref ? html`<dt>${t('hist.reference')}</dt><dd class="mono">${o.ref}</dd>` : ''}${o.note ? html`<dt>${t('common.notes')}</dt><dd>${o.note}</dd>` : ''}</dl>`;
    const counts = html`<dl class="dl"><dt>${t('hist.processed')}</dt><dd>${i18n.num(o.counts.processed)}</dd><dt>${t('hist.created')}</dt><dd>${i18n.num(o.counts.created)}</dd><dt>${t('hist.updated')}</dt><dd>${i18n.num(o.counts.updated)}</dd><dt>${t('hist.skipped')}</dt><dd>${i18n.num(o.counts.skipped)}</dd><dt>${t('hist.failed')}</dt><dd>${i18n.num(o.counts.failed)}</dd></dl>`;
    const fileCard = card({ title: t('hist.file'), icon: 'file-text', body: html`<p>${t(`hist.fileState.${fs}`)}${o.fileBytes ? html` · ${humanSize(o.fileBytes)}` : ''}</p>${fs === 'available' && app.can('viewOpsHistory') ? html`<button class="btn" type="button" data-action="histDownload" data-id="${o.id}">${icon('download', 16)}${t('docs.download')}</button>` : ''}` });
    const errors = o.errors.length ? card({ title: `${t('hist.errors')} (${o.errors.length}${o.counts.failed > o.errors.length ? `/${o.counts.failed}` : ''})`, icon: 'alert-triangle', flush: true,
      actions: html`<button class="btn btn-sm" type="button" data-action="histErrors" data-id="${o.id}">${icon('download', 14)}${t('hist.errorReport')}</button>`,
      body: html`<div class="table-wrap"><table class="dt"><thead><tr><th class="num">${t('imp.row')}</th><th>${t('hist.record')}</th><th>${t('hist.reason')}</th></tr></thead><tbody>${o.errors.map((e) => html`<tr><td class="num">${dash(e.row)}</td><td class="mono small">${dash(e.ref)}</td><td>${e.reason}</td></tr>`)}</tbody></table></div>` }) : '';
    const integrity = card({ title: t('hist.integrity'), icon: 'shield-check', body: html`<p>${intact ? pill(t('hist.recordIntact'), 'ok') : pill(t('hist.recordChanged'), 'danger')}</p><dl class="dl"><dt>${t('hist.hash')}</dt><dd class="mono small break">${o.hash}</dd><dt>${t('hist.prevHash')}</dt><dd class="mono small break">${o.prevHash}</dd></dl>` });
    return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/history">${t('hist.title')}</a>${icon('chevron-right', 12)}<span aria-current="page">${o.number}</span></nav>
      <div class="page-head"><div><h1 class="mono">${o.number}</h1><div class="sub">${t(`hist.type.${o.type}`)} · ${i18n.dateTime(o.at)}</div></div></div>
      <div class="grid-2">${card({ title: t('common.details'), icon: 'info', body: info })}<div>${card({ title: t('hist.results'), icon: 'clipboard-list', body: counts })}${fileCard}${integrity}</div></div>${errors}`;
  },
  actions: {
    histDownload(app, el) {
      const o = app.repo.get('operations', el.dataset.id);
      const f = o && app.repo.get('opFiles', o.fileId);
      if (f) save(f.name, dataUrlToBytes(f.dataUrl), f.mime);
    },
    histErrors(app, el) {
      const o = app.repo.get('operations', el.dataset.id);
      if (o) downloadCsv(`${o.number}-errors.csv`, [['row', 'record', 'reason'], ...o.errors.map((e) => [e.row ?? '', e.ref ?? '', e.reason])]);
    },
  },
};
