import { html, raw } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { parseCsv } from '../../core/csv.js';
import { readXlsx } from '../../core/xlsx.js';
import { parseDxf, toSvg } from '../../core/dxf.js';
import * as I from '../../domain/imports.js';
import { describe, extract, validateLayout } from '../../domain/layout.js';
import { KINDS, KIND_ICON, crumbs, issueText, downloadCsv } from './importCommon.js';

export const title = (app) => app.t('imp.new');
const MAX_FILE = { csv: 10 * 1024 * 1024, xlsx: 10 * 1024 * 1024, dxf: 25 * 1024 * 1024 };

// Wizard state lives in memory for this page only (files are never stored until confirm).
let wiz = null;
const fresh = (kind) => ({ kind, step: 'upload', fileName: '', rows: null, mapping: null, items: [], page: 1, filter: 'all', siteId: '', dxf: null, busy: false });
const state = (kind) => { if (!wiz || wiz.kind !== kind) wiz = fresh(kind); return wiz; };
export const resetWizard = () => { wiz = null; };
// V5 multi-file import: open the wizard for one file of a package (already selected there), on its detected kind.
export async function startWithFile(app, kind, file, siteId = '') {
  wiz = fresh(kind);
  wiz.siteId = siteId;
  wiz.fromPackage = true;
  app.navigate(`#/imports/new?kind=${kind}`);
  await actions.impFile(app, { files: [file] });
}

export function render(app, _, query) {
  const { t } = app;
  const kind = KINDS.includes(query.kind) ? query.kind : 'units';
  const w = state(kind);
  const steps = kind === 'dxf' ? ['upload', 'layers', 'preview'] : ['upload', 'map', 'preview'];
  const stepper = html`<ol class="steps">${steps.map((s, i) => html`<li class="${s === w.step ? 'cur' : steps.indexOf(w.step) > i ? 'done' : ''}"><span>${i + 1}</span>${t(`imp.steps.${s}`)}</li>`)}</ol>`;
  const tabs = html`<div class="chips" role="group" aria-label="${t('imp.kind')}">${KINDS.map((k) => html`<a class="chip-link" href="#/imports/new?kind=${k}" aria-current="${k === kind ? 'page' : 'false'}">${icon(KIND_ICON[k], 14)}${t(`imp.kinds.${k}`)}</a>`)}</div>`;
  let body;
  if (w.step === 'upload') body = upload(app, w);
  else if (w.step === 'map') body = mapping(app, w);
  else if (w.step === 'layers') body = layers(app, w);
  else body = kind === 'dxf' ? dxfPreview(app, w) : preview(app, w);
  return html`${crumbs(app, t('imp.new'))}<div class="page-head"><div><h1>${t('imp.new')}</h1><div class="sub">${t(`imp.kindHelp.${kind}`)}</div></div></div>${tabs}${stepper}${body}`;
}

// ---------- Step 1: file ----------
function upload(app, w) {
  const { t, repo } = app;
  const isDxf = w.kind === 'dxf';
  const sites = repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const plant = isDxf ? html`<div class="field"><label for="imp-site">${t('common.site')}<span class="req" aria-hidden="true">*</span></label>
    <select class="select" id="imp-site" data-change="impSite"><option value="">${t('common.choose')}</option>${sites.map((s) => html`<option value="${s.id}" ${s.id === w.siteId ? 'selected' : ''}>${s.code} · ${s.name}</option>`)}</select></div>` : '';
  const accept = isDxf ? '.dxf' : '.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const disabled = isDxf && !w.siteId;
  const tpl = isDxf ? '' : html`<button class="btn" type="button" data-action="impTemplate">${icon('download', 16)}${t('imp.template')}</button>`;
  return card({ title: t('imp.steps.upload'), icon: 'upload', body: html`
    <p class="muted small">${t(`imp.formats.${isDxf ? 'dxf' : 'table'}`)}</p>
    ${isDxf ? html`<p class="warn-note">${icon('alert-triangle', 14)}${t('imp.dxf.note')}</p>` : ''}
    <div class="form-grid">${plant}</div>
    <div class="btn-row"><label class="btn btn-primary file-btn ${disabled ? 'disabled' : ''}" aria-disabled="${disabled}">${icon('upload', 16)}${t('imp.chooseFile')}
      <input type="file" id="imp-file" accept="${accept}" data-change="impFile" ${disabled ? 'disabled' : ''} hidden></label>${tpl}</div>
    ${w.busy ? html`<p class="muted">${t('imp.reading')}</p>` : ''}` });
}

