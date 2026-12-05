import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { toursForRole, tourStatus } from '../../domain/tours.js';

export const title = (app) => app.t('tour.title');
const TONE = { not_started: 'neutral', in_progress: 'info', completed: 'ok', skipped: 'warn' };

export function render(app) {
  const { t, repo, i18n } = app;
  const list = toursForRole(app.user.role).map((tour) => {
    const s = tourStatus(repo, app.user.id, tour.id);
    return html`<article class="card tour-card" data-tour-card="${tour.id}"><div class="card-head"><h2>${t(`tour.${tour.id}.name`)}</h2>${pill(t(`tour.state.${s.status}`), TONE[s.status])}</div>
      <div class="card-body"><p>${t(`tour.${tour.id}.sum`)}</p>
        <p class="muted small">${t('tour.stepsCount', { n: tour.steps.length })}${s.completedAt ? html` · ${t('tour.completedOn', { date: i18n.date(s.completedAt) })}` : ''}</p>
        <div class="btn-row"><button class="btn btn-primary btn-sm" type="button" data-action="tourStart" data-tour="${tour.id}">${icon('play', 14)}${s.status === 'completed' || s.status === 'skipped' || s.status === 'in_progress' ? t('tour.restart') : t('tour.start')}</button></div></div></article>`;
  });
  return html`<div class="page-head"><div><h1>${t('tour.title')}</h1><div class="sub">${t('tour.sub', { role: t(`role.${app.user.role}`) })}</div></div></div>
    <div class="tour-grid">${list}</div>
    ${card({ title: t('tour.aboutTitle'), icon: 'circle-help', body: html`<p class="muted">${t('tour.about')}</p>` })}`;
}
