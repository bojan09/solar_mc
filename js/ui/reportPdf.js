import { loadFont, PdfDoc } from '../core/pdfDoc.js';
import * as R from '../domain/reports.js';
import { deliver, fileStamp } from './exportFile.js';
import { userName } from './views/common.js';
import { statusInfo } from './components/badge.js';
import { scopeOf } from '../domain/exports.js';
import { html } from './html.js';

// Fonts are fetched once, only when a PDF is generated (about 400 KB each).
let fontBytes = null;
async function fonts() {
  if (!fontBytes) {
    const get = async (n) => { const r = await fetch(`fonts/${n}`); if (!r.ok) throw Object.assign(new Error('font_missing'), { code: 'font_missing' }); return new Uint8Array(await r.arrayBuffer()); };
    fontBytes = [await get('LiberationSans-Regular.ttf'), await get('LiberationSans-Bold.ttf')];
  }
  return { regular: loadFont(fontBytes[0], 'Regular'), bold: loadFont(fontBytes[1], 'Bold') };
}

export const formatter = (app) => ({
  t: (k, p) => app.t(k, p), date: (d) => app.i18n.date(String(d).slice(0, 10)), money: (n) => app.i18n.money(n), num: (n) => app.i18n.num(n),
  status: (id) => statusInfo(app, id).label, user: (id) => userName(app, id), today: app.clock.todayIso(),
});

export async function renderReport(app, report, f = fonts) {
  const { t, user } = app;
  const day = app.clock.todayIso();
  const doc = new PdfDoc({
    ...(await f()), orientation: report.orientation, title: report.title, company: app.org()?.name || '',
    footerLeft: `${t('rep.generatedBy')} ${user.name} (${t(`role.${user.role}`)}) · ${app.i18n.date(day)}`, pageLabel: (n, total) => t('rep.page', { n, total }),
  });
  doc.title(report.title, report.subtitle || '');
  for (const b of report.blocks) {
    if (b.t === 'heading') doc.heading(b.text);
    else if (b.t === 'kv') doc.kv(b.rows, { cols: b.cols || 2 });
    else if (b.t === 'table') doc.table(b.columns, b.rows, { empty: b.empty || '' });
    else if (b.t === 'text') doc.paragraph(b.text);
  }
  return doc.build();
}

const safe = (s) => String(s).replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'report';

// Builds, logs and downloads one report. kind: equipmentRegister | maintenance | inventory | unit | station | workOrder | inspection.
export async function generate(app, kind, { id = null, filters = {} } = {}) {
  const { t, repo } = app;
  if (!app.can('exportReports')) { app.toast(t('err.forbidden'), 'err'); return null; }
  const x = formatter(app);
  const day = fileStamp(app);
  let report, name, counts = { processed: 1 }, datasets = [kind];
  try {
    if (kind === 'equipmentRegister') { report = R.equipmentRegister(repo, filters, x); name = `equipment-register-${day}`; datasets = ['equipment']; counts = { processed: report.blocks.find((b) => b.t === 'table').rows.length }; }
    else if (kind === 'maintenance') { report = R.maintenanceReport(repo, filters, x); name = `maintenance-report-${day}`; datasets = ['workOrders', 'maintenance']; counts = { processed: report.blocks.filter((b) => b.t === 'table').reduce((s, b) => s + b.rows.length, 0) }; }
    else if (kind === 'inventory') { report = R.inventoryReport(repo, filters, x); name = `inventory-report-${day}`; datasets = ['inventory']; counts = { processed: report.blocks.filter((b) => b.t === 'table').at(-1).rows.length }; }
    else if (kind === 'unit') { const e = repo.get('equipment', id); report = R.equipmentProfile(repo, id, x); name = `equipment-${safe(e.assetCode || e.serial)}-${day}`; datasets = ['equipment']; }
    else if (kind === 'station') { const p = repo.get('positions', id); report = R.stationProfile(repo, id, x); name = `station-${safe(p.code)}-${day}`; datasets = ['stations']; }
    else if (kind === 'workOrder') { const w = repo.get('workOrders', id); report = R.workOrderReport(repo, id, x); name = `work-order-${safe(w.number)}-${day}`; datasets = ['workOrders']; }
    else if (kind === 'inspection') { const i = repo.get('inspections', id); report = R.inspectionReport(repo, id, x); name = `inspection-${safe(i.number)}-${day}`; datasets = ['inspections']; }
    else return null;
    const bytes = await renderReport(app, report);
    const res = deliver(app, { format: 'pdf', name: `${name}.pdf`, bytes, scope: scopeOf(repo, filters, datasets), counts, note: report.title });
    if (res) app.toast(t('exp.done', { number: res.number }));
    return res;
  } catch (e) {
    app.toast(t(e?.code === 'font_missing' ? 'rep.fontMissing' : 'err.internal_error'), 'err');
    return null;
  }
}

export const reportActions = {
  pdfReport: (app, el) => generate(app, el.dataset.kind, { id: el.dataset.id }),
};

// Small button for profile pages (hidden without the permission).
export const pdfButton = (app, kind, id, icon) => (app.can('exportReports')
  ? html`<button class="btn" type="button" data-action="pdfReport" data-kind="${kind}" data-id="${id}">${icon('file-text', 16)}${app.t('rep.pdf')}</button>` : '');
