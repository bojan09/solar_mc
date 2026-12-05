import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { DATASETS, DATASET_FILTERS, CATEGORY_OF, ROW_WARN, buildDataset, scopeOf, makeContext, normaliseFilters } from '../../domain/exports.js';
import { buildXlsx } from '../../core/xlsxWrite.js';
import { deliver, deliverCsv, fileStamp } from '../exportFile.js';
import { statusInfo } from '../components/badge.js';
import { generate } from '../reportPdf.js';

export const title = (app) => app.t('exp.title');

// Page state survives re-renders (filters and choices).
const X = { pdf: 'equipmentRegister', sel: new Set(['equipment']), f: { site: '', block: '', type: '', status: '', installFrom: '', installTo: '', maintFrom: '', maintTo: '' }, format: 'xlsx', busy: false };
const CATS = ['equipment', 'stations', 'structure', 'supply', 'maintenance'];
const label = (app) => (_k, key) => app.t(`exp.col.${key}`);
const active = () => new Set([...X.sel].flatMap((d) => DATASET_FILTERS[d]));

function counts(app) {
  const ctx = makeContext(app.repo);
  const f = { ...normaliseFilters(X.f), today: app.clock.todayIso() };
  return new Map([...X.sel].map((d) => [d, buildDataset(app.repo, d, f, label(app), ctx).count]));
}

export function render(app) {
  const { t, repo, i18n } = app;
  const can = app.can('exportData');
  const sites = H.childrenOf(repo, null);
  const blocks = X.f.site ? H.childrenOf(repo, X.f.site).filter((p) => p.kind === 'block') : sites.flatMap((s) => H.childrenOf(repo, s.id).filter((p) => p.kind === 'block'));
  const types = repo.all('equipmentTypes').sort((a, b) => (a.nameEn || a.name).localeCompare(b.nameEn || b.name));
  const used = active();
  const n = counts(app);
  const total = [...n.values()].reduce((s, v) => s + v, 0);
  const field = (key, text, control) => html`<div class="field"><label for="ex-${key}">${text}</label>${control}</div>`;
  const sel = (key, opts, placeholder) => html`<select class="select" id="ex-${key}" data-change="exFilter" data-k="${key}" ${used.has(key) ? '' : 'disabled'}><option value="">${placeholder}</option>${opts.map(([v, text]) => html`<option value="${v}" ${v === X.f[key] ? 'selected' : ''}>${text}</option>`)}</select>`;
  const dateIn = (key) => html`<input class="input" type="date" id="ex-${key}" data-change="exFilter" data-k="${key}" value="${X.f[key]}" ${used.has(key.startsWith('install') ? 'installDate' : 'maintDate') ? '' : 'disabled'}>`;
  const groups = CATS.map((c) => html`<fieldset class="ex-group"><legend>${t(`exp.cat.${c}`)}</legend>${DATASETS.filter((d) => CATEGORY_OF[d] === c).map((d) => html`<label class="check"><input type="checkbox" data-change="exDataset" data-key="${d}" ${X.sel.has(d) ? 'checked' : ''}><span>${t(`exp.ds.${d}`)}${X.sel.has(d) ? html` <span class="muted small">· ${i18n.num(n.get(d))} ${t('exp.rows')}</span>` : ''}</span></label>`)}</fieldset>`);
  const single = X.sel.size === 1;
  const filters = html`<div class="cost-filters">
    ${field('site', t('common.site'), sel('site', sites.map((s) => [s.id, `${s.code} · ${s.name}`]), t('exp.all')))}
    ${field('block', t('kind.block'), sel('block', blocks.map((b) => [b.id, b.code]), t('exp.all')))}
    ${field('type', t('exp.equipmentType'), sel('type', types.map((x) => [x.id, x.nameEn && app.i18n.lang === 'en' ? x.nameEn : x.name]), t('exp.all')))}
    ${field('status', t('common.status'), sel('status', app.settings().statuses.map((s) => [s.id, statusInfo(app, s.id).label]), t('exp.all')))}
    ${field('installFrom', t('exp.installFrom'), dateIn('installFrom'))}${field('installTo', t('exp.installTo'), dateIn('installTo'))}
    ${field('maintFrom', t('exp.maintFrom'), dateIn('maintFrom'))}${field('maintTo', t('exp.maintTo'), dateIn('maintTo'))}</div>
    <p class="muted small">${t('exp.filterHelp')}</p>`;
  const canPdf = app.can('exportReports');
  const pdfCard = card({ title: t('rep.cardTitle'), icon: 'file-text', body: html`<p class="muted small">${t('rep.cardHelp')}</p><div class="btn-row">
    <div class="field" style="min-width:220px"><label for="ex-pdf">${t('rep.cardTitle')}</label><select class="select" id="ex-pdf" data-change="exPdfKind">${['equipmentRegister', 'maintenance', 'inventory'].map((k) => html`<option value="${k}" ${X.pdf === k ? 'selected' : ''}>${t(`rep.kinds.${k}`)}</option>`)}</select></div>
    <button class="btn btn-primary" type="button" data-action="exPdf" ${canPdf && !X.busy ? '' : 'disabled'}>${icon('file-text', 16)}${t('rep.generate')}</button></div>${canPdf ? '' : html`<p class="muted small">${t('rep.needPermission')}</p>`}` });
  const disabled = !can || !X.sel.size || X.busy;
  // V5: explain the export scope before generating it.
  const fl = [['site', (v) => repo.get('positions', v)?.code], ['block', (v) => repo.get('positions', v)?.code], ['type', (v) => { const x = repo.get('equipmentTypes', v); return x && (app.i18n.lang === 'en' && x.nameEn ? x.nameEn : x.name); }], ['status', (v) => statusInfo(app, v).label],
    ['installFrom', (v) => i18n.date(v)], ['installTo', (v) => i18n.date(v)], ['maintFrom', (v) => i18n.date(v)], ['maintTo', (v) => i18n.date(v)]].filter(([k]) => X.f[k]).map(([k, fmt]) => `${t(`exp.scopeF.${k}`)}: ${fmt(X.f[k]) || X.f[k]}`);
  const scope = X.sel.size ? html`<div class="ex-scope" aria-live="polite"><strong>${t('exp.scopeTitle')}</strong><ul>${[...X.sel].map((d) => html`<li>${t(`exp.ds.${d}`)} — ${i18n.num(n.get(d) || 0)} ${t('exp.rows')}</li>`)}</ul>
    <p class="muted small">${fl.length ? `${t('exp.scopeFilters')}: ${fl.join(' · ')}` : t('exp.scopeAll')}</p></div>` : html`<p class="muted">${t('exp.scopeNone')}</p>`;
  const act = html`${scope}<div class="btn-row">
    <div class="field" style="min-width:160px"><label for="ex-format">${t('exp.format')}</label><select class="select" id="ex-format" data-change="exFormat"><option value="xlsx" ${X.format === 'xlsx' ? 'selected' : ''}>Excel (.xlsx)</option><option value="csv" ${X.format === 'csv' ? 'selected' : ''} ${single ? '' : 'disabled'}>CSV (.csv)</option></select></div>
    <button class="btn btn-primary" type="button" data-action="exDownload" ${disabled ? 'disabled' : ''}>${icon('download', 16)}${t('exp.download')}</button></div>
    ${total > ROW_WARN ? html`<p class="warn-note">${t('exp.large', { n: i18n.num(total) })}</p>` : ''}
    <p class="muted small">${t('exp.logged')}</p>`;
  return html`<div class="page-head"><div><h1>${t('exp.title')}</h1><div class="sub">${t('exp.sub')}</div></div></div>
    ${card({ title: t('exp.excel'), icon: 'file-text', body: html`<div class="ex-groups">${groups}</div>` })}
    ${card({ title: t('exp.filters'), icon: 'sliders', body: filters })}
    ${card({ title: t('exp.run'), icon: 'download', body: act })}
    ${pdfCard}`;
}

