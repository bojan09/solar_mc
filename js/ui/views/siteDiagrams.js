import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import * as H from '../../domain/hierarchy.js';
import { currentDocs } from '../../domain/documents.js';
import { isDiagram, viewMode } from '../../domain/diagrams.js';

// V5: every diagram of a site in one place — attached to the site or marking equipment inside it.
export function sitePlanDocs(app, site) {
  const ids = new Set(H.subtree(app.repo, site.id).map((p) => p.id));
  return currentDocs(app.repo, app.user).filter((d) => isDiagram(d) && (d.siteId === site.id || (d.ownerType === 'position' && ids.has(d.ownerId))
    || (d.hotspots || []).some((h) => h.targetType === 'position' && ids.has(h.targetId)) || (d.links || []).some((l) => l.type === 'position' && ids.has(l.id))));
}

export function siteDiagrams(app, site) {
  const { t, i18n } = app;
  const list = sitePlanDocs(app, site);
  const add = app.can('uploadDocs') ? html`<a class="btn btn-sm" href="#/documents/new?owner=position:${site.id}&kind=electrical_diagram&back=${encodeURIComponent(`#/sites/${site.id}?tab=diagrams`)}">${icon('upload', 14)}${t('conn.addDiagram')}</a>` : '';
  if (!list.length) return card({ title: t('conn.diagrams'), icon: 'map', actions: add, body: html`<div class="empty-state">${t('conn.noDiagrams')}<br><a href="#/sites/${site.id}?tab=topology">${t('conn.openTopology')}</a></div>` });
  return card({ title: t('conn.diagrams'), icon: 'map', actions: add, body: html`<p class="muted small">${t('conn.diagramsHelp')}</p><ul class="row-list">${list.map((d) => html`<li><a class="row-link" href="#/documents/${d.id}?from=${site.id}">
    <span class="hub-ic">${icon('map', 18)}</span><span class="row-main"><span class="row-title">${d.title}</span><span class="muted small">${t(`docs.kinds.${d.kind}`)}${d.revision ? ` · ${t('docs.rev', { rev: d.revision })}` : ''} · ${(viewMode(d) || '').toUpperCase()}</span></span>
    <span class="row-meta">${(d.hotspots || []).length ? pill(t('conn.markers', { n: i18n.num(d.hotspots.length) }), 'info') : ''}${icon('chevron-right', 16)}</span></a></li>`)}</ul>
    <p class="small"><a href="#/sites/${site.id}?tab=topology">${t('conn.openTopology')}</a></p>` });
}
