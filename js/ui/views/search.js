import { html } from '../html.js';
import { card } from '../components/cards.js';
import { statusBadge, pill } from '../components/badge.js';
import { woStatusBadge } from '../components/woBadges.js';
import { insStatusBadge } from '../components/pmBadges.js';
import { poStatusBadge } from '../components/poBadges.js';
import * as H from '../../domain/hierarchy.js';
import { search } from '../../domain/search.js';
import { hrefFor } from './common.js';

export const title = (app, _, q) => app.t('search.title', { q: q.q || '' });

const ICON = { position: 'map-pin', equipment: 'cpu', workOrder: 'wrench', inspection: 'clipboard-list', part: 'package', supplier: 'truck', purchaseOrder: 'shopping-cart', document: 'file-text', user: 'user' };

// One row per type: link + short context. Rows only link to pages the user may open.
function row(app, type, r) {
  const { t, repo } = app;
  switch (type) {
    case 'position': return html`${pill(t(`kind.${r.kind}`), 'info')}<a class="mono" href="${hrefFor(r)}">${r.code}</a><span class="muted">${r.name}</span>`;
    case 'equipment': { const pos = H.currentPosition(repo, r.id); return html`<a class="mono" href="#/units/${r.id}">${r.serial}</a>${statusBadge(app, r.status)}<span class="muted">${pos ? pos.code : t('profile.notInstalled')}</span>`; }
    case 'workOrder': return html`<a class="mono" href="#/work-orders/${r.id}">${r.number}</a>${woStatusBadge(app, r.status)}<span class="muted">${r.title}</span>`;
    case 'inspection': return html`<a class="mono" href="#/inspections/${r.id}">${r.number}</a>${insStatusBadge(app, r.status)}<span class="muted">${r.templateName}</span>`;
    case 'part': return html`<a class="mono" href="#/parts/${r.id}">${r.partNumber}</a><span class="muted">${r.name}</span>`;
    case 'supplier': return html`<a href="#/suppliers/${r.id}">${r.name}</a><span class="muted">${r.contact || ''}</span>`;
    case 'purchaseOrder': return html`<a class="mono" href="#/purchase-orders/${r.id}">${r.number}</a>${poStatusBadge(app, r.status)}<span class="muted">${repo.get('suppliers', r.supplierId)?.name || ''}</span>`;
    case 'document': {
      const owner = r.ownerType === 'position' ? repo.get('positions', r.ownerId) : r.ownerType === 'equipment' ? repo.get('equipment', r.ownerId) : null;
      const href = r.ownerType === 'position' && owner ? `${hrefFor(owner)}?tab=documents` : r.ownerType === 'equipment' ? `#/units/${r.ownerId}?tab=documents` : r.ownerType === 'workOrder' ? `#/work-orders/${r.ownerId}` : `#/inspections/${r.ownerId}`;
      return html`<a href="${href}">${r.name}</a><span class="muted">${owner?.code || owner?.serial || ''} · ${t(`docs.kinds.${r.kind}`)}</span>`;
    }
    case 'user': return html`<span>${r.name}</span><span class="muted">${t(`role.${r.role}`)}${r.active ? '' : ` · ${t('search.inactive')}`}</span>`;
    default: return '';
  }
}

export function render(app, _, query) {
  const { t, i18n } = app;
  const q = (query.q || '').trim();
  const groups = search(app.repo, q, { limit: 15 });
  const total = groups.reduce((s, g) => s + g.total, 0);
  const head = html`<div class="page-head"><div><h1>${t('search.title', { q })}</h1><div class="sub">${q.length < 2 ? t('search.tooShort') : t('search.found', { n: i18n.num(total) })}</div></div></div>`;
  if (!groups.length) return html`${head}<div class="empty-state">${q.length < 2 ? t('search.tooShort') : t('search.none')}</div>`;
  return html`${head}<div class="grid-2">${groups.map((g) => card({
    title: t(`search.types.${g.type}`), icon: ICON[g.type], actions: pill(i18n.num(g.total), 'neutral'),
    body: html`<ul class="results">${g.items.map(({ record }) => html`<li>${row(app, g.type, record)}</li>`)}</ul>${g.total > g.items.length ? html`<p class="muted small">${t('search.more', { n: i18n.num(g.total - g.items.length) })}</p>` : ''}`,
  }))}</div>`;
}