export const actions = {
  exDataset(app, el) {
    if (el.checked) X.sel.add(el.dataset.key); else X.sel.delete(el.dataset.key);
    if (X.sel.size !== 1) X.format = 'xlsx';
    app.renderMain();
  },
  exFilter(app, el) {
    X.f[el.dataset.k] = el.value;
    if (el.dataset.k === 'site') X.f.block = '';
    app.renderMain();
  },
  exFormat(app, el) { X.format = el.value; app.renderMain(); },
  exPdfKind(app, el) { X.pdf = el.value; app.renderMain(); },
  async exPdf(app) {
    if (X.busy) return;
    X.busy = true; app.renderMain();
    try { await generate(app, X.pdf, { filters: { ...normaliseFilters(X.f) } }); } finally { X.busy = false; app.renderMain(); }
  },
  async exDownload(app) {
    const { t, repo } = app;
    if (!X.sel.size || X.busy) return;
    X.busy = true;
    try {
      const f = { ...normaliseFilters(X.f), today: app.clock.todayIso() };
      const ctx = makeContext(repo);
      const keys = DATASETS.filter((d) => X.sel.has(d));
      const sets = keys.map((d) => buildDataset(repo, d, f, label(app), ctx));
      const scope = scopeOf(repo, X.f, keys);
      const day = fileStamp(app);
      const processed = sets.reduce((s, d) => s + d.count, 0);
      if (X.format === 'csv' && sets.length === 1) {
        const ds = sets[0];
        const rows = [ds.columns.map((c) => c.label), ...ds.rows.map((r) => ds.columns.map((c) => r[c.key] ?? ''))];
        const res = deliverCsv(app, `solarops-${keys[0]}-${day}.csv`, rows, { datasets: keys, sites: scope.sites, filters: scope.filters });
        return res;
      }
      const user = app.user;
      const info = { name: t('exp.info'), columns: [{ label: t('exp.infoKey'), key: 'k', width: 28 }, { label: t('exp.infoValue'), key: 'v', width: 60 }], rows: [
        { k: t('exp.company'), v: app.org().name || '' }, { k: t('exp.generated'), v: `${day} ${new Date().toISOString().slice(11, 16)} UTC` }, { k: t('exp.by'), v: `${user.name} (${t(`role.${user.role}`)})` },
        { k: t('exp.scope'), v: [scope.sites.join(', '), scope.blocks.join(', ')].filter(Boolean).join(' / ') || t('exp.all') },
        ...Object.entries(scope.filters).map(([k, v]) => ({ k: t(`exp.filter.${k}`), v: String(v) })),
        ...sets.map((d) => ({ k: t(`exp.ds.${d.key}`), v: `${d.count} ${t('exp.rows')}` })),
      ] };
      const bytes = await buildXlsx([...sets.map((d) => ({ name: t(`exp.ds.${d.key}`), columns: d.columns, rows: d.rows })), info], { title: t('exp.title'), creator: user.name });
      const name = `solarops-${keys.length === 1 ? keys[0] : 'export'}-${day}.xlsx`;
      const res = deliver(app, { format: 'xlsx', name, bytes, scope, counts: { processed } });
      if (res) app.toast(t('exp.done', { number: res.number }));
    } catch (e) {
      app.toast(t(e?.code === 'too_many_rows' ? 'exp.tooMany' : 'err.internal_error'), 'err');
    } finally { X.busy = false; app.renderMain(); }
  },
};
