import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import * as H from '../../domain/hierarchy.js';
import { typeName } from '../../domain/catalog.js';
import { QR_POSITION_KINDS, MAX_LABELS, printIndex, qrBase, qrUrl, tokenFor, validQrBase } from '../../domain/qr.js';
import { LAYOUT_IDS, perPage } from '../../domain/labels.js';
import { printFlow } from '../qrActions.js';
import { userName } from './common.js';

export const title = (app) => app.t('nav.qrLabels');
const PAGE = 100;
const selected = new Set();   // `${type}:${id}` across filter changes until generated
let page = 1;

const qs = (q) => `#/qr?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`;
const FINAL = ['scrapped', 'retired'];

function candidates(app, q) {
  const { repo, i18n, t } = app;
  const idx = printIndex(repo);
  const site = q.site ? repo.get('positions', q.site) : null;
  let rows;
  if (q.kind.startsWith('type:')) {
    const typeId = q.kind.slice(5);
    const models = new Set(repo.where('models', (m) => m.typeId === typeId).map((m) => m.id));
    rows = repo.where('equipment', (e) => models.has(e.modelId) && !FINAL.includes(e.lifecycle)).map((e) => {
      const pos = H.currentPosition(repo, e.id);
      return { type: 'equipment', rec: e, title: e.assetCode || e.serial, sub: e.serial, where: pos?.code || t('lifecycle.registered'), siteId: pos ? H.siteOf(repo, pos.id)?.id : null, life: e.lifecycle };
    }).filter((r) => (!site || r.siteId === site.id) && (q.life === 'all' || (q.life === 'installed' ? r.life === 'installed' : r.life !== 'installed')));
  } else {
    rows = H.subtree(repo, site?.id || null).filter((p) => p.kind === q.kind).map((p) => ({
      type: 'position', rec: p, title: p.code, sub: p.kind === 'device' ? typeName(repo.get('equipmentTypes', p.typeId), i18n.lang) : p.name, where: H.siteOf(repo, p.id)?.code || '', siteId: H.siteOf(repo, p.id)?.id,
    }));
  }
  for (const r of rows) { r.key = `${r.type}:${r.rec.id}`; r.print = idx.get(r.key) || null; }
  if (q.printed === 'never') rows = rows.filter((r) => !r.print);
  if (q.printed === 'printed') rows = rows.filter((r) => r.print);
  return rows.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
}

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const q = { site: query.site || '', kind: query.kind || 'inverter', printed: query.printed || 'all', life: query.life || 'all' };
  const sites = repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const types = repo.all('equipmentTypes').sort((a, b) => typeName(a, i18n.lang).localeCompare(typeName(b, i18n.lang)));
  const rows = candidates(app, q);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  if (page > pages) page = pages;
  const view = rows.slice((page - 1) * PAGE, page * PAGE);
  const allSel = rows.length > 0 && rows.every((r) => selected.has(r.key));
  const opt = (v, cur, label) => html`<option value="${v}" ${v === cur ? 'selected' : ''}>${label}</option>`;
  const isUnits = q.kind.startsWith('type:');
  const filters = html`<div class="form-grid">
    <div class="field"><label for="ql-site">${t('common.site')}</label><select class="select" id="ql-site" data-change="qlFilter" data-k="site">${opt('', q.site, t('dash.allSites'))}${sites.map((s) => opt(s.id, q.site, `${s.code} · ${s.name}`))}</select></div>
    <div class="field"><label for="ql-kind">${t('qr.what')}</label><select class="select" id="ql-kind" data-change="qlFilter" data-k="kind">
      <optgroup label="${t('qr.positions')}">${QR_POSITION_KINDS.map((k) => opt(k, q.kind, t(`kind.${k}`)))}</optgroup>
      <optgroup label="${t('qr.units')}">${types.map((x) => opt(`type:${x.id}`, q.kind, typeName(x, i18n.lang)))}</optgroup></select></div>
    <div class="field"><label for="ql-printed">${t('qr.printed')}</label><select class="select" id="ql-printed" data-change="qlFilter" data-k="printed">${['all', 'never', 'printed'].map((v) => opt(v, q.printed, t(`qr.printedFilter.${v}`)))}</select></div>
    ${isUnits ? html`<div class="field"><label for="ql-life">${t('qr.lifeFilter')}</label><select class="select" id="ql-life" data-change="qlFilter" data-k="life">${['all', 'installed', 'stock'].map((v) => opt(v, q.life, t(`qr.lifeOpts.${v}`)))}</select></div>` : ''}
  </div>`;
  const table = rows.length ? html`<div class="table-wrap"><table class="dt"><thead><tr>
      <th><label class="check"><input type="checkbox" id="ql-all" data-change="qlAll" ${allSel ? 'checked' : ''}><span class="sr-only">${t('qr.selectAll', { n: rows.length })}</span></label></th>
      <th>${isUnits ? t('qr.assetId') : t('common.code')}</th><th>${isUnits ? t('common.serial') : t('common.name')}</th><th>${isUnits ? t('qr.where') : t('common.site')}</th><th>${t('qr.printed')}</th></tr></thead>
    <tbody>${view.map((r) => html`<tr><td><label class="check"><input type="checkbox" data-change="qlOne" data-key="${r.key}" ${selected.has(r.key) ? 'checked' : ''}><span class="sr-only">${r.title}</span></label></td>
      <td><a class="mono" href="${r.type === 'equipment' ? `#/units/${r.rec.id}` : `#/q/${encodeURIComponent(tokenFor(r.type, r.rec))}`}">${r.title}</a></td><td class="${isUnits ? 'mono small' : ''}">${r.sub}</td><td class="mono small">${r.where}</td>
      <td>${r.print ? html`${pill(t('qr.timesShort', { n: r.print.count }), 'neutral')} <span class="muted small">${i18n.date(r.print.last)}</span>` : html`<span class="muted small">${t('qr.neverPrinted')}</span>`}</td></tr>`)}</tbody></table></div>
    ${pages > 1 ? html`<div class="btn-row pager"><button class="btn btn-sm" type="button" data-action="qlPage" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${icon('chevron-left', 14)}</button><span class="muted small">${t('imp.page', { p: page, n: pages })}</span><button class="btn btn-sm" type="button" data-action="qlPage" data-p="${page + 1}" ${page >= pages ? 'disabled' : ''}>${icon('chevron-right', 14)}</button></div>` : ''}`
    : html`<div class="empty-state">${t('qr.nothing')}</div>`;
  const n = selected.size;
  const layout = query.layout && LAYOUT_IDS.includes(query.layout) ? query.layout : 'a4_24';
  const base = qrBase(app.settings(), location.href);
  const baseOk = validQrBase(app.settings().qrBaseUrl || '');
  const gen = html`<div class="card imp-confirm"><div><strong>${t('qr.selectedN', { n: i18n.num(n) })}</strong>
      <div class="muted small">${n ? t('qr.sheets', { pages: i18n.num(Math.ceil(n / perPage(layout))), layout: t(`qr.layouts.${layout}`) }) : t('qr.pickSome')}${n > MAX_LABELS ? html` · <span class="err">${t('err.qr_too_many')}</span>` : ''}</div></div>
    <div class="btn-row">
      <label class="sr-only" for="ql-layout">${t('qr.layout')}</label><select class="select" id="ql-layout" data-change="qlLayout">${LAYOUT_IDS.map((l) => opt(l, layout, t(`qr.layouts.${l}`)))}</select>
      <button class="btn" type="button" data-action="qlClear" ${n ? '' : 'disabled'}>${t('qr.clear')}</button>
      <button class="btn" type="button" data-action="qlGenerate" data-format="zip" data-layout="${layout}" ${n && n <= MAX_LABELS && baseOk ? '' : 'disabled'}>${icon('download', 16)}${t('qr.pngZip')}</button>
      <button class="btn btn-primary" type="button" data-action="qlGenerate" data-format="pdf" data-layout="${layout}" ${n && n <= MAX_LABELS && baseOk ? '' : 'disabled'}>${icon('file-text', 16)}${t('qr.pdf')}</button></div></div>`;
  const history = repo.all('qrPrints').sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20);
  const histCard = card({ title: t('qr.recent'), icon: 'history', body: history.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('qr.generation')}</th><th>${t('common.date')}</th><th>${t('common.user')}</th><th>${t('qr.format')}</th><th class="num">${t('qr.labels')}</th><th>${t('qr.reprints')}</th></tr></thead><tbody>
    ${history.map((g) => html`<tr><td class="mono">${g.number}</td><td class="nowrap">${i18n.dateTime(g.createdAt)}</td><td>${userName(app, g.createdBy)}</td><td>${g.format.toUpperCase()}${g.layout ? html` · ${t(`qr.layouts.${g.layout}`)}` : ''}</td><td class="num">${i18n.num(g.count)}</td>
      <td>${g.reprints ? html`${i18n.num(g.reprints)} · ${t(`qr.reasons.${g.reason?.code}`)}${g.reason?.note ? ` · ${g.reason.note}` : ''}` : '—'}</td></tr>`)}</tbody></table></div>` : html`<div class="empty-state">${t('qr.noHistory')}</div>` });
  const setting = app.can('configure') ? card({ title: t('qr.baseTitle'), icon: 'globe', body: html`<form class="stack" data-submit="qlBase"><p class="muted small">${t('qr.baseHelp')}</p>
      <div class="field"><label for="ql-base">${t('qr.baseLabel')}</label><input class="input mono" id="ql-base" name="url" value="${app.settings().qrBaseUrl || ''}" placeholder="https://qr.example.mk/"></div>
      <p class="small">${t('qr.example')}: <span class="mono">${qrUrl(base, 'INV-000001')}</span></p><div><button class="btn btn-primary" type="submit">${t('common.save')}</button></div></form>` }) : '';
  return html`<div class="page-head"><div><h1>${t('nav.qrLabels')}</h1><div class="sub">${t('qr.bulkSub')}</div></div><div class="page-actions"><a class="btn" href="#/scan">${icon('qr-code', 16)}${t('nav.scan')}</a></div></div>
  ${card({ title: t('qr.choose'), icon: 'qr-code', actions: html`<span class="muted small">${t('qr.matching', { n: i18n.num(rows.length) })}</span>`, body: html`${filters}${table}` })}
  ${gen}<div class="grid-2">${histCard}${setting}</div>`;
}

const currentQuery = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
export const actions = {
  qlFilter(app, el) { page = 1; app.navigate(qs({ ...currentQuery(), [el.dataset.k]: el.value })); },
  qlLayout(app, el) { app.navigate(qs({ ...currentQuery(), layout: el.value })); },
  qlPage(app, el) { page = Math.max(1, Number(el.dataset.p)); app.renderMain(); },
  qlOne(app, el) { if (el.checked) selected.add(el.dataset.key); else selected.delete(el.dataset.key); app.renderMain(); },
  qlAll(app, el) {
    const q = currentQuery();
    const rows = candidates(app, { site: q.site || '', kind: q.kind || 'inverter', printed: q.printed || 'all', life: q.life || 'all' });
    for (const r of rows) if (el.checked) selected.add(r.key); else selected.delete(r.key);
    app.renderMain();
  },
  qlClear(app) { selected.clear(); app.renderMain(); },
  async qlGenerate(app, el) {
    const targets = [...selected].map((k) => { const i = k.indexOf(':'); return { type: k.slice(0, i), id: k.slice(i + 1) }; });
    el.disabled = true;
    const r = await printFlow(app, targets, { format: el.dataset.format, layout: el.dataset.layout });
    if (r) { selected.clear(); app.renderMain(); } else el.disabled = false;
  },
  qlBase(app, form) {
    const url = form.elements.url.value.trim();
    if (!validQrBase(url)) { app.toast(app.t('err.invalid_url'), 'err'); return; }
    const r = app.run('org.setQrBase', { url });
    if (r.ok) app.toast(app.t('qr.baseSaved'));
  },
};
