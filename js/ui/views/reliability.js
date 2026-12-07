import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { barChart } from '../components/charts.js';
import { downloadCsv } from './importCommon.js';
import { typeName } from '../../domain/catalog.js';
import { presetRange, RANGES } from '../../domain/costs.js';
import { reliability, MIN_FAILURES, REPEAT_DAYS } from '../../domain/reliability.js';
import { lossBetween } from '../../domain/energyLoss.js';
import { settingsButton, lossCard } from '../lossUi.js';

export const title = (app) => app.t('rel.title');

const curQuery = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
const TONE = { recorded: 'ok', entered: 'warn', calculated: 'info' };

function scope(app, q) {
  const today = app.clock.todayIso();
  const range = RANGES.includes(q.range) ? q.range : 'last12';
  const r = presetRange(range, today);
  return { range, site: q.site || '', from: r.from, to: r.to, today, typeId: q.type || '', manufacturer: q.mfr || '', modelId: q.model || '', equipmentId: q.asset || '' };
}

// Hours as "x h", "x d" or "x.x y" so long MTBFs stay readable.
export function duration(app, hours) {
  const { i18n, t } = app;
  if (hours == null) return null;
  if (hours < 48) return `${i18n.num(Math.round(hours * 10) / 10)} ${t('rel.unit.h')}`;
  if (hours < 24 * 365) return `${i18n.num(Math.round(hours / 24))} ${t('rel.unit.d')}`;
  return `${i18n.num(Math.round(hours / 8766 * 10) / 10)} ${t('rel.unit.y')}`;
}

// A figure with its provenance tag, sample size and formula. Thin samples are never shown as numbers.
function metric(app, { label, value, kind, n, formula, href }) {
  const { t } = app;
  const body = html`<span class="kpi-label">${label}</span><span class="kpi-value">${value ?? '—'}</span>
    <span class="kpi-sub">${value == null ? t('rel.notEnough', { n, min: MIN_FAILURES }) : t('rel.sample', { n })}</span><span class="kpi-sub"><span class="badge badge-${TONE[kind]} prov">${t(`rel.prov.${kind}`)}</span></span><span class="kpi-sub">${formula}</span>`;
  return href ? html`<a class="kpi metric" href="${href}">${body}</a>` : html`<div class="kpi metric">${body}</div>`;
}

const tag = (app, kind) => html`<span class="badge badge-${TONE[kind]} prov">${app.t(`rel.prov.${kind}`)}</span>`;
const pct = (app, r) => (r == null ? null : `${app.i18n.num(Math.round(r * 100))}%`);

