import { html } from '../html.js';
import { icon } from '../icons.js';
import { card, kpiTile } from '../components/cards.js';
import { stackedBars } from '../components/charts.js';
import { downloadCsv } from './importCommon.js';
import { userName } from './common.js';
import { WO_STATUSES, WO_TYPES } from '../../domain/workorders.js';
import { costRows, applyFilters, totals, groupBy, labourByUser, monthly, filtersFromQuery, GROUPS, RANGES } from '../../domain/costs.js';

export const title = (app) => app.t('costs.title');

const curQuery = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
const go = (app, q) => app.navigate(`#/costs?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`);
const SERIES = [['labour', 'info'], ['part', 'ok'], ['external', 'warn'], ['replacement', 'danger']];

function nameOf(app, by, key) {
  const { repo, t } = app;
  if (!key) return t('costs.none');
  if (by === 'site') return repo.get('positions', key)?.name || repo.get('positions', key)?.code || key;
  if (by === 'block') return repo.get('positions', key)?.code || key;
  if (by === 'equipment') { const e = repo.get('equipment', key); const m = e && repo.get('models', e.modelId); return e ? `${e.assetCode || e.serial}${m ? ` · ${m.manufacturer} ${m.model}` : ''}` : key; }
  if (by === 'type') return t(`wo.types.${key}`);
  if (by === 'category') return t(`wo.categories.${key}`);
  return userName(app, key);
}

function data(app, q) {
  const f = filtersFromQuery(q, app.clock.todayIso());
  const rows = applyFilters(app.repo, costRows(app.repo), f);
  return { f, rows, sum: totals(rows) };
}

