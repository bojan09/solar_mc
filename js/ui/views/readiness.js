import { html } from '../html.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { FEATURES, STATUSES } from '../../domain/readiness.js';

// V4 honest feature readiness for the Owner: what is ready, what needs a real external service or a server, what is only prepared.
export const title = (app) => app.t('readiness.title');
const TONE = { ready: 'ok', integration_required: 'warn', future: 'neutral', blocked: 'danger' };

export function render(app) {
  const { t } = app;
  const counts = Object.fromEntries(STATUSES.map((s) => [s, FEATURES.filter((f) => f.status === s).length]));
  const rows = FEATURES.map((f) => html`<tr data-feature="${f.id}"><td class="nowrap">${f.phase}</td><td>${f.route ? html`<a href="#${f.route}">${t(`readiness.f.${f.id}`)}</a>` : t(`readiness.f.${f.id}`)}</td><td>${pill(t(`readiness.s.${f.status}`), TONE[f.status])}</td><td>${f.needs ? t(`readiness.needs.${f.needs}`) : ''}</td></tr>`);
  return html`<div class="page-head"><div><h1>${t('readiness.title')}</h1><div class="sub">${t('readiness.sub')}</div></div></div>
    <p class="notice" role="note">${STATUSES.map((s) => `${t(`readiness.s.${s}`)}: ${counts[s]}`).join(' · ')}</p>
    ${card({ title: t('readiness.title'), icon: 'shield-check', flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('readiness.phase')}</th><th>${t('readiness.feature')}</th><th>${t('kb.statusCol')}</th><th>${t('readiness.missing')}</th></tr></thead><tbody>${rows}</tbody></table></div>` })}
    <p class="muted small">${t('readiness.legend')}</p>`;
}
