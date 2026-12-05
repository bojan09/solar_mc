import { html } from '../html.js';
import { icon } from '../icons.js';
import { card, kpiTile } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { warrantyReport, WARRANTY_SOON_DAYS } from '../../domain/warranty.js';

// V4.7 warranty and lifecycle report from registered equipment data.
export const title = (app) => app.t('warr.title');
const TABS = ['expiring', 'expired', 'incomplete', 'planning', 'lifecycle'];

export function render(app, _p, q = {}) {
  const { t, i18n } = app;
  const tab = TABS.includes(q.tab) ? q.tab : 'expiring';
  const rep = warrantyReport(app.repo, app.clock.todayIso());
  const costs = app.can('viewCosts');
  const list = tab === 'lifecycle' ? rep.rows : rep[tab];
  const nav = html`<nav class="tabs" aria-label="${t('warr.title')}">${TABS.map((k) => html`<a href="#/warranty?tab=${k}" ${k === tab ? 'aria-current="page"' : ''}>${t(`warr.tab.${k}`)} (${k === 'lifecycle' ? rep.rows.length : rep[k].length})</a>`)}</nav>`;
  const head = html`<div class="kpi-grid">${kpiTile({ label: t('warr.active'), value: i18n.num(rep.counts.active), icon: 'circle-check', tone: 'ok' })}${kpiTile({ label: t('warr.expiringN', { n: WARRANTY_SOON_DAYS }), value: i18n.num(rep.counts.expiring), icon: 'clock', tone: rep.counts.expiring ? 'warn' : undefined })}${kpiTile({ label: t('warr.expired'), value: i18n.num(rep.counts.expired), icon: 'circle-x' })}${kpiTile({ label: t('warr.unknown'), value: i18n.num(rep.counts.unknown), icon: 'info' })}</div>`;
  const row = (r) => html`<tr data-unit="${r.unit.id}"><td><a class="mono" href="#/units/${r.unit.id}">${r.unit.assetCode || r.unit.serial}</a></td><td>${r.model ? `${r.model.manufacturer} ${r.model.model}` : '—'}</td><td>${r.site ? r.site.code : '—'}${r.position ? ` · ${r.position.code}` : ''}</td>
    <td class="nowrap">${r.start ? i18n.date(r.start) : '—'}</td><td class="nowrap">${r.end ? i18n.date(r.end) : '—'}</td><td>${r.provider ? html`${r.provider}${r.providerSource === 'model' ? html` <span class="muted small">(${t('warr.fromModel')})</span>` : ''}` : '—'}</td>
    <td>${pill(t(`warr.state.${r.state}`), r.state === 'active' ? 'ok' : r.state === 'expiring' ? 'warn' : r.state === 'expired' ? 'danger' : 'neutral')}${r.daysLeft !== null && r.state !== 'expired' ? html` <span class="muted small">${t('warr.daysLeft', { n: r.daysLeft })}</span>` : ''}</td>
    ${tab === 'incomplete' ? html`<td>${r.problems.map((p) => t(`warr.problem.${p}`)).join(', ')}</td>` : ''}
    ${tab === 'planning' || tab === 'lifecycle' ? html`<td class="num">${r.failures}</td><td class="num">${r.operationalDays === null ? '—' : i18n.num(Math.round(r.operationalDays / 36.5) / 10, 1)}</td>${costs ? html`<td class="num">${i18n.money(r.cost)}</td>` : ''}` : ''}</tr>`;
  const extra = tab === 'incomplete' ? html`<th>${t('warr.missing')}</th>` : tab === 'planning' || tab === 'lifecycle' ? html`<th class="num">${t('warr.failures')}</th><th class="num">${t('warr.years')}</th>${costs ? html`<th class="num">${t('warr.cost')}</th>` : ''}` : '';
  const table = card({ title: t(`warr.tab.${tab}`), icon: 'shield-check', flush: true, body: list.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('catalog.assetId')}</th><th>${t('common.model')}</th><th>${t('common.position')}</th><th>${t('warr.start')}</th><th>${t('common.warrantyUntil')}</th><th>${t('warr.provider')}</th><th>${t('common.status')}</th>${extra}</tr></thead><tbody>${list.map(row)}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('warr.none')}</p>` });
  return html`<div class="page-head"><div><h1>${t('warr.title')}</h1><div class="sub">${t('warr.sub')}</div></div></div>${head}${nav}${table}<p class="muted small">${icon('info', 14)} ${t('warr.method', { days: WARRANTY_SOON_DAYS })}</p>`;
}
