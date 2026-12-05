import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { barChart } from '../components/charts.js';
import { deliverCsv } from '../exportFile.js';
import { userName } from './common.js';
import { WO_STATUSES, WO_TYPES } from '../../domain/workorders.js';
import { downtimeReport } from '../../domain/incidents.js';
import { comparison, costRows, applyFilters, totals, groupBy, labourByUser, monthly, filtersFromQuery, GROUPS, RANGES } from '../../domain/costs.js';

export const title = (app) => app.t('costs.title');

const curQuery = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
const go = (app, q) => app.navigate(`#/costs?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`);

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
  const series = monthly(rows, f.from || '', to);
  const filters = html`<section class="card"><div class="cost-filters">
    ${select('cf-range', 'range', t('costs.period'), f.range === 'custom' ? '' : f.range, [...(f.range === 'custom' ? [['', t('costs.custom')]] : []), ...RANGES.map((r) => [r, t(`costs.ranges.${r}`)])])}
    <div class="field"><label for="cf-from">${t('costs.from')}</label><input class="input" type="date" id="cf-from" data-change="costFilter" data-k="from" value="${f.from}"></div>
    <div class="field"><label for="cf-to">${t('costs.to')}</label><input class="input" type="date" id="cf-to" data-change="costFilter" data-k="to" value="${f.to}"></div>
    ${select('cf-site', 'site', t('costs.plant'), f.site, [['', t('costs.allPlants')], ...sites.map((s) => [s.id, s.name])])}
    ${select('cf-eq', 'eq', t('costs.equipment'), f.eq, [['', t('costs.allEquipment')], ...assets.map((e) => [e.assetCode, `${e.assetCode} · ${e.serial}`])])}
    ${select('cf-cat', 'cat', t('ov.category'), f.cat, [['', t('rel.all')], ...[...new Set(repo.all('equipmentTypes').map((x) => x.category))].filter(Boolean).sort().map((c) => [c, t(`catalog.categories.${c}`)])])}
    ${select('cf-type', 'type', t('costs.type'), f.type, [['', t('costs.allTypes')], ...WO_TYPES.map((x) => [x, t(`wo.types.${x}`)])])}
    ${select('cf-tech', 'tech', t('costs.technician'), f.tech, [['', t('costs.allTechs')], ...techs.map((u) => [u.id, u.name])])}
    ${select('cf-status', 'status', t('costs.status'), f.status, [['', t('costs.allStatuses')], ...WO_STATUSES.map((x) => [x, t(`wo.status.${x}`)])])}
  </div></section>`;
  const costCardTile = (key, tone, value, sub, extra = '') => html`<section class="card cost-tile" data-cost="${key}"><div class="cost-tile-head"><span class="kpi-label">${t(key === 'net' ? 'costs.net' : `costs.kinds.${key}`)}</span><span class="kpi-value">${m(value)}</span><span class="kpi-sub">${sub || ' '}</span></div>${barChart(series.map((mo) => ({ label: mo.month, short: mo.month.slice(5), value: key === 'net' ? mo.net : mo[key] })), { tone, fmt: m, empty: t('costs.noData') })}${extra}</section>`;
  const kpis = html`<div class="cost-cards">
    ${costCardTile('labour', 'info', sum.labour, t('costs.hours', { n: i18n.num(Math.round(sum.hours * 10) / 10) }))}
    ${costCardTile('part', 'ok', sum.part)}
    ${costCardTile('external', 'warn', sum.external)}
    ${costCardTile('replacement', 'danger', sum.replacement)}
    ${costCardTile('net', 'primary', sum.net, t('costs.woCount', { n: sum.wos }), html`<p class="kpi-sub cost-credit">${t('costs.credits')}: ${m(sum.credit ? -sum.credit : 0)}</p>`)}</div>`;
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
  const cmp = comparison(repo, f, app.clock.todayIso());
  const dt = downtimeReport(repo, { from: f.from, to: f.to, siteId: f.site, nowIso: app.clock.nowIso() });
  const dtH = Math.round((dt.plantMinutes + dt.equipmentMinutes) / 6) / 10;
  const dl = (k) => { const d = cmp.delta[k]; return html`<td class="num">${d.abs ? `${d.abs > 0 ? '+' : ''}${m(d.abs)}` : '—'}</td><td class="num">${d.pct === null ? '—' : `${d.pct > 0 ? '+' : ''}${i18n.num(d.pct, 1)}%`}</td>`; };
  const cmpCard = cmp ? card({ title: t('fin.compare'), icon: 'activity', flush: true, body: html`<div class="table-wrap"><table class="dt" data-compare><thead><tr><th></th><th class="num">${i18n.date(cmp.range.from)} – ${i18n.date(cmp.range.to)}</th><th class="num">${i18n.date(cmp.range.prevFrom)} – ${i18n.date(cmp.range.prevTo)}</th><th class="num">${t('fin.change')}</th><th class="num">%</th></tr></thead><tbody>
    ${['labour', 'part', 'external', 'replacement', 'credit', 'net'].map((k) => html`<tr data-row="${k}"><td>${k === 'credit' ? t('fin.warrantyCredit') : k === 'net' ? t('costs.net') : t(`costs.kinds.${k}`)}</td><td class="num">${m(cmp.current[k])}</td><td class="num">${m(cmp.previous[k])}</td>${dl(k)}</tr>`)}
    <tr data-row="prev"><td>${t('fin.preventive')}</td><td class="num">${m(cmp.split.current.preventive)}</td><td class="num">${m(cmp.split.previous.preventive)}</td><td></td><td></td></tr>
    <tr data-row="corr"><td>${t('fin.corrective')}</td><td class="num">${m(cmp.split.current.corrective)}</td><td class="num">${m(cmp.split.previous.corrective)}</td><td></td><td></td></tr></tbody></table></div>` }) : html`<p class="muted small">${t('fin.noCompare')}</p>`;
  const dtCard = html`<p class="muted small" data-downtime>${icon('clock', 14)} ${t('fin.downtime', { h: i18n.num(dtH, 1) })} <a href="#/incidents?tab=downtime">${t('inc.downtime')}</a></p>`;
  const method = html`<details class="fin-method"><summary>${t('fin.methodTitle')}</summary><ul><li>${t('fin.m1')}</li><li>${t('fin.m2')}</li><li>${t('fin.m3')}</li><li>${t('fin.m4')}</li></ul></details>`;
  return html`<div class="page-head"><div><h1>${t('costs.title')}</h1><div class="sub">${f.from || f.to ? `${f.from ? i18n.date(f.from) : '…'} – ${f.to ? i18n.date(f.to) : '…'}` : t('costs.ranges.all')} · ${t('costs.note')}</div></div>
    <div class="page-actions">${app.can('exportData') ? html`<button class="btn" type="button" data-action="costCsv" data-mode="group">${icon('download', 16)}${t('costs.csvGroup')}</button><button class="btn" type="button" data-action="costCsv" data-mode="lines">${icon('download', 16)}${t('costs.csvLines')}</button>` : ''}</div></div>
  ${filters}${kpis}${cmpCard}${dtCard}
  ${card({ title: t('costs.breakdown'), icon: 'layers', flush: true, body: html`<div class="cost-tabs">${tabs}</div>${table}` })}${labourCard}${method}`;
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
      deliverCsv(app, `maintenance-cost-lines-${day}.csv`, [['date', 'workOrder', 'status', 'type', 'plant', 'block', 'asset', 'assignee', 'kind', 'hours', 'amount', 'note'],
        ...[...rows].sort((a, b) => a.date.localeCompare(b.date)).map((r) => [r.date, r.number, t(`wo.status.${r.status}`), t(`wo.types.${r.type}`), nameOf(app, 'site', r.siteId), nameOf(app, 'block', r.blockId) , r.equipmentId ? repo.get('equipment', r.equipmentId)?.assetCode || '' : '', r.assigneeId ? userName(app, r.assigneeId) : '', t(`costs.kinds.${r.kind === 'warranty_credit' ? 'credit' : r.kind}`), r.hours || '', r.amount, r.note])]);
      return;
    }
    const by = GROUPS.includes(q.by) ? q.by : 'site';
    deliverCsv(app, `maintenance-cost-by-${by}-${day}.csv`, [[t(`costs.by.${by}`), 'workOrders', 'labour', 'parts', 'external', 'replacement', 'credits', 'net'],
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
