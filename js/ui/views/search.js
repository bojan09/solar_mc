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