const select = (id, k, label, value, opts) => html`<div class="field"><label for="${id}">${label}</label><select class="select" id="${id}" data-change="costFilter" data-k="${k}">${opts.map(([v, text]) => html`<option value="${v}" ${v === value ? 'selected' : ''}>${text}</option>`)}</select></div>`;

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const { f, rows, sum } = data(app, q);
  const by = GROUPS.includes(q.by) ? q.by : 'site';
  const m = (n) => i18n.money(n);
  const sites = repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const techs = repo.where('users', (u) => u.active && repo.where('workOrders', (w) => w.assigneeId === u.id).length).sort((a, b) => a.name.localeCompare(b.name));
  const assets = [...new Set(costRows(repo).map((r) => r.equipmentId).filter(Boolean))].map((id) => repo.get('equipment', id)).filter(Boolean).sort((a, b) => String(a.assetCode).localeCompare(String(b.assetCode)));
  const to = f.to || app.clock.todayIso();
  const trend = monthly(rows, f.from || '', to).map((mo) => ({ label: mo.month, short: i18n.lang === 'mk' ? mo.month.slice(2) : mo.month.slice(2), parts: SERIES.map(([k]) => ({ key: k, value: mo[k] })) }));
  const filters = html`<section class="card"><div class="cost-filters">
    ${select('cf-range', 'range', t('costs.period'), f.range === 'custom' ? '' : f.range, [...(f.range === 'custom' ? [['', t('costs.custom')]] : []), ...RANGES.map((r) => [r, t(`costs.ranges.${r}`)])])}
    <div class="field"><label for="cf-from">${t('costs.from')}</label><input class="input" type="date" id="cf-from" data-change="costFilter" data-k="from" value="${f.from}"></div>
    <div class="field"><label for="cf-to">${t('costs.to')}</label><input class="input" type="date" id="cf-to" data-change="costFilter" data-k="to" value="${f.to}"></div>
    ${select('cf-site', 'site', t('costs.plant'), f.site, [['', t('costs.allPlants')], ...sites.map((s) => [s.id, s.name])])}
    ${select('cf-eq', 'eq', t('costs.equipment'), f.eq, [['', t('costs.allEquipment')], ...assets.map((e) => [e.assetCode, `${e.assetCode} · ${e.serial}`])])}
    ${select('cf-type', 'type', t('costs.type'), f.type, [['', t('costs.allTypes')], ...WO_TYPES.map((x) => [x, t(`wo.types.${x}`)])])}
    ${select('cf-tech', 'tech', t('costs.technician'), f.tech, [['', t('costs.allTechs')], ...techs.map((u) => [u.id, u.name])])}
    ${select('cf-status', 'status', t('costs.status'), f.status, [['', t('costs.allStatuses')], ...WO_STATUSES.map((x) => [x, t(`wo.status.${x}`)])])}
  </div></section>`;
  const kpis = html`<section class="kpi-grid">
    ${kpiTile({ label: t('costs.net'), value: m(sum.net), icon: 'clipboard-list', sub: t('costs.woCount', { n: sum.wos }) })}
    ${kpiTile({ label: t('costs.kinds.labour'), value: m(sum.labour), icon: 'wrench', sub: t('costs.hours', { n: i18n.num(Math.round(sum.hours * 10) / 10) }) })}
    ${kpiTile({ label: t('costs.kinds.part'), value: m(sum.part), icon: 'package' })}
    ${kpiTile({ label: t('costs.kinds.external'), value: m(sum.external), icon: 'truck' })}
    ${kpiTile({ label: t('costs.kinds.replacement'), value: m(sum.replacement), icon: 'repeat' })}
    ${kpiTile({ label: t('costs.credits'), value: m(sum.credit ? -sum.credit : 0), icon: 'shield-check', tone: sum.credit ? 'ok' : '' })}</section>`;
  const chart = card({ title: t('costs.trend'), icon: 'activity', body: html`${stackedBars(trend, SERIES.map(([k, tone]) => ({ key: k, tone, label: t(`costs.kinds.${k}`) })), { fmt: m, empty: t('costs.noData') })}` });
  const groups = groupBy(rows, by);
  const cell = (n) => html`<td class="num">${n ? m(n) : '—'}</td>`;
  const label = (g) => {
    const nm = nameOf(app, by, g.key);
    if (by === 'block' && g.key) return html`<a href="#/blocks/${g.key}">${nm}</a>`;
    if (by === 'category' || !g.key) return nm;
    return html`<button class="link-btn" type="button" data-action="costDrill" data-by="${by}" data-key="${g.key}">${nm}</button>`;
  };
  const tabs = html`<nav class="tabs" aria-label="${t('costs.groupBy')}">${GROUPS.map((g) => html`<a href="#/costs?${new URLSearchParams({ ...q, by: g })}" aria-current="${g === by ? 'page' : 'false'}">${t(`costs.by.${g}`)}</a>`)}</nav>`;
  const table = groups.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t(`costs.by.${by}`)}</th><th class="num">${t('costs.wos')}</th><th class="num">${t('costs.kinds.labour')}</th><th class="num">${t('costs.kinds.part')}</th><th class="num">${t('costs.kinds.external')}</th><th class="num">${t('costs.kinds.replacement')}</th><th class="num">${t('costs.credits')}</th><th class="num">${t('costs.net')}</th></tr></thead>
    <tbody>${groups.map((g) => html`<tr><td>${label(g)}</td><td class="num">${i18n.num(g.wos)}</td>${cell(g.labour)}${cell(g.part)}${cell(g.external)}${cell(g.replacement)}${cell(-g.credit)}<td class="num"><b>${m(g.net)}</b></td></tr>`)}</tbody>
    <tfoot><tr><th>${t('common.total')}</th><th class="num">${i18n.num(sum.wos)}</th><td class="num">${m(sum.labour)}</td><td class="num">${m(sum.part)}</td><td class="num">${m(sum.external)}</td><td class="num">${m(sum.replacement)}</td><td class="num">${m(sum.credit ? -sum.credit : 0)}</td><td class="num"><b>${m(sum.net)}</b></td></tr></tfoot></table></div>`
    : html`<div class="empty-state">${t('costs.noData')}</div>`;
  const labour = by === 'tech' ? labourByUser(rows) : [];
  const labourCard = labour.length ? card({ title: t('costs.labourBy'), icon: 'clock', flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('costs.by.tech')}</th><th class="num">${t('costs.wos')}</th><th class="num">${t('costs.hoursCol')}</th><th class="num">${t('costs.kinds.labour')}</th></tr></thead><tbody>${labour.map((x) => html`<tr><td>${x.key ? userName(app, x.key) : t('costs.none')}</td><td class="num">${i18n.num(x.wos)}</td><td class="num">${i18n.num(Math.round(x.hours * 10) / 10)}</td><td class="num">${m(x.amount)}</td></tr>`)}</tbody></table></div>` }) : '';
  return html`<div class="page-head"><div><h1>${t('costs.title')}</h1><div class="sub">${f.from || f.to ? `${f.from ? i18n.date(f.from) : '…'} – ${f.to ? i18n.date(f.to) : '…'}` : t('costs.ranges.all')} · ${t('costs.note')}</div></div>
    <div class="page-actions"><button class="btn" type="button" data-action="costCsv" data-mode="group">${icon('download', 16)}${t('costs.csvGroup')}</button><button class="btn" type="button" data-action="costCsv" data-mode="lines">${icon('download', 16)}${t('costs.csvLines')}</button></div></div>
  ${filters}${kpis}${chart}
  ${card({ title: t('costs.breakdown'), icon: 'layers', flush: true, body: html`<div class="cost-tabs">${tabs}</div>${table}` })}${labourCard}`;
}

