import { html } from '../html.js';
import { icon } from '../icons.js';
import { card, kpiTile } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { overview, MAINT } from '../../domain/overview.js';

// V4.3 multi-site operational overview. Counts come from registered records; every figure links to the records behind it.
export const title = (app) => app.t('ov.title');
const TONE = { ok: 'ok', attention: 'warn', overdue: 'danger' };

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const f = { siteId: q.site || '', category: q.cat || '', status: q.status || '', maint: MAINT.includes(q.maint) ? q.maint : '', from: q.from || '', to: q.to || '' };
  const today = app.clock.todayIso();
  const { rows, totals: T } = overview(repo, f, today);
  const sites = repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const cats = [...new Set(repo.all('equipmentTypes').map((x) => x.category))].filter(Boolean).sort();
  const sel = (k, label, opts, cur) => html`<label><span class="sr-only">${label}</span><select class="select" data-change="ovFilter" data-key="${k}" id="ovf-${k}"><option value="">${label}</option>${opts.map(([v, l]) => html`<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`)}</select></label>`;
  const bar = html`<div class="toolbar ov-filters">${sel('site', t('ov.plant'), sites.map((s) => [s.id, `${s.code} · ${s.name}`]), f.siteId)}${sel('cat', t('ov.category'), cats.map((c) => [c, t(`catalog.categories.${c}`)]), f.category)}${sel('status', t('ov.opStatus'), app.settings().statuses.map((s) => [s.id, t(`status.${s.id}`)]), f.status)}${sel('maint', t('ov.maintStatus'), MAINT.map((m) => [m, t(`ov.maint.${m}`)]), f.maint)}
    <label><span class="sr-only">${t('ov.from')}</span><input class="input" type="date" data-change="ovFilter" data-key="from" id="ovf-from" value="${f.from}" aria-label="${t('ov.from')}"></label><label><span class="sr-only">${t('ov.to')}</span><input class="input" type="date" data-change="ovFilter" data-key="to" id="ovf-to" value="${f.to}" aria-label="${t('ov.to')}"></label></div>`;
  const n = (v) => i18n.num(Math.round(v));
  const tiles = html`<div class="kpi-grid" data-totals>
    ${kpiTile({ label: t('ov.plants'), value: n(T.plants), icon: 'map-pin', href: '#/sites' })}${kpiTile({ label: t('ov.dc'), value: `${i18n.num(T.dcKwp, 1)} kWp`, icon: 'zap' })}${kpiTile({ label: t('ov.ac'), value: `${n(T.acKw)} kW`, icon: 'zap' })}
    ${kpiTile({ label: t('ov.units'), value: n(T.units), icon: 'cpu', href: '#/equipment' })}${kpiTile({ label: t('ov.operational'), value: n(T.operational), icon: 'circle-check', tone: 'ok' })}${kpiTile({ label: t('ov.faulty'), value: n(T.faulty), icon: 'circle-x', tone: T.faulty ? 'danger' : undefined })}${kpiTile({ label: t('ov.underMaint'), value: n(T.underMaintenance), icon: 'wrench', tone: T.underMaintenance ? 'warn' : undefined })}
    ${kpiTile({ label: t('ov.activeWo'), value: n(T.activeWo), icon: 'clipboard-list', href: '#/work-orders' })}${kpiTile({ label: t('ov.overdueMaint'), value: n(T.overdueWo + T.overduePm), icon: 'alert-triangle', tone: T.overdueWo + T.overduePm ? 'danger' : undefined, href: '#/work-orders?chip=overdue' })}${kpiTile({ label: t('ov.openFaults'), value: n(T.openFaults), icon: 'alert-triangle', href: '#/faults' })}</div>`;
  const body = rows.map((r) => html`<tr data-plant="${r.site.code}"><td><a href="#/sites/${r.site.id}"><strong>${r.site.code}</strong> ${r.site.name}</a></td><td class="num">${i18n.num(r.dcKwp, 1)}</td><td class="num">${n(r.acKw)}</td><td class="num">${n(r.units)}</td>
    <td class="num">${n(r.faulty)}</td><td class="num">${n(r.underMaintenance)}</td><td class="num"><a href="#/work-orders?site=${r.site.id}">${n(r.activeWo)}</a></td><td class="num">${n(r.overdueWo + r.overduePm)}</td><td class="num">${n(r.openFaults)}</td><td>${pill(t(`ov.maint.${r.maint}`), TONE[r.maint])}</td></tr>`);
  const table = card({ title: t('ov.byPlant'), icon: 'layers', flush: true, body: rows.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('ov.plant')}</th><th class="num">DC kWp</th><th class="num">AC kW</th><th class="num">${t('ov.units')}</th><th class="num">${t('ov.faulty')}</th><th class="num">${t('ov.underMaint')}</th><th class="num">${t('ov.activeWo')}</th><th class="num">${t('ov.overdueMaint')}</th><th class="num">${t('ov.openFaults')}</th><th>${t('ov.maintStatus')}</th></tr></thead><tbody>${body}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('common.noResults')}</p>` });
  return html`<div class="page-head"><div><h1>${t('ov.title')}</h1><div class="sub">${t('ov.sub')}</div></div></div>${bar}${tiles}${table}<p class="muted small">${icon('info', 14)} ${t('ov.method')}</p>`;
}

export const actions = {
  ovFilter(app, el) {
    const q = new URLSearchParams((location.hash.split('?')[1]) || '');
    if (el.value) q.set(el.dataset.key, el.value); else q.delete(el.dataset.key);
    const s = q.toString();
    location.hash = `#/overview${s ? `?${s}` : ''}`;
  },
};
