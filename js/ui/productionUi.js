// V5.3 Production UI: plant tab, portfolio report, manual entry and file import (portal monthly report or meter sheet).
import { html } from './html.js';
import { icon } from './icons.js';
import { card } from './components/cards.js';
import { barChart } from './components/charts.js';
import { parseCsv } from '../core/csv.js';
import { readXlsx } from '../core/xlsx.js';
import { summary, lastMonths, sites, UNDER, PROD_FIELDS, guessProdMapping, parseMonth, parseKwh, monthRow } from '../domain/production.js';
import { estTag } from './lossUi.js';

const pct = (app, v) => (v == null ? '—' : `${app.i18n.num(Math.round(v * 1000) / 10)} %`);
const mwh = (app, kwh) => (kwh == null ? '—' : kwh >= 10000 ? `${app.i18n.num(Math.round(kwh / 100) / 10)} MWh` : `${app.i18n.num(kwh)} kWh`);
export const indexBadge = (app, v) => (v == null ? html`<span class="muted">—</span>` : html`<span class="badge badge-${v < 0.75 ? 'danger' : v < UNDER ? 'warn' : 'ok'}">${pct(app, v)}</span>`);
const monthName = (app, m) => `${app.i18n.list('loss.months')[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const shortMonth = (app, m) => `${app.i18n.list('loss.months')[Number(m.slice(5, 7)) - 1].slice(0, 3)}`;

const actionsBar = (app, siteId = '') => html`${app.can('editRecords') ? html`<button class="btn btn-primary" type="button" data-action="prodEnter" data-site="${siteId}">${icon('plus', 16)}${app.t('prod.enter')}</button>` : ''}
  ${app.can('importData') ? html`<label class="btn">${icon('upload', 16)}${app.t('prod.import')}<input type="file" accept=".csv,.xlsx" data-change="prodFile" hidden></label>` : ''}`;

// Plant tab.
export function productionPanel(app, site) {
  const { t, i18n, repo } = app;
  const s = app.settings(); const nowIso = app.clock.nowIso(); const today = app.clock.todayIso();
  const months = lastMonths(today, 12);
  const sum = summary(repo, s, site.id, months, nowIso);
  const money = app.can('viewCosts');
  const tiles = html`<div class="loss-figs">
    <div class="loss-fig"><span class="loss-label">${t('prod.produced12')}</span><span class="loss-value">${mwh(app, sum.kwh)}</span><span class="loss-sub">${t('prod.monthsWithData', { n: sum.months })}</span></div>
    <div class="loss-fig"><span class="loss-label">${t('prod.vsExpected')}</span><span class="loss-value">${indexBadge(app, sum.index)}</span><span class="loss-sub">${t('prod.expectedWas', { v: mwh(app, sum.expected) })}</span></div>
    <div class="loss-fig"><span class="loss-label">${money ? t('prod.revenue') : t('prod.missing')}</span><span class="loss-value">${money ? i18n.money(sum.revenue) : i18n.num(sum.missing)}</span><span class="loss-sub">${money ? (sum.missing ? t('prod.missingN', { n: sum.missing }) : t('prod.complete')) : ''}</span></div></div>`;
  const chart = barChart(sum.rows.map((r) => ({ label: monthName(app, r.month), short: shortMonth(app, r.month), values: [r.kwh || 0, r.expected] })),
    { series: [{ label: t('prod.actual'), tone: 'info' }, { label: t('prod.expected'), tone: 'neutral' }], fmt: (n) => `${i18n.num(Math.round(n))} kWh`, empty: t('prod.none') });
  const rows = [...sum.rows].reverse();
  const table = html`<div class="table-wrap"><table class="dt" id="prod-table"><thead><tr><th>${t('prod.month')}</th><th class="num">${t('prod.actual')}</th><th class="num p2">${t('prod.expected')}</th><th>${t('prod.index')}</th><th class="num p2">${t('prod.specific')}</th><th class="num p3">${t('prod.pr')}</th>${money ? html`<th class="num p2">${t('prod.revenue')}</th>` : ''}<th class="num p3">${t('prod.stopLoss')}</th><th class="p3">${t('prod.source')}</th>${app.can('editRecords') ? html`<th><span class="sr-only">${t('common.actions')}</span></th>` : ''}</tr></thead><tbody>
    ${rows.map((r) => html`<tr class="${r.index != null && r.index < UNDER ? 'row-warn' : ''}"><td class="nowrap">${monthName(app, r.month)}</td><td class="num mono">${r.kwh == null ? html`<span class="muted">${t('prod.noData')}</span>` : i18n.num(r.kwh)}</td><td class="num mono p2">${i18n.num(r.expected)}</td><td>${indexBadge(app, r.index)}</td>
      <td class="num mono p2">${r.specific == null ? '—' : i18n.num(Math.round(r.specific))}</td><td class="num p3">${r.pr == null ? html`<span class="muted" title="${t('prod.prHelp')}">—</span>` : pct(app, r.pr)}</td>${money ? html`<td class="num mono p2">${r.revenue == null ? '—' : i18n.money(r.revenue)}</td>` : ''}
      <td class="num mono p3">${r.stopLossKwh ? i18n.num(r.stopLossKwh) : '—'}</td><td class="p3 small">${r.record ? t(`prod.src.${r.record.source}`) : ''}</td>
      ${app.can('editRecords') ? html`<td><button class="btn btn-sm" type="button" data-action="prodEnter" data-site="${site.id}" data-month="${r.month}">${icon('pencil', 14)}<span class="sr-only">${t('prod.enter')}</span></button></td>` : ''}</tr>`)}</tbody></table></div>`;
  return html`${card({ title: t('prod.title'), icon: 'zap', actions: html`<span class="loss-actions">${actionsBar(app, site.id)}</span>`, body: html`${tiles}<div class="prod-chart">${chart}</div>
    <p class="muted small loss-note">${estTag(app)} ${t('prod.how')}</p>` })}
  <section class="card flush">${table}</section>`;
}

// Portfolio report.
export function productionReport(app) {
  const { t, i18n, repo } = app;
  const s = app.settings(); const nowIso = app.clock.nowIso();
  const months = lastMonths(app.clock.todayIso(), 12);
  const money = app.can('viewCosts');
  const list = sites(repo).map((site) => ({ site, ...summary(repo, s, site.id, months, nowIso) }));
  const tot = list.reduce((a, x) => ({ kwh: a.kwh + x.kwh, expected: a.expected + x.expected, revenue: a.revenue + x.revenue }), { kwh: 0, expected: 0, revenue: 0 });
  const under = list.filter((x) => x.index != null && x.index < UNDER);
  return html`<div class="page-head"><div><h1>${t('prod.reportTitle')}</h1><div class="sub">${t('prod.reportSub', { from: monthName(app, months[0]), to: monthName(app, months.at(-1)) })}</div></div><div class="page-actions">${actionsBar(app)}</div></div>
  <section class="kpi-grid">
    <div class="kpi"><span class="kpi-label">${t('prod.produced12')}</span><span class="kpi-value">${mwh(app, tot.kwh)}</span></div>
    <div class="kpi"><span class="kpi-label">${t('prod.vsExpected')}</span><span class="kpi-value">${indexBadge(app, tot.expected ? tot.kwh / tot.expected : null)}</span></div>
    ${money ? html`<div class="kpi"><span class="kpi-label">${t('prod.revenue')}</span><span class="kpi-value">${i18n.money(tot.revenue)}</span></div>` : ''}
    <div class="kpi"><span class="kpi-label">${t('prod.underN')}</span><span class="kpi-value">${i18n.num(under.length)}</span></div></section>
  <section class="card flush"><div class="table-wrap"><table class="dt" id="prod-report"><thead><tr><th>${t('common.site')}</th><th class="num p2">kWp</th><th class="num">${t('prod.actual')}</th><th class="num p2">${t('prod.expected')}</th><th>${t('prod.index')}</th><th class="num p3">${t('prod.specific')}</th>${money ? html`<th class="num p2">${t('prod.revenue')}</th>` : ''}<th class="num p3">${t('prod.missing')}</th></tr></thead><tbody>
    ${list.map((x) => html`<tr class="row-link-tr ${x.index != null && x.index < UNDER ? 'row-warn' : ''}" data-href="#/sites/${x.site.id}?tab=production"><td><a href="#/sites/${x.site.id}?tab=production">${x.site.code} · ${x.site.name}</a></td><td class="num mono p2">${i18n.num(Math.round(x.rows[0]?.kwp || 0))}</td>
      <td class="num mono">${x.months ? i18n.num(x.kwh) : '—'}</td><td class="num mono p2">${x.months ? i18n.num(x.expected) : '—'}</td><td>${indexBadge(app, x.index)}</td><td class="num mono p3">${x.months && x.rows[0]?.kwp ? i18n.num(Math.round(x.kwh / x.rows[0].kwp)) : '—'}</td>
      ${money ? html`<td class="num mono p2">${x.months ? i18n.money(x.revenue) : '—'}</td>` : ''}<td class="num p3">${x.missing ? html`<span class="badge badge-warn">${i18n.num(x.missing)}</span>` : '0'}</td></tr>`)}</tbody></table></div></section>
  <p class="muted small loss-note">${estTag(app)} ${t('prod.how')}</p>`;
}

export const prodActions = {
  async prodEnter(app, el) {
    const { t, repo } = app;
    const months = lastMonths(app.clock.todayIso(), 13).reverse();
    const siteId = el.dataset.site || '';
    const month = el.dataset.month || months[1];
    const cur = siteId ? repo.get('production', `prod_${siteId}_${month}`) : null;
    const v = await app.form({
      title: t('prod.enter'), submitLabel: t('common.save'), body: html`<p class="muted small">${t('prod.enterHelp')}</p>`,
      fields: [
        ...(siteId ? [] : [{ name: 'siteId', label: t('common.site'), type: 'select', required: true, placeholder: t('common.choose'), options: sites(repo).map((s) => ({ value: s.id, label: `${s.code} · ${s.name}` })) }]),
        { name: 'month', label: t('prod.month'), type: 'select', required: true, value: month, options: months.map((m) => ({ value: m, label: monthName(app, m) })) },
        { name: 'kwh', label: t('prod.kwhLabel'), type: 'number', required: true, value: cur?.kwh ?? '' },
        { name: 'irradiation', label: t('prod.irrLabel'), type: 'number', value: cur?.irradiation ?? '', advanced: true, help: t('prod.prHelp') },
        { name: 'note', label: t('prod.note'), value: cur?.note ?? '', advanced: true },
      ],
    });
    if (!v) return;
    const r = app.run('production.record', { siteId: siteId || v.siteId, month: v.month, kwh: parseKwh(v.kwh), irradiation: v.irradiation ? parseKwh(v.irradiation) : null, note: v.note, source: 'meter' });
    if (r.ok) { app.toast(t('prod.saved')); app.renderMain(); }
  },
  async prodFile(app, el) {
    const { t } = app;
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    let rows;
    try { rows = file.name.toLowerCase().endsWith('.csv') ? parseCsv(await file.text()) : await readXlsx(await file.arrayBuffer()); } catch (e) { app.toast(t(`err.${e?.code || 'not_xlsx'}`), 'err'); return; }
    let h = -1; let guess = null;
    for (let i = 0; i < Math.min(10, rows.length); i++) { const m = guessProdMapping((rows[i] || []).map(String)); if (m.site !== null && m.month !== null && m.kwh !== null) { h = i; guess = m; break; } }
    if (h < 0) { app.toast(t('prod.noHeader'), 'err'); return; }
    const headers = rows[h].map((c) => String(c ?? ''));
    const opts = [{ value: '', label: t('alm.noColumn') }, ...headers.map((c, i) => ({ value: String(i), label: c || `#${i + 1}` }))];
    const body = rows.slice(h + 1).filter((r) => (r || []).some((c) => String(c ?? '').trim()));
    const v = await app.form({ title: t('alm.mapTitle'), submitLabel: t('prod.importN', { n: body.length }),
      body: html`<p><strong>${file.name}</strong> · ${t('alm.rowsFound', { n: body.length })}</p><p class="muted small">${t('prod.mapHelp')}</p>`,
      fields: PROD_FIELDS.map((fd) => ({ name: `m_${fd.key}`, label: t(`prod.f.${fd.key}`), type: 'select', required: !!fd.required, value: guess[fd.key] === null ? '' : String(guess[fd.key]), options: opts, section: t('alm.mapSection') })) });
    if (!v) return;
    const col = (k) => (v[`m_${k}`] === '' ? null : Number(v[`m_${k}`]));
    const items = body.map((r) => ({ site: String(r[col('site')] ?? ''), month: parseMonth(r[col('month')]), kwh: parseKwh(r[col('kwh')]), irradiation: col('irradiation') === null ? null : parseKwh(r[col('irradiation')]) }));
    const res = app.run('production.import', { fileName: file.name, rows: items });
    if (res.ok) { app.toast(t('prod.imported', res.result)); app.renderMain(); }
  },
};
export { monthRow };