// ---------- Step 2 (tabular): column mapping ----------
function mapping(app, w) {
  const { t, i18n } = app;
  const head = w.rows[0];
  const sample = w.rows[1] || [];
  const fields = I.FIELDS[w.kind];
  const missing = fields.filter((f) => f.required && (w.mapping[f.key] === null || w.mapping[f.key] === undefined));
  return card({ title: t('imp.steps.map'), icon: 'sliders', actions: html`<span class="muted small">${w.fileName} · ${i18n.num(w.rows.length - 1)} ${t('imp.rowsWord')}</span>`, body: html`
    <div class="table-wrap"><table class="dt"><thead><tr><th>${t('imp.field')}</th><th>${t('imp.column')}</th><th>${t('imp.sample')}</th></tr></thead><tbody>
    ${fields.map((f) => html`<tr><td>${t(`imp.fields.${w.kind}.${f.key}`)}${f.required ? html`<span class="req" aria-hidden="true"> *</span>` : ''}</td>
      <td><label class="sr-only" for="map-${f.key}">${t(`imp.fields.${w.kind}.${f.key}`)}</label><select class="select" id="map-${f.key}" data-change="impMap" data-field="${f.key}">
        <option value="">${t('imp.notImported')}</option>${head.map((h, i) => html`<option value="${i}" ${w.mapping[f.key] === i ? 'selected' : ''}>${h || `#${i + 1}`}</option>`)}</select></td>
      <td class="mono small">${w.mapping[f.key] === null || w.mapping[f.key] === undefined ? '—' : sample[w.mapping[f.key]] ?? ''}</td></tr>`)}</tbody></table></div>
    ${missing.length ? html`<p class="err small" role="alert">${t('imp.mapMissing', { fields: missing.map((f) => t(`imp.fields.${w.kind}.${f.key}`)).join(', ') })}</p>` : ''}
    <div class="btn-row"><button class="btn btn-primary" type="button" data-action="impToPreview" ${missing.length ? 'disabled' : ''}>${icon('check', 16)}${t('imp.toPreview')}</button>
    <button class="btn" type="button" data-action="impRestart">${t('imp.otherFile')}</button></div>` });
}

// ---------- Step 3 (tabular): preview, fixes, exclusions ----------
function summaryBar(app, s) {
  const { t, i18n } = app;
  return html`<div class="imp-sum">${pill(`${t('imp.rows')}: ${i18n.num(s.total)}`, 'neutral')}${pill(`${t('imp.valid')}: ${i18n.num(s.valid)}`, 'ok')}
    ${pill(`${t('imp.errors')}: ${i18n.num(s.errors)}`, s.errors ? 'danger' : 'neutral')}${pill(`${t('imp.excluded')}: ${i18n.num(s.excluded)}`, 'neutral')}
    ${s.warnings ? pill(`${t('imp.warnings')}: ${i18n.num(s.warnings)}`, 'warn') : ''}</div>`;
}
const filterChips = (app, w) => html`<div class="chips" role="group" aria-label="${app.t('imp.filter')}">${['all', 'errors', 'excluded'].map((f) =>
  html`<button type="button" data-action="impFilter" data-f="${f}" aria-pressed="${w.filter === f}">${app.t(`imp.filters.${f}`)}</button>`)}</div>`;
const visible = (w) => I.ordered(w.items).filter((it) => w.filter === 'all' || (w.filter === 'errors' ? !it.excluded && I.hasErrors(it) : it.excluded));
function pager(app, w, total) {
  const pages = Math.max(1, Math.ceil(total / I.PAGE));
  if (w.page > pages) w.page = pages;
  if (pages === 1) return '';
  return html`<div class="btn-row pager"><button class="btn btn-sm" type="button" data-action="impPage" data-p="${w.page - 1}" ${w.page <= 1 ? 'disabled' : ''}>${icon('chevron-left', 14)}</button>
    <span class="muted small">${app.t('imp.page', { p: w.page, n: pages })}</span><button class="btn btn-sm" type="button" data-action="impPage" data-p="${w.page + 1}" ${w.page >= pages ? 'disabled' : ''}>${icon('chevron-right', 14)}</button></div>`;
}

function preview(app, w) {
  const { t } = app;
  const s = I.summary(w.items);
  const fields = I.FIELDS[w.kind].filter((f) => w.mapping[f.key] !== null && w.mapping[f.key] !== undefined);
  const list = visible(w);
  const pageRows = list.slice((w.page - 1) * I.PAGE, w.page * I.PAGE);
  const idx = new Map(w.items.map((it, i) => [it, i]));
  const table = html`<div class="table-wrap"><table class="dt imp-table"><thead><tr><th>${t('imp.include')}</th><th class="num">${t('imp.row')}</th>${fields.map((f) => html`<th>${t(`imp.fields.${w.kind}.${f.key}`)}</th>`)}<th>${t('imp.issues')}</th></tr></thead><tbody>
    ${pageRows.map((it) => {
      const i = idx.get(it);
      const bad = new Set((it.issues || []).filter((x) => x.level === 'error').map((x) => x.field));
      const editable = !it.excluded && bad.size;
      return html`<tr class="${it.excluded ? 'row-excluded' : bad.size ? 'row-err' : ''}" data-row="${it.row}">
        <td><label class="check"><input type="checkbox" data-change="impExclude" data-i="${i}" ${it.excluded ? '' : 'checked'}><span class="sr-only">${t('imp.include')} ${it.row}</span></label></td>
        <td class="num">${it.row}</td>
        ${fields.map((f) => html`<td class="${bad.has(f.key) ? 'cell-err' : ''}">${editable
          ? html`<input class="input input-sm" id="cell-${i}-${f.key}" aria-label="${t(`imp.fields.${w.kind}.${f.key}`)} ${it.row}" value="${it.values[f.key]}" data-change="impEdit" data-i="${i}" data-f="${f.key}">`
          : html`<span class="${f.key === 'serial' || f.key === 'position' || f.key === 'string' ? 'mono' : ''}">${it.values[f.key]}</span>`}</td>`)}
        <td class="small">${(it.issues || []).map((x) => html`<div class="${x.level === 'error' ? 'err' : 'muted'}">${issueText(app, w.kind, x)}</div>`)}</td></tr>`;
    })}</tbody></table></div>`;
  return html`${card({ title: t('imp.steps.preview'), icon: 'clipboard-check', actions: html`<span class="muted small">${w.fileName}</span>`, body: html`
    ${summaryBar(app, s)}${filterChips(app, w)}
    ${list.length ? table : html`<div class="empty-state">${t('imp.nothingHere')}</div>`}${pager(app, w, list.length)}` })}
    ${confirmBar(app, w, s)}`;
}
function confirmBar(app, w, s) {
  const { t, i18n } = app;
  const blocked = s.errors > 0 || s.valid === 0;
  return html`<div class="card imp-confirm"><div>${blocked
    ? html`<strong class="err">${s.errors ? t('imp.fixFirst', { n: i18n.num(s.errors) }) : t('imp.nothingToImport')}</strong>`
    : html`<strong>${t('imp.ready', { n: i18n.num(s.valid) })}</strong>`}<div class="muted small">${t('imp.allOrNothing')}</div></div>
    <div class="btn-row"><button class="btn" type="button" data-action="impReport">${icon('download', 16)}${t('imp.reportCsv')}</button>
    <button class="btn" type="button" data-action="impBack">${t('imp.back')}</button>
    <button class="btn btn-primary" type="button" data-action="impConfirm" ${blocked ? 'disabled' : ''}>${icon('check', 16)}${t('imp.confirm')}</button></div></div>`;
}

// ---------- DXF step 2: layers and labels ----------
let svgCache = { key: '', svg: '' };
function layers(app, w) {
  const { t, i18n } = app;
  const D = w.dxf;
  const o = D.opts;
  const opt = (v, cur, label) => html`<option value="${v}" ${v === cur ? 'selected' : ''}>${label}</option>`;
  const candidates = D.info.layers.filter((l) => l.outlines + l.inserts > 0);
  const textLayers = D.info.layers.filter((l) => l.texts > 0);
  const key = `${D.fileName}|${o.tableLayer}`;
  if (svgCache.key !== key) svgCache = { key, svg: toSvg(D.world, { highlight: new Set([o.tableLayer]), maxEntities: 30000 }) };
  const skipped = Object.entries(D.doc.skipped);
  return html`${card({ title: t('imp.steps.layers'), icon: 'layers', actions: html`<span class="muted small">${D.fileName}${D.doc.units ? ` · ${D.doc.units}` : ''}</span>`, body: html`
    <div class="form-grid">
      <div class="field"><label for="dx-table">${t('imp.dxf.tableLayer')}<span class="req" aria-hidden="true">*</span></label><select class="select" id="dx-table" data-change="dxOpt" data-k="tableLayer">
        ${candidates.map((l) => opt(l.name, o.tableLayer, `${l.name} (${i18n.num(l.outlines + l.inserts)})`))}</select></div>
      <div class="field"><label for="dx-label">${t('imp.dxf.labelSource')}</label><select class="select" id="dx-label" data-change="dxOpt" data-k="labelSource">
        ${opt('text', o.labelSource, t('imp.dxf.labelText'))}${D.info.tags.map((g) => opt(`attrib:${g}`, o.labelSource, t('imp.dxf.labelAttrib', { tag: g })))}</select></div>
      <div class="field"><label for="dx-text">${t('imp.dxf.textLayer')}</label><select class="select" id="dx-text" data-change="dxOpt" data-k="textLayer" ${o.labelSource !== 'text' ? 'disabled' : ''}>
        ${opt('', o.textLayer, t('imp.dxf.anyLayer'))}${textLayers.map((l) => opt(l.name, o.textLayer, `${l.name} (${i18n.num(l.texts)})`))}</select></div>
      <div class="field"><label for="dx-zone">${t('imp.dxf.zoneLayer')}</label><select class="select" id="dx-zone" data-change="dxOpt" data-k="zoneLayer">
        ${opt('', o.zoneLayer, t('imp.dxf.noZones'))}${candidates.filter((l) => l.outlines).map((l) => opt(l.name, o.zoneLayer, `${l.name} (${i18n.num(l.outlines)})`))}</select></div>
    </div>
    ${skipped.length ? html`<p class="muted small">${t('imp.dxf.skipped', { list: skipped.map(([k, n]) => `${k} ×${n}`).join(', ') })}</p>` : ''}
    <figure class="dxf-preview" aria-label="${t('imp.dxf.preview')}">${raw(svgCache.svg)}</figure>
    <div class="btn-row"><button class="btn btn-primary" type="button" data-action="dxExtract" ${o.tableLayer ? '' : 'disabled'}>${icon('check', 16)}${t('imp.dxf.extract')}</button>
    <button class="btn" type="button" data-action="impRestart">${t('imp.otherFile')}</button></div>` })}`;
}

// ---------- DXF step 3: tables / zones preview ----------
function dxfPreview(app, w) {
  const { t, i18n, repo } = app;
  const D = w.dxf;
  const s = I.summary(w.items);
  const list = visible(w);
  const pageRows = list.slice((w.page - 1) * I.PAGE, w.page * I.PAGE);
  const idx = new Map(w.items.map((it, i) => [it, i]));
  const counts = { zones: w.items.filter((r) => r.kind === 'zone' && !r.excluded).length, tables: w.items.filter((r) => r.kind === 'table' && !r.excluded).length, strings: w.items.filter((r) => r.stringId && !r.excluded).length };
  const table = html`<div class="table-wrap"><table class="dt imp-table"><thead><tr><th>${t('imp.include')}</th><th>${t('imp.kind')}</th><th>${t('imp.dxf.label')}</th><th>${t('common.code')}</th><th>${t('imp.dxf.match')}</th><th>${t('imp.dxf.zone')}</th><th>${t('imp.issues')}</th></tr></thead><tbody>
    ${pageRows.map((r) => {
      const i = idx.get(r);
      const bad = !r.excluded && I.hasErrors(r);
      const str = r.stringId ? repo.get('positions', r.stringId) : null;
      return html`<tr class="${r.excluded ? 'row-excluded' : bad ? 'row-err' : ''}">
        <td><label class="check"><input type="checkbox" data-change="impExclude" data-i="${i}" ${r.excluded ? '' : 'checked'}><span class="sr-only">${t('imp.include')} ${r.label || i + 1}</span></label></td>
        <td>${t(`topo.locKinds.${r.kind}`)}</td>
        <td class="${bad ? 'cell-err' : ''}">${bad ? html`<input class="input input-sm" id="cell-${i}-label" aria-label="${t('imp.dxf.label')} ${i + 1}" value="${r.label}" data-change="impEdit" data-i="${i}" data-f="label">` : r.label}</td>
        <td class="mono small">${r.code}</td>
        <td class="small">${r.locationId ? t('imp.dxf.existing') : r.code ? t('imp.dxf.newLoc') : '—'}${str ? html` · <span class="mono">${str.code}</span>` : ''}</td>
        <td class="mono small">${r.zoneCode || ''}</td>
        <td class="small">${(r.issues || []).map((x) => html`<div class="${x.level === 'error' ? 'err' : 'muted'}">${t(`imp.err.${x.code}`)}</div>`)}</td></tr>`;
    })}</tbody></table></div>`;
  return html`${card({ title: t('imp.steps.preview'), icon: 'clipboard-check', actions: html`<span class="muted small">${D.fileName}</span>`, body: html`
    ${summaryBar(app, s)}
    <p class="muted small">${t('imp.dxf.counts', { zones: i18n.num(counts.zones), tables: i18n.num(counts.tables), strings: i18n.num(counts.strings) })}</p>
    <label class="check"><input type="checkbox" id="dx-link" data-change="dxLink" ${D.linkStrings ? 'checked' : ''}><span>${t('imp.dxf.linkStrings')}</span></label>
    ${filterChips(app, w)}${list.length ? table : html`<div class="empty-state">${t('imp.nothingHere')}</div>`}${pager(app, w, list.length)}` })}
    ${confirmBar(app, w, s)}`;
}

// ---------- helpers ----------
function revalidate(app, w) {
  if (w.kind === 'dxf') validateLayout(app.repo, app.repo.get('positions', w.siteId), w.items);
  else I.validate(app.repo, w.kind, w.items, app.clock.todayIso(), { canInstall: app.can('directEquipment') });
}
function rerender(app) {
  const id = document.activeElement?.id;
  app.renderMain();
  if (id) document.getElementById(id)?.focus();
}
// A file that still has errors is logged once as a failed import (with its row errors) when the error report is downloaded
// or when the server-side check rejects the confirm.
function logFailed(app, w) {
  const errors = w.items.filter((it) => !it.excluded && I.hasErrors(it)).flatMap((it) => it.issues.filter((x) => x.level === 'error').map((x) => ({ row: it.row, ref: it.label || it.values?.serial || it.values?.asset || it.values?.inverter || it.values?.string || it.values?.name || '', reason: `${x.field}: ${app.t(`imp.err.${x.code}`)}` })));
  if (!errors.length || w.failLogged === w.fileName) return;
  w.failLogged = w.fileName;
  app.dispatcher.dispatch('import.fail', { kind: w.kind, fileName: w.fileName, errors, total: w.items.length, siteCode: w.siteId ? app.repo.get('positions', w.siteId)?.code : '' }, app.user);
}
const fail = (app, e) => { app.toast(app.t(`imp.err.${e?.code || 'read_failed'}`), 'err'); };

export const actions = {
  impSite(app, el) { wiz.siteId = el.value; app.renderMain(); },
  impTemplate(app) {
    downloadCsv(`${wiz.kind}-template.csv`, I.templateRows(wiz.kind, app.i18n.lang));
  },
  async impFile(app, el) {
    const file = el.files?.[0];
    if (!file) return;
    const w = wiz;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    try {
      if (w.kind === 'dxf') {
        if (ext !== 'dxf') throw Object.assign(new Error(), { code: ext === 'dwg' ? 'dwg_unsupported' : 'wrong_type' });
        if (file.size > MAX_FILE.dxf) throw Object.assign(new Error(), { code: 'file_too_large' });
        w.busy = true; app.renderMain();
        const doc = parseDxf(await file.text());
        const info = describe(doc);
        if (!info.layers.some((l) => l.outlines + l.inserts > 0)) throw Object.assign(new Error(), { code: 'dxf_no_outlines' });
        const tableLayer = (info.layers.find((l) => /table|маса|rack|pv/i.test(l.name) && l.outlines + l.inserts) || info.layers.find((l) => l.outlines + l.inserts)).name;
        const zoneLayer = info.layers.find((l) => /zone|зона|block|блок/i.test(l.name) && l.outlines && l.name !== tableLayer)?.name || '';
        const opts = { tableLayer, labelSource: info.tags.length ? `attrib:${info.tags.includes('ID') ? 'ID' : info.tags[0]}` : 'text', textLayer: '', zoneLayer };
        const { world } = extract(doc, { ...opts, zoneLayer: '' });
        w.dxf = { doc, info, world, opts, fileName: file.name, linkStrings: true };
        w.fileName = file.name;
        w.step = 'layers';
      } else {
        if (!['csv', 'xlsx', 'xls'].includes(ext)) throw Object.assign(new Error(), { code: 'wrong_type' });
        if (file.size > MAX_FILE[ext === 'csv' ? 'csv' : 'xlsx']) throw Object.assign(new Error(), { code: 'file_too_large' });
        w.busy = true; app.renderMain();
        const rows = ext === 'csv' ? parseCsv(await file.text()) : await readXlsx(await file.arrayBuffer());
        if (rows.length < 2) throw Object.assign(new Error(), { code: 'no_rows' });
        if (rows.length > 20001) throw Object.assign(new Error(), { code: 'too_many_rows' });
        w.rows = rows;
        w.fileName = file.name;
        w.mapping = I.guessMapping(w.kind, rows[0]);
        w.step = 'map';
      }
    } catch (e) {
      if (!e?.code) console.error(e);
      fail(app, e);
    } finally {
      w.busy = false;
      el.value = '';
      app.renderMain();
    }
  },
  impMap(app, el) { wiz.mapping[el.dataset.field] = el.value === '' ? null : Number(el.value); app.renderMain(); },
  impToPreview(app) {
    const w = wiz;
    w.items = I.applyMapping(w.kind, w.rows, w.mapping);
    revalidate(app, w);
    w.page = 1; w.filter = 'all'; w.step = 'preview';
    app.renderMain();
  },
  impRestart(app) { const k = wiz.kind; const site = wiz.siteId; wiz = { ...fresh(k), siteId: site }; app.renderMain(); },
  impBack(app) { wiz.step = wiz.kind === 'dxf' ? 'layers' : 'map'; app.renderMain(); },
  impFilter(app, el) { wiz.filter = el.dataset.f; wiz.page = 1; app.renderMain(); },
  impPage(app, el) { wiz.page = Math.max(1, Number(el.dataset.p)); app.renderMain(); },
  impExclude(app, el) { const it = wiz.items[Number(el.dataset.i)]; it.excluded = !el.checked; revalidate(app, wiz); rerender(app); },
  impEdit(app, el) {
    const it = wiz.items[Number(el.dataset.i)];
    if (el.dataset.f === 'label') it.label = el.value.trim(); else it.values[el.dataset.f] = el.value.trim();
    revalidate(app, wiz);
    rerender(app);
  },
  impReport(app) {
    const w = wiz;
    if (w.kind === 'dxf') {
      downloadCsv('dxf-report.csv', [['kind', 'label', 'code', 'status', 'issues'], ...w.items.map((r) => [r.kind, r.label, r.code, r.excluded ? 'excluded' : I.hasErrors(r) ? 'error' : 'ok', (r.issues || []).map((x) => app.t(`imp.err.${x.code}`)).join(' | ')])]);
    } else downloadCsv(`${w.fileName.replace(/\.[^.]+$/, '')}-report.csv`, I.reportRows(w.kind, w.items, (c) => app.t(`imp.err.${c}`)));
    if (w.kind !== 'dxf') logFailed(app, w);
  },
  dxOpt(app, el) { wiz.dxf.opts[el.dataset.k] = el.value; app.renderMain(); },
  dxLink(app, el) { wiz.dxf.linkStrings = el.checked; },
  dxExtract(app) {
    const w = wiz;
    const D = w.dxf;
    const ex = extract(D.doc, D.opts);
    if (!ex.tables.length) { app.toast(app.t('imp.err.dxf_no_tables'), 'err'); return; }
    w.items = [...ex.zones, ...ex.tables].map((r, i) => ({ ...r, row: i + 1, excluded: false, values: {} }));
    revalidate(app, w);
    w.page = 1; w.filter = 'all'; w.step = 'preview';
    app.renderMain();
  },
  impConfirm(app) {
    const w = wiz;
    let r;
    if (w.kind === 'dxf') {
      const D = w.dxf;
      const strip = w.items.map(({ kind, label, x, y, shape, zoneLabel, excluded, row }) => ({ kind, label, x, y, shape, zoneLabel, excluded, row }));
      let svg = toSvg(D.world, { highlight: new Set([D.opts.tableLayer]), maxEntities: 40000 });
      if (svg.length > 5 * 1024 * 1024) { svg = null; app.toast(app.t('imp.dxf.svgTooLarge'), 'warn'); }
      r = app.run('import.dxf', { siteId: w.siteId, items: strip, fileName: w.fileName, units: D.doc.units, svg, linkStrings: D.linkStrings, options: D.opts });
    } else {
      const strip = w.items.map(({ row, values, excluded }) => ({ row, values, excluded }));
      r = app.run(`import.${w.kind}`, { items: strip, fileName: w.fileName, mapping: w.mapping });
    }
    if (!r.ok) {
      if (r.error === 'import_invalid') {
        revalidate(app, w);
        w.filter = 'errors';
        logFailed(app, w);
        app.renderMain();
      }
      return;
    }
    wiz = null;
    app.toast(app.t('imp.doneToast', { number: r.result.number }));
    app.navigate(`#/imports/${r.result.id}`);
  },
};
