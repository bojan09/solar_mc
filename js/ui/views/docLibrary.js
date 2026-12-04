import { html } from '../html.js';
import { icon } from '../icons.js';
import { dataTable } from '../components/table.js';
import { userName } from './common.js';
import { ownerInfo, expiryBadge, lockBadge, fileSize } from './documents.js';
import { DOC_KINDS, DOC_OWNERS, currentDocs, docExpiry } from '../../domain/documents.js';
import { childrenOf } from '../../domain/hierarchy.js';

// V2.14 technical library: every current document the user may see, with search and filters.
export const title = (app) => app.t('docs.library');
const EXPIRY = ['valid', 'expiring', 'expired'];
const qs = (q) => `#/documents?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`;

export function render(app, _, query) {
  const { t, repo, i18n } = app;
  const today = app.clock.todayIso();
  const f = {
    kind: DOC_KINDS.includes(query.kind) ? query.kind : '', site: query.site || '',
    owner: query.owner || '', expiry: EXPIRY.includes(query.expiry) ? query.expiry : '',
  };
  const [oType, oId] = f.owner.split(':');
  const rows = currentDocs(repo, app.user)
    .filter((d) => (!f.kind || d.kind === f.kind) && (!f.site || d.siteId === f.site) && (!oType || (d.ownerType === oType && (!oId || d.ownerId === oId))) && (!f.expiry || docExpiry(d, today) === f.expiry))
    .map((d) => { const o = ownerInfo(app, d.ownerType, d.ownerId); return { ...d, ownerLabel: o.label, ownerHref: o.href, kindLabel: t(`docs.kinds.${d.kind}`), site: repo.get('positions', d.siteId)?.code || '' }; });
  const cols = [
    { key: 'title', label: t('docs.docTitle'), text: (r) => `${r.title} ${r.name} ${r.number} ${(r.tags || []).join(' ')} ${r.ownerLabel}`, sortValue: (r) => r.title,
      render: (r) => html`<a href="#/documents/${r.id}"><strong>${r.title}</strong></a><div class="doc-sub">${r.number ? html`<span class="mono">${r.number}</span>` : ''}${r.revision ? html`<span>${t('docs.rev', { rev: r.revision })}</span>` : ''}${(r.version || 1) > 1 ? html`<span>v${r.version}</span>` : ''}${(r.tags || []).map((x) => html`<span class="tag">#${x}</span>`)}${lockBadge(app, r)}</div>` },
    { key: 'kindLabel', label: t('docs.kind') },
    { key: 'ownerLabel', label: t('docs.attachedTo'), render: (r) => (r.ownerHref ? html`<a href="${r.ownerHref}">${r.ownerLabel}</a>` : r.ownerLabel) },
    { key: 'site', label: t('common.site') },
    { key: 'validUntil', label: t('docs.validUntil'), searchable: false, render: (r) => expiryBadge(app, r) || '—' },
    { key: 'createdAt', label: t('docs.uploaded'), searchable: false, render: (r) => html`<span class="nowrap">${i18n.date(r.createdAt)}</span><br><span class="muted small">${userName(app, r.createdBy)} · ${fileSize(app, r.size)}</span>` },
  ];
  const sel = (key, label, opts) => html`<label class="sr-only" for="dl-${key}">${label}</label><select class="select" id="dl-${key}" data-change="dlFilter" data-key="${key}">${opts.map(([v, l]) => html`<option value="${v}" ${v === f[key] ? 'selected' : ''}>${l}</option>`)}</select>`;
  const ownerOpts = [['', t('docs.anyOwner')], ...Object.keys(DOC_OWNERS).map((k) => [k, t(`docs.owners.${k}`)])];
  if (oId) ownerOpts.push([f.owner, ownerInfo(app, oType, oId).label]);
  const filters = html`<div class="wo-filters">
    ${sel('kind', t('docs.kind'), [['', t('docs.allKinds')], ...DOC_KINDS.map((k) => [k, t(`docs.kinds.${k}`)])])}
    ${sel('site', t('common.site'), [['', t('dash.allSites')], ...childrenOf(repo, null).map((s) => [s.id, `${s.code} · ${s.name}`])])}
    ${sel('owner', t('docs.attachedTo'), ownerOpts)}
    ${sel('expiry', t('docs.validUntil'), [['', t('docs.anyValidity')], ...EXPIRY.map((k) => [k, t(`docs.expiry.${k}`)])])}</div>`;
  const add = app.can('uploadDocs') || app.can('uploadPhotos') ? html`<a class="btn btn-primary" href="#/documents/new${oType ? `?owner=${f.owner}` : ''}">${icon('upload', 16)}${t('docs.upload')}</a>` : '';
  return html`<div class="page-head"><div><h1>${t('docs.library')}</h1><div class="sub">${t('docs.librarySub')}</div></div><div class="page-actions">${add}</div></div>
  ${filters}
  <section class="card flush">${dataTable(app, { id: 'doc-library', columns: cols, rows, state: app.tableState('doc-library', { sort: 'createdAt', dir: 'desc' }), empty: t('docs.noneFound') })}</section>`;
}

export const actions = {
  dlFilter(app, el) {
    const q = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
    q[el.dataset.key] = el.value;
    app.tableState('doc-library').page = 1;
    app.navigate(qs(q));
  },
};