const REVERSE = { site: 'site', equipment: 'eq', type: 'type', tech: 'tech' };
export const actions = {
  costFilter(app, el) {
    const q = curQuery();
    const k = el.dataset.k;
    q[k] = el.value;
    if (k === 'range') { delete q.from; delete q.to; if (el.value === 'last12') delete q.range; }
    if (k === 'from' || k === 'to') delete q.range;
    if (k === 'eq' && el.value) q.eq = el.value;
    go(app, q);
  },
  costDrill(app, el) {
    const q = curQuery();
    const k = REVERSE[el.dataset.by];
    if (!k) return;
    if (k === 'eq') q.eq = app.repo.get('equipment', el.dataset.key)?.assetCode || ''; else q[k] = el.dataset.key;
    go(app, q);
  },
  costCsv(app, el) {
    const { t, repo } = app;
    const q = curQuery();
    const { rows } = data(app, q);
    const day = app.clock.todayIso();
    if (el.dataset.mode === 'lines') {
      downloadCsv(`maintenance-cost-lines-${day}.csv`, [['date', 'workOrder', 'status', 'type', 'plant', 'block', 'asset', 'assignee', 'kind', 'hours', 'amount', 'note'],
        ...[...rows].sort((a, b) => a.date.localeCompare(b.date)).map((r) => [r.date, r.number, t(`wo.status.${r.status}`), t(`wo.types.${r.type}`), nameOf(app, 'site', r.siteId), nameOf(app, 'block', r.blockId) , r.equipmentId ? repo.get('equipment', r.equipmentId)?.assetCode || '' : '', r.assigneeId ? userName(app, r.assigneeId) : '', t(`costs.kinds.${r.kind === 'warranty_credit' ? 'credit' : r.kind}`), r.hours || '', r.amount, r.note])]);
      return;
    }
    const by = GROUPS.includes(q.by) ? q.by : 'site';
    downloadCsv(`maintenance-cost-by-${by}-${day}.csv`, [[t(`costs.by.${by}`), 'workOrders', 'labour', 'parts', 'external', 'replacement', 'credits', 'net'],
      ...groupBy(rows, by).map((g) => [nameOf(app, by, g.key), g.wos, g.labour, g.part, g.external, g.replacement, -g.credit, g.net])]);
  },
};

// Compact "last 12 months" card for unit and plant pages; null without the capability.
export function costCard(app, filter) {
  if (!app.can('viewCosts')) return '';
  const { t, i18n } = app;
  const today = app.clock.todayIso();
  const f = { ...filtersFromQuery({}, today), ...filter };
  const s = totals(applyFilters(app.repo, costRows(app.repo), f));
  const q = new URLSearchParams(Object.entries(filter).filter(([, v]) => v)).toString();
  return card({ title: t('costs.cardTitle'), icon: 'clipboard-list', actions: html`<a href="#/costs?${q}">${t('costs.openReport')}</a>`,
    body: html`<dl class="dl"><dt>${t('costs.net')}</dt><dd><b>${i18n.money(s.net)}</b></dd><dt>${t('costs.kinds.labour')}</dt><dd>${i18n.money(s.labour)}</dd><dt>${t('costs.kinds.part')}</dt><dd>${i18n.money(s.part)}</dd>
      <dt>${t('costs.kinds.external')}</dt><dd>${i18n.money(s.external)}</dd><dt>${t('costs.kinds.replacement')}</dt><dd>${i18n.money(s.replacement)}</dd><dt>${t('costs.wos')}</dt><dd>${i18n.num(s.wos)}</dd></dl>` });
}
