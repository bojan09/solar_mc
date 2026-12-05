import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { parseCsv } from '../../core/csv.js';
import { readXlsx } from '../../core/xlsx.js';
import * as I from '../../domain/imports.js';
import * as H from '../../domain/hierarchy.js';
import { readFile } from './documents.js';
import { startWithFile } from './importNew.js';
import { pdfText } from '../../core/pdfText.js';
import { scanText } from '../../domain/pdfScan.js';

// V5 import package (Owner): several complementary files at once — spreadsheets are recognised and opened in the
// guided import (mapping, validation, confirmation); DXF drawings go to the drawing import; PDFs are attached to the
// site as reference drawings (their content is not read: a browser cannot reliably extract equipment from a PDF).
export const title = (app) => app.t('pkg.title');
let pkg = { siteId: '', files: [] };
const MAX = 20;

const kindOf = (name) => { const ext = (name.split('.').pop() || '').toLowerCase(); return ['csv', 'xlsx', 'xls'].includes(ext) ? 'sheet' : ext === 'pdf' ? 'pdf' : ext === 'dxf' ? 'dxf' : ext === 'dwg' ? 'dwg' : 'other'; };

export function render(app) {
  const { t, repo, i18n } = app;
  const sites = H.childrenOf(repo, null);
  const rows = pkg.files.map((f, i) => {
    const type = f.type === 'sheet' ? (f.kind ? html`${pill(t(`imp.kinds.${f.kind}`), 'info')}${f.fusion ? html` ${pill('FusionSolar', 'neutral')}` : ''}` : pill(t('pkg.unknownSheet'), 'warn'))
      : f.type === 'pdf' ? pill(t('pkg.reference'), 'neutral') : f.type === 'dxf' ? pill(t('imp.kinds.dxf'), 'info') : pill(t(f.type === 'dwg' ? 'err.dwg_unsupported' : 'pkg.unsupported'), 'danger');
    const action = f.done ? html`<span class="badge badge-ok">${icon('check', 12)}${t(f.done)}</span>`
      : f.type === 'sheet' && f.kind ? html`<button class="btn btn-sm btn-primary" type="button" data-action="pkgReview" data-i="${i}">${t('pkg.review')}</button>`
      : f.type === 'dxf' ? html`<button class="btn btn-sm" type="button" data-action="pkgReview" data-i="${i}" ${pkg.siteId ? '' : 'disabled'}>${t('pkg.review')}</button>`
      : f.type === 'pdf' ? html`<label class="inline"><input type="checkbox" data-change="pkgPick" data-i="${i}" ${f.pick ? 'checked' : ''}> ${t('pkg.attach')}</label>` : '—';
    const sc = f.scan && (f.scan.positions.length || f.scan.units.length || f.scan.unknown.length) ? html`<details class="pkg-scan"><summary>${t('pkg.scanSummary', { p: i18n.num(f.scan.positions.length), u: i18n.num(f.scan.units.length), x: i18n.num(f.scan.unknown.length) })}</summary>
      ${f.scan.positions.length ? html`<p class="small"><strong>${t('pkg.scanPositions')}:</strong> ${f.scan.positions.slice(0, 40).map((p, k) => html`${k ? ', ' : ''}<a class="mono" href="#/positions/${p.id}">${p.code}</a>`)}</p>` : ''}
      ${f.scan.units.length ? html`<p class="small"><strong>${t('pkg.scanUnits')}:</strong> ${f.scan.units.slice(0, 40).map((u, k) => html`${k ? ', ' : ''}<a class="mono" href="#/units/${u.id}">${u.serial}</a>`)}</p>` : ''}
      ${f.scan.unknown.length ? html`<p class="small"><strong>${t('pkg.scanUnknown')}:</strong> <span class="mono">${f.scan.unknown.slice(0, 40).join(', ')}</span></p><p class="muted small">${t('pkg.scanUnknownHelp')}</p>` : ''}</details>` : '';
    return html`<tr data-file="${i}"><td>${icon('file-text', 14)} ${f.name}<div class="muted small">${i18n.num(Math.round(f.size / 1024))} KB${f.rows ? ` · ${t('pkg.rows', { n: i18n.num(f.rows) })}` : ''}</div></td><td>${type}${f.note ? html`<div class="muted small">${t(f.note)}</div>` : ''}${sc}</td><td>${action}</td></tr>`;
  });
  const pdfs = pkg.files.filter((f) => f.type === 'pdf' && f.pick && !f.done).length;
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/imports">${t('nav.imports')}</a>${icon('chevron-right', 12)}<span aria-current="page">${t('pkg.title')}</span></nav>
  <div class="page-head"><div><h1>${t('pkg.title')}</h1><div class="sub">${t('pkg.sub')}</div></div></div>
  <ol class="steps"><li class="${pkg.files.length ? 'done' : 'cur'}"><span>1</span>${t('pkg.step1')}</li><li class="${pkg.files.length ? 'cur' : ''}"><span>2</span>${t('pkg.step2')}</li><li><span>3</span>${t('pkg.step3')}</li></ol>
  ${card({ title: t('pkg.filesTitle'), icon: 'upload', body: html`<div class="form-grid">
      <div class="field"><label for="pkg-site">${t('common.site')}</label><select class="select" id="pkg-site" data-change="pkgSite"><option value="">${t('pkg.siteFromFiles')}</option>${sites.map((s) => html`<option value="${s.id}" ${s.id === pkg.siteId ? 'selected' : ''}>${s.code} · ${s.name}</option>`)}</select><small class="muted">${t('pkg.siteHelp')}</small></div>
      <div class="field"><label for="pkg-files">${t('pkg.files')}</label><input class="input" type="file" id="pkg-files" multiple accept=".csv,.xlsx,.xls,.pdf,.dxf" data-change="pkgFiles"><small class="muted">${t('pkg.filesHelp', { n: MAX })}</small></div></div>` })}
  ${pkg.files.length ? card({ title: t('pkg.detected'), icon: 'list-checks', flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('imp.file')}</th><th>${t('pkg.type')}</th><th>${t('pkg.next')}</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="btn-row" style="padding:12px 16px">${pdfs ? html`<button class="btn btn-primary" type="button" data-action="pkgAttach" ${pkg.siteId ? '' : 'disabled'}>${icon('upload', 16)}${t('pkg.attachN', { n: pdfs })}</button>${pkg.siteId ? '' : html`<span class="muted small">${t('pkg.needSite')}</span>`}` : ''}<button class="btn" type="button" data-action="pkgClear">${t('pkg.clear')}</button></div>
    <p class="muted small" style="padding:0 16px 12px">${t('pkg.honest')}</p>` }) : ''}`;
}

async function inspect(file) {
  const f = { file, name: file.name, size: file.size, type: kindOf(file.name), kind: null, fusion: false, rows: 0, pick: false, note: '' };
  if (f.type === 'sheet') {
    try {
      const ext = file.name.split('.').pop().toLowerCase();
      const rows = ext === 'csv' ? parseCsv(await file.text()) : await readXlsx(await file.arrayBuffer());
      f.rows = Math.max(0, rows.length - 1);
      f.kind = rows.length ? I.detectKind(rows[0]) : null;
      f.fusion = rows.length ? I.isFusionSolar(rows[0]) : false;
      if (f.fusion) f.note = 'pkg.fusionNote';
      if (!f.kind) f.note = 'pkg.unknownHelp';
    } catch { f.note = 'err.invalid_field'; }
  }
  if (f.type === 'pdf') { f.pick = true; f.note = 'pkg.pdfNote'; f.pdfFile = true; }
  return f;
}

export const actions = {
  pkgSite(app, el) { pkg.siteId = el.value; app.renderMain(); },
  pkgPick(app, el) { const f = pkg.files[Number(el.dataset.i)]; if (f) f.pick = el.checked; app.renderMain(); },
  pkgClear(app) { pkg = { siteId: pkg.siteId, files: [] }; app.renderMain(); },
  async pkgFiles(app, el) {
    const list = [...(el.files || [])].slice(0, MAX);
    pkg.files = await Promise.all(list.map(inspect));
    for (const f of pkg.files.filter((x) => x.type === 'pdf')) {
      try {
        const r = await pdfText(new Uint8Array(await f.file.arrayBuffer()));
        f.scan = r.ok ? { ...scanText(app.repo, r.text), reason: r.reason, pages: r.pages } : { positions: [], units: [], unknown: [], reason: r.reason };
        f.note = r.ok && !r.reason ? 'pkg.pdfRead' : `pkg.pdfNo.${r.reason || 'no_text'}`;
      } catch { f.scan = null; }
    }
    if (!pkg.siteId) { // a site code inside a file name selects the site (the person can change it)
      const site = H.childrenOf(app.repo, null).find((s) => list.some((f) => f.name.toUpperCase().includes(s.code.toUpperCase())));
      if (site) pkg.siteId = site.id;
    }
    app.renderMain();
  },
  async pkgReview(app, el) {
    const f = pkg.files[Number(el.dataset.i)];
    if (!f) return;
    f.done = 'pkg.opened';
    await startWithFile(app, f.type === 'dxf' ? 'dxf' : f.kind, f.file, pkg.siteId);
  },
  async pkgAttach(app) {
    if (!pkg.siteId) return;
    let n = 0;
    for (const f of pkg.files.filter((x) => x.type === 'pdf' && x.pick && !x.done)) {
      let dataUrl;
      try { dataUrl = await readFile(f.file); } catch { app.toast(app.t('err.invalid_doc'), 'err'); continue; }
      const r = app.run('doc.upload', { ownerType: 'position', ownerId: pkg.siteId, kind: 'drawing', name: f.name, dataUrl, note: app.t('pkg.pdfDocNote'), tags: ['import'], roles: [] });
      if (r.ok) {
        f.done = 'pkg.attached'; n += 1;
        // link the drawing to the equipment it names (matched codes only; nothing is created)
        for (const p of (f.scan?.positions || []).filter((x) => x.id !== pkg.siteId).slice(0, 100)) app.repo.get('positions', p.id) && app.run('doc.link', { docId: r.result.id, ownerType: 'position', ownerId: p.id });
      }
    }
    if (n) app.toast(app.t('pkg.attachedN', { n }));
    app.renderMain();
  },
};
