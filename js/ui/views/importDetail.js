import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { FIELDS } from '../../domain/imports.js';
import { crumbs, issueText, downloadCsv } from './importCommon.js';
import { userName } from './common.js';

export const title = (app, params) => app.repo.get('imports', params.id)?.number || app.t('nav.imports');

export function render(app, params) {
  const { repo, t, i18n } = app;
  const imp = repo.get('imports', params.id);
  if (!imp) return html`${crumbs(app)}<div class="empty-state">${t('err.not_found')}</div>`;
  const site = imp.siteId ? repo.get('positions', imp.siteId) : null;
  const created = Object.entries(imp.created || {}).filter(([, v]) => v);
  const overview = html`<dl class="dl">
    <dt>${t('imp.kind')}</dt><dd>${t(`imp.kinds.${imp.kind}`)}</dd>
    <dt>${t('imp.file')}</dt><dd>${imp.fileName || '—'}</dd>
    ${site ? html`<dt>${t('common.site')}</dt><dd><a href="#/sites/${site.id}${imp.kind === 'dxf' ? '?tab=topology&view=physical' : ''}">${site.code} · ${site.name}</a></dd>` : ''}
    ${imp.units ? html`<dt>${t('imp.dxf.units')}</dt><dd>${imp.units}</dd>` : ''}
    <dt>${t('imp.by')}</dt><dd>${userName(app, imp.createdBy)} · ${i18n.dateTime(imp.createdAt)}</dd>
    <dt>${t('imp.rows')}</dt><dd>${i18n.num(imp.rows)} · ${t('imp.imported')} ${i18n.num(imp.imported)} · ${t('imp.excluded')} ${i18n.num(imp.excluded)}</dd>
  </dl>`;
  const createdBody = created.length
    ? html`<dl class="dl">${created.map(([k, v]) => html`<dt>${t(`imp.created.${k}`)}</dt><dd>${i18n.num(v)}</dd>`)}</dl>`
    : html`<p class="muted">—</p>`;
  const kind = imp.kind === 'dxf' ? null : imp.kind;
  const report = imp.report.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th class="num">${t('imp.row')}</th><th>${t('imp.values')}</th><th>${t('imp.issues')}</th></tr></thead><tbody>
      ${imp.report.map((r) => html`<tr><td class="num">${r.row || '—'}</td><td class="small">${r.label ?? Object.values(r.values || {}).filter(Boolean).join(' · ')}</td>
        <td class="small">${(r.issues || []).filter((x) => x.level === 'error').map((x) => issueText(app, kind || 'units', x)).join('; ') || t('imp.excludedByUser')}</td></tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('imp.noExcluded')}</div>`;
  const dl = imp.report.length ? html`<button class="btn btn-sm" type="button" data-action="impReportCsv" data-id="${imp.id}">${icon('download', 14)}${t('imp.reportCsv')}</button>` : '';
  return html`${crumbs(app, imp.number)}
  <div class="page-head"><div><h1>${imp.number}</h1><div class="sub">${t(`imp.kinds.${imp.kind}`)} · ${imp.fileName || ''}</div></div><div class="page-actions">${pill(t('imp.done'), 'ok')}</div></div>
  <div class="grid-2">${card({ title: t('imp.overview'), icon: 'file-text', body: overview })}${card({ title: t('imp.createdTitle'), icon: 'database', body: html`${createdBody}${created.length ? html`<p class="muted small">${t('exp.qrNote')}</p>${app.can('printQrLabels') ? html`<a class="btn btn-sm" href="#/qr">${icon('qr-code', 14)}${t('exp.qrPrint')}</a>` : ''}` : ''}` })}</div>
  ${card({ title: t('imp.excludedRows'), icon: 'alert-triangle', actions: dl, body: report })}`;
}

export const actions = {
  impReportCsv(app, el) {
    const imp = app.repo.get('imports', el.dataset.id);
    if (!imp) return;
    const keys = imp.kind === 'dxf' ? [] : FIELDS[imp.kind].map((f) => f.key);
    const rows = [['row', ...(imp.kind === 'dxf' ? ['label'] : keys), 'issues'],
      ...imp.report.map((r) => [r.row, ...(imp.kind === 'dxf' ? [r.label] : keys.map((k) => r.values?.[k] ?? '')), (r.issues || []).map((x) => issueText(app, imp.kind === 'dxf' ? 'units' : imp.kind, x)).join(' | ')])];
    downloadCsv(`${imp.number}-report.csv`, rows);
  },
};
