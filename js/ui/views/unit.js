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
