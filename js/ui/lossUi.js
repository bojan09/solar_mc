// V5.2 lost-energy figures in the UI. Money only for people who may see costs; kWh for everyone. Always labelled as an estimate.
import { html } from './html.js';
import { icon } from './icons.js';
import { yieldTable, tariffOf, lossBetween, stoppedNow } from '../domain/energyLoss.js';
import { card } from './components/cards.js';

// "1.234 kWh · 6.787 ден." (money only with viewCosts).
export function lossText(app, { kwh, value }) {
  const { i18n } = app;
  return app.can('viewCosts') ? `${i18n.num(kwh)} kWh · ${i18n.money(value)}` : `${i18n.num(kwh)} kWh`;
}

// dt/dd pair for detail cards: loss over a window at a position, or "no stop recorded".
export function lossRow(app, l) {
  const { t } = app;
  return html`<dt>${t('loss.title')}</dt><dd>${l.kwh ? html`<span class="mono">${lossText(app, l)}</span> ${estTag(app)}` : html`<span class="muted">${t('loss.noStop')}</span>`}</dd>`;
}

// "Production loss" card for a site (or the portfolio): stopped now, this month, this year.
export function lossCard(app, siteId = '') {
  const { t, i18n, repo } = app;
  const s = app.settings(); const nowIso = app.clock.nowIso(); const today = app.clock.todayIso();
  const now = stoppedNow(repo, s, { siteId, nowIso });
  const month = lossBetween(repo, s, { from: `${today.slice(0, 8)}01`, siteId, nowIso });
  const year = lossBetween(repo, s, { from: `${today.slice(0, 5)}01-01`, siteId, nowIso });
  const money = app.can('viewCosts');
  const fig = (label, main, sub) => html`<div class="loss-fig"><span class="loss-label">${label}</span><span class="loss-value">${main}</span>${sub ? html`<span class="loss-sub">${sub}</span>` : ''}</div>`;
  const body = html`<div class="loss-figs">
    ${fig(t('loss.stoppedNow'), `${i18n.num(now.kwp)} kWp`, now.units ? `${t('loss.units', { n: now.units })} · ${money ? `≈ ${i18n.money(now.valuePerDay)} / ${t('loss.day')}` : `≈ ${i18n.num(now.kwhPerDay)} kWh / ${t('loss.day')}`}` : t('loss.allRunning'))}
    ${fig(t('loss.thisMonth'), money ? i18n.money(month.value) : `${i18n.num(month.kwh)} kWh`, money ? `${i18n.num(month.kwh)} kWh` : '')}
    ${fig(t('loss.thisYear'), money ? i18n.money(year.value) : `${i18n.num(year.kwh)} kWh`, money ? `${i18n.num(year.kwh)} kWh` : '')}</div>
    <p class="muted small loss-note">${estTag(app)} ${t('loss.note')}</p>`;
  return card({ title: t('loss.cardTitle'), icon: 'zap', actions: html`<span class="loss-actions">${settingsButton(app)}<a href="#/reliability${siteId ? `?site=${siteId}` : ''}">${t('loss.details')}</a></span>`, body });
}

// A small "estimate" tag with the method as a tooltip.
export const estTag = (app) => html`<span class="badge badge-warn prov" title="${app.t('loss.method')}">${app.t('loss.estimate')}</span>`;

// Owner button that opens the estimate settings.
export const settingsButton = (app, cls = 'btn btn-sm') => (app.can('configure')
  ? html`<button class="${cls}" type="button" data-action="energySettings">${icon('sliders', 14)}${app.t('loss.settings')}</button>` : '');

const MONTHS = (app) => app.i18n.list('loss.months');
const num = (v) => Number(String(v).replace(',', '.'));

export const lossActions = {
  async energySettings(app) {
    const { t } = app;
    const s = app.settings();
    const y = yieldTable(s);
    const months = MONTHS(app);
    const v = await app.form({
      title: t('loss.settings'), submitLabel: t('common.save'),
      body: html`<p class="muted small">${t('loss.settingsHelp')}</p>`,
      fields: [
        { name: 'tariff', label: t('loss.tariff'), type: 'number', value: Math.round(tariffOf(s)) / 1000, required: true, help: t('loss.tariffHelp') },
        ...y.map((x, m) => ({ name: `y${m}`, label: months[m], type: 'number', value: x, required: true, section: t('loss.yieldSection') })),
      ],
    });
    if (!v) return;
    const tariff = Math.round(num(v.tariff) * 1000);
    const table = y.map((_, m) => num(v[`y${m}`]));
    if (!Number.isFinite(tariff) || table.some((x) => !Number.isFinite(x))) { app.toast(t('err.invalid_field'), 'err'); return; }
    const r = app.run('org.setEnergy', { tariff, yieldTable: table });
    if (r.ok) { app.toast(t('loss.saved')); app.renderMain(); }
  },
};
