import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { upstreamPath, incoming } from '../../domain/topology.js';
import { isStation } from '../../domain/stations.js';
import { card } from './cards.js';
import { statusBadge } from './badge.js';

// V5: a concise "connected equipment" summary for a position: where it sits, what it feeds, what it contains.
// Every line links to the related record; nothing is inferred beyond the recorded hierarchy and connections.
const href = (repo, p) => (p.kind === 'site' ? `#/sites/${p.id}` : p.kind === 'block' ? `#/blocks/${p.id}` : isStation(repo, p) ? `#/stations/${p.id}` : `#/positions/${p.id}`);

export function relationsCard(app, positionId) {
  const { repo, t, i18n } = app;
  const p = repo.get('positions', positionId);
  if (!p) return '';
  const link = (x) => html`<a class="mono" href="${href(repo, x)}">${x.code}</a>`;
  const path = H.ancestors(repo, p.id);
  const rows = [];
  if (path.length) rows.push(html`<dt>${t('conn.location')}</dt><dd class="rel-path">${path.map((x, i) => html`${i ? html`<span class="muted">›</span>` : ''}${link(x)}`)}</dd>`);
  const up = upstreamPath(repo, p.id).filter((s) => s.via !== 'internal' && s.via !== 'series');
  if (up.length) rows.push(html`<dt>${t('conn.feeds')}</dt><dd class="rel-path">${up.map((s, i) => html`${i ? html`<span class="muted">→</span>` : ''}${link(s.position)} <span class="badge badge-neutral">${String(s.via).toUpperCase()}</span>`)}</dd>`);
  const inc = incoming(repo, p.id).map((c) => repo.get('positions', c.fromId)).filter(Boolean);
  if (inc.length) rows.push(html`<dt>${t('conn.fedBy')}</dt><dd class="rel-path">${inc.slice(0, 8).map((x, i) => html`${i ? ', ' : ''}${link(x)}`)}${inc.length > 8 ? html` <span class="muted small">+${i18n.num(inc.length - 8)}</span>` : ''}</dd>`);
  const c = H.countByKind(repo, p.id);
  const parts = [['block', c.block], ['inverter', c.inverter], ['mppt', c.mppt], ['string', c.string], ['module', c.module]].filter(([k, n]) => n && k !== p.kind);
  if (parts.length) rows.push(html`<dt>${t('conn.contains')}</dt><dd>${parts.map(([k, n], i) => html`${i ? ' · ' : ''}${i18n.num(n)} ${t(`conn.kind.${k}`)}`)} <a class="small" href="${href(repo, p)}${p.kind === 'site' ? '?tab=structure' : p.kind === 'block' ? '' : '?tab=contents'}">${t('conn.open')}</a></dd>`);
  else if (p.kind === 'inverter') rows.push(html`<dt>${t('conn.contains')}</dt><dd class="muted">${t('tree.notTracked')}</dd>`);
  const unitEq = H.currentEquipment(repo, p.id);
  if (unitEq && p.kind !== 'site') rows.push(html`<dt>${t('conn.unit')}</dt><dd><a class="mono" href="#/units/${unitEq.id}">${unitEq.assetCode || unitEq.serial}</a> ${statusBadge(app, unitEq.status)}</dd>`);
  if (!rows.length) return '';
  return card({ title: t('conn.title'), icon: 'link', body: html`<dl class="dl rel-dl">${rows}</dl>` });
}