function compute(app, q) {
  const sc = scope(app, q);
  return { sc, r: reliability(app.repo, sc) };
}

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const { sc, r } = compute(app, q);
  const sites = repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const money = app.can('viewCosts');
  const nowIso = app.clock.nowIso();
  const toIso = sc.to ? `${sc.to}T23:59:59Z` : nowIso;
  const lost = lossBetween(repo, app.settings(), { from: sc.from, to: toIso < nowIso ? toIso : nowIso, siteId: sc.site, nowIso });
  const unitName = (id) => repo.get('equipment', id)?.assetCode || id;
  const modelName = (id) => { const m = repo.get('models', id); return m ? `${m.manufacturer} ${m.model}` : id; };
  const tName = (id) => { const x = repo.get('equipmentTypes', id); return x ? typeName(x, i18n.lang) : t('costs.none'); };
  const siteName = (eid) => { const ins = repo.where('installations', (i) => i.equipmentId === eid).sort((a, b) => (b.to || '9999').localeCompare(a.to || '9999'))[0]; let p = ins && repo.get('positions', ins.positionId); while (p?.parentId) p = repo.get('positions', p.parentId); return p?.code || '—'; };
  const sel = (id, k, label, value, opts) => html`<div class="field"><label for="${id}">${label}</label><select class="select" id="${id}" data-change="relFilter" data-k="${k}">${opts.map(([v, text]) => html`<option value="${v}" ${v === value ? 'selected' : ''}>${text}</option>`)}</select></div>`;
  const filters = html`<section class="card"><div class="cost-filters">
    ${sel('rf-range', 'range', t('costs.period'), sc.range, RANGES.map((x) => [x, t(`costs.ranges.${x}`)]))}
    ${sel('rf-site', 'site', t('costs.plant'), sc.site, [['', t('costs.allPlants')], ...sites.map((s) => [s.id, s.name])])}
    ${sel('rf-type', 'type', t('ov.category'), sc.typeId, [['', t('rel.all')], ...repo.all('equipmentTypes').map((x) => [x.id, typeName(x, i18n.lang)])])}
    ${sel('rf-mfr', 'mfr', t('common.manufacturer'), sc.manufacturer, [['', t('rel.all')], ...[...new Set(repo.all('models').map((m) => m.manufacturer))].sort().map((m) => [m, m])])}
    ${sel('rf-model', 'model', t('common.model'), sc.modelId, [['', t('rel.all')], ...repo.all('models').filter((m) => !sc.manufacturer || m.manufacturer === sc.manufacturer).map((m) => [m.id, `${m.manufacturer} ${m.model}`])])}
    ${sel('rf-asset', 'asset', t('catalog.assetId'), sc.equipmentId, [['', t('rel.all')], ...repo.all('equipment').filter((e) => e.assetCode && (!sc.modelId || e.modelId === sc.modelId)).slice(0, 400).map((e) => [e.id, e.assetCode])])}</div></section>`;
  const drill = r.failureList.length ? card({ title: t('rel.sourceRecords', { n: r.failureList.length }), icon: 'clipboard-list', flush: true, body: html`<details class="rel-source"><summary>${t('rel.showSources')}</summary><div class="table-wrap"><table class="dt"><tbody>${r.failureList.slice(0, 200).map((w) => html`<tr data-failure="${w.id}"><td><a class="mono" href="#/work-orders/${w.id}">${w.number}</a></td><td>${w.title}</td><td><a class="mono" href="#/units/${w.equipmentId}">${unitName(w.equipmentId)}</a></td><td class="nowrap">${i18n.date(w.reportedAt)}</td><td>${w.completedAt ? i18n.date(w.completedAt) : '—'}</td></tr>`)}</tbody></table></div></details>` }) : '';
  const unitNote = r.unitScoped ? html`<p class="notice" role="note">${icon('info', 14)} ${t('rel.unitScopeNote')}</p>` : '';
  const note = html`<section class="card rel-note"><strong>${t('rel.howTitle')}</strong><ul>
    <li>${tag(app, 'recorded')} ${t('rel.how.recorded')}</li><li>${tag(app, 'entered')} ${t('rel.how.entered')}</li><li>${tag(app, 'calculated')} ${t('rel.how.calculated')}</li>
    <li>${t('rel.how.failure')}</li><li>${t('rel.how.mtbf')}</li><li>${t('rel.howUnit')}</li></ul></section>`;
  const tiles = html`<section class="kpi-grid">
    ${metric(app, { label: t('rel.failures'), value: i18n.num(r.failures), kind: 'recorded', n: r.failures, formula: t('rel.f.failures') })}
    ${metric(app, { label: t('rel.mttr'), value: duration(app, r.mttr.hours), kind: 'calculated', n: r.mttr.n, formula: t('rel.f.mttr') })}
    ${metric(app, { label: t('rel.toStart'), value: duration(app, r.mttr.toStartHours), kind: 'calculated', n: r.mttr.nStart, formula: t('rel.f.toStart') })}
    ${metric(app, { label: t('rel.downtime'), value: r.downtime.n ? duration(app, r.downtime.hours) : null, kind: 'calculated', n: r.downtime.n, formula: t('rel.f.downtime') })}
    ${r.unitScoped ? metric(app, { label: t('rel.lostKwh'), value: r.downtime.lostKWh ? `${i18n.num(Math.round(r.downtime.lostKWh))} kWh` : null, kind: 'entered', n: r.failures, formula: t('rel.f.lost') })
      : metric(app, { label: t('loss.period'), value: money ? i18n.money(lost.value) : `${i18n.num(lost.kwh)} kWh`, kind: 'calculated', n: r.failures, formula: money ? `${i18n.num(lost.kwh)} kWh · ${t('loss.formula')}` : t('loss.formula') })}
    ${r.unitScoped ? '' : metric(app, { label: t('rel.pmRate'), value: pct(app, r.pm.rate), kind: 'calculated', n: r.pm.due, formula: t('rel.f.pm', { done: r.pm.onTime, due: r.pm.due }), href: '#/maintenance' })}
    ${metric(app, { label: t('rel.woRate'), value: pct(app, r.completion.rate), kind: 'calculated', n: r.completion.total, formula: t('rel.f.wo', { done: r.completion.finished, total: r.completion.total }) })}</section>`;
  const failChart = card({ title: t('rel.trendFailures'), icon: 'alert-triangle', body: barChart(r.trend.map((m) => ({ label: m.month, short: m.month.slice(5), value: m.failures })), { tone: 'danger', fmt: (n) => i18n.num(n), empty: t('rel.noFailures') }) });
  const repChart = card({ title: t('rel.trendMttr'), icon: 'clock', body: barChart(r.trend.map((m) => ({ label: m.month, short: m.month.slice(5), value: m.repairHours || 0 })), { tone: 'info', fmt: (n) => `${i18n.num(Math.round(n * 10) / 10)} ${t('rel.unit.h')}`, empty: t('rel.noFailures') }) });
  const typeTable = card({ title: t('rel.byType'), icon: 'cpu', actions: tag(app, 'calculated'), flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.type')}</th><th class="num">${t('rel.units')}</th><th class="num">${t('rel.failures')}</th><th class="num">${t('rel.mtbf')}</th><th class="num">${t('rel.perUnitYear')}</th></tr></thead><tbody>
    ${r.types.map((x) => html`<tr><td>${tName(x.key)}</td><td class="num">${i18n.num(x.units)}</td><td class="num">${i18n.num(x.failures)}</td><td class="num">${x.mtbfHours ? duration(app, x.mtbfHours) : html`<span class="muted small">${t('rel.notEnough', { n: x.failures, min: MIN_FAILURES })}</span>`}</td><td class="num">${x.failures ? i18n.num(Math.round(x.perUnitYear * 1000) / 1000) : '—'}</td></tr>`)}</tbody></table></div>` });
  const modelTable = r.models.length ? card({ title: t('rel.byModel'), icon: 'layers', actions: tag(app, 'calculated'), flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.model')}</th><th class="num">${t('rel.units')}</th><th class="num">${t('rel.failures')}</th><th class="num">${t('rel.perUnitYear')}</th></tr></thead><tbody>
    ${r.models.slice(0, 8).map((x) => html`<tr><td>${modelName(x.key)}</td><td class="num">${i18n.num(x.units)}</td><td class="num">${i18n.num(x.failures)}</td><td class="num">${i18n.num(Math.round(x.perUnitYear * 1000) / 1000)}</td></tr>`)}</tbody></table></div>` }) : '';
  const mix = card({ title: t('rel.mix'), icon: 'wrench', actions: tag(app, 'recorded'), flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('costs.type')}</th><th class="num">${t('costs.wos')}</th><th class="num">${t('rel.labourHours')}</th>${money ? html`<th class="num">${t('costs.net')}</th>` : ''}</tr></thead><tbody>
    ${r.mix.map((x) => html`<tr><td>${t(`wo.types.${x.type}`)}</td><td class="num">${i18n.num(x.wos)}</td><td class="num">${i18n.num(Math.round(x.hours * 10) / 10)}</td>${money ? html`<td class="num">${i18n.money(x.cost)}</td>` : ''}</tr>`)}</tbody></table></div>` });
  const repeats = r.units.filter((u) => u.failures >= MIN_FAILURES);
  const unitTable = card({ title: t('rel.repeated'), icon: 'repeat', actions: html`${tag(app, 'recorded')}`, flush: true, body: repeats.length ? html`<p class="muted small rel-note">${t('rel.repeatedHelp', { days: REPEAT_DAYS })}</p><div class="table-wrap"><table class="dt"><thead><tr><th>${t('rel.unitCol')}</th><th>${t('common.model')}</th><th>${t('costs.plant')}</th><th class="num">${t('rel.failures')}</th><th class="num">${t('rel.repeatsIn', { days: REPEAT_DAYS })}</th><th class="num">${t('rel.interval')}</th><th>${t('rel.lastFailure')}</th></tr></thead><tbody>
    ${repeats.slice(0, 15).map((u) => { const e = repo.get('equipment', u.equipmentId); return html`<tr><td><a class="mono" href="#/units/${u.equipmentId}">${unitName(u.equipmentId)}</a></td><td>${modelName(e?.modelId)}</td><td class="mono">${siteName(u.equipmentId)}</td><td class="num">${i18n.num(u.failures)}</td><td class="num">${i18n.num(u.repeats)}</td><td class="num">${duration(app, u.intervalHours)}</td><td>${i18n.date(u.last)}</td></tr>`; })}</tbody></table></div>`
    : html`<div class="empty-state">${t('rel.noRepeats')}</div>` });
  return html`<div class="page-head"><div><h1>${t('rel.title')}</h1><div class="sub">${sc.from ? i18n.date(sc.from) : '…'} – ${i18n.date(sc.to || sc.today)} · ${t('rel.sub')}</div></div>
    <div class="page-actions">${settingsButton(app, 'btn')}<button class="btn" type="button" data-action="relCsv">${icon('download', 16)}${t('rel.csv')}</button></div></div>
  ${filters}${unitNote}${note}${tiles}${r.unitScoped ? '' : lossCard(app, sc.site)}<div class="grid-2">${failChart}${repChart}</div>${typeTable}<div class="grid-2">${modelTable}${r.unitScoped ? '' : mix}</div>${unitTable}${drill}`;
}

export const actions = {
  relFilter(app, el) {
    const q = curQuery();
    q[el.dataset.k] = el.value;
    if (el.dataset.k === 'range' && el.value === 'last12') delete q.range;
    app.navigate(`#/reliability?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`);
  },
  relCsv(app) {
    const { repo } = app;
    const { r } = compute(app, curQuery());
    downloadCsv(`reliability-units-${app.clock.todayIso()}.csv`, [['asset', 'model', 'failures', 'repeatsWithinDays', 'meanIntervalHours', 'lastFailure', 'problemCodes'],
      ...r.units.map((u) => { const e = repo.get('equipment', u.equipmentId); const m = repo.get('models', e?.modelId); return [e?.assetCode || u.equipmentId, m ? `${m.manufacturer} ${m.model}` : '', u.failures, u.repeats, u.intervalHours == null ? '' : Math.round(u.intervalHours), u.last.slice(0, 10), u.codes.join(' ')]; })]);
  },
};
