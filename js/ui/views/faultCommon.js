import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { woStatusBadge } from '../components/woBadges.js';
import { assetHistory, latestCondition, RATINGS, RATING_KEY } from '../../domain/faults.js';
import { FAULT_CATEGORIES } from '../../domain/workorders.js';
import { userName } from './common.js';
import { readImage } from '../photo.js';

const SEV_TONE = { minor: 'neutral', major: 'warn', critical: 'danger' };
const ST_TONE = { new: 'info', triaged: 'warn', wo_created: 'info', resolved: 'ok', dismissed: 'neutral' };
const RATE_TONE = { 5: 'ok', 4: 'ok', 3: 'warn', 2: 'danger', 1: 'danger' };
export const severityBadge = (app, s) => pill(app.t(`flt.sev.${s}`), SEV_TONE[s]);
export const faultStatusBadge = (app, s) => pill(app.t(`flt.status.${s}`), ST_TONE[s]);
export const ratingBadge = (app, r) => pill(`${r} · ${app.t(`cond.ratings.${r}`)}`, RATE_TONE[r]);

export function latestRatingBadge(app, equipmentId) {
  const c = equipmentId && latestCondition(app.repo, equipmentId);
  return c ? ratingBadge(app, c.rating) : '';
}

// "Condition & faults" tab: inspections, faults and condition reports for a position and its current unit.
export function conditionPanel(app, positionId, equipmentId) {
  const { repo, t, i18n } = app;
  const ev = assetHistory(repo, positionId, equipmentId);
  const actions = html`${app.can('reportFault') && positionId ? html`<a class="btn btn-sm" href="#/faults/new?position=${positionId}">${icon('alert-triangle', 14)}${t('flt.report')}</a>` : ''}
    ${equipmentId && app.can('reportFault') ? html`<button class="btn btn-sm" type="button" data-action="conditionReport" data-id="${equipmentId}">${icon('clipboard-check', 14)}${t('cond.new')}</button>` : ''}`;
  const row = (e) => {
    const r = e.rec;
    if (e.kind === 'inspection') return html`<li><span class="feed-icon">${icon('clipboard-list', 14)}</span><div><div class="feed-who"><a class="mono" href="#/inspections/${r.id}">${r.number}</a> · ${r.templateName} <span class="when">${i18n.dateTime(e.at)}</span></div><div>${t(`ins.status.${r.status}`)}${r.faultIds?.length ? ` · ${t('flt.nFaults', { n: r.faultIds.length })}` : ''}</div></div></li>`;
    if (e.kind === 'fault') { const wo = r.woId && repo.get('workOrders', r.woId); return html`<li><span class="feed-icon">${icon('alert-triangle', 14)}</span><div><div class="feed-who"><a class="mono" href="#/faults/${r.id}">${r.number}</a> · ${r.title} <span class="when">${i18n.dateTime(e.at)} · ${userName(app, r.createdBy)}</span></div>
      <div>${severityBadge(app, r.severity)} ${faultStatusBadge(app, r.status)} ${wo ? html`<a class="mono" href="#/work-orders/${wo.id}">${wo.number}</a> ${woStatusBadge(app, wo.status)}` : ''}</div></div></li>`; }
    return html`<li><span class="feed-icon">${icon('clipboard-check', 14)}</span><div><div class="feed-who"><span class="mono">${r.number}</span> · ${t('cond.title')} <span class="when">${i18n.dateTime(e.at)} · ${userName(app, r.createdBy)}</span></div>
      <div>${ratingBadge(app, r.rating)} ${r.observations}${r.recommendedAction ? html`<br><span class="muted small">→ ${r.recommendedAction}</span>` : ''}${r.faultId ? html` · <a class="mono" href="#/faults/${r.faultId}">${repo.get('faults', r.faultId)?.number}</a>` : ''}</div></div></li>`;
  };
  return card({ title: t('flt.historyTab'), icon: 'history', actions, body: ev.length ? html`<ol class="feed">${ev.map(row)}</ol>` : html`<div class="empty-state">${t('flt.noHistory')}</div>` });
}

export const faultActions = {
  async conditionReport(app, el) {
    const { t, repo } = app;
    const eq = repo.get('equipment', el.dataset.id);
    const photos = [];
    const v = await app.form({ title: `${t('cond.new')} · ${eq.assetCode || eq.serial}`, body: html`<p class="muted small">${t('cond.help')}</p>`, fields: [
      { name: 'rating', label: t('cond.rating'), type: 'select', required: true, value: '4', options: RATINGS.map((r) => ({ value: String(r), label: `${r} · ${t(`cond.ratings.${r}`)}` })) },
      { name: 'observations', label: t('cond.observations'), type: 'textarea', required: true },
      { name: 'recommendedAction', label: t('flt.recommended'), type: 'text' },
      { name: 'nextCheckDate', label: t('cond.nextCheck'), type: 'date' },
      { name: 'raiseFault', label: t('cond.raiseFault'), type: 'select', value: 'yes', options: [{ value: 'yes', label: t('common.yes') }, { value: 'no', label: t('common.no') }], help: t('cond.raiseHelp') },
      { name: 'category', label: t('wo.faultCategory'), type: 'select', value: 'electrical', options: FAULT_CATEGORIES.map((c) => ({ value: c, label: t(`wo.categories.${c}`) })) },
    ] });
    if (!v) return;
    const r = app.run('condition.create', { equipmentId: eq.id, rating: Number(v.rating), observations: v.observations, recommendedAction: v.recommendedAction, nextCheckDate: v.nextCheckDate || null, raiseFault: v.raiseFault === 'yes', category: v.category, photos });
    if (r.ok) app.toast(r.result.faultNumber ? t('cond.savedWithFault', { number: r.result.faultNumber }) : t('cond.saved'));
  },
};
export { readImage, RATING_KEY };
