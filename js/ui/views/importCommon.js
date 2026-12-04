import { html } from '../html.js';
import { icon } from '../icons.js';
import { toCsv } from '../../core/csv.js';

export const KINDS = ['units', 'structure', 'stations', 'updates', 'links', 'dxf'];
export const KIND_ICON = { units: 'cpu', structure: 'layers', stations: 'zap', updates: 'pencil', links: 'link', dxf: 'map-pin' };

export const crumbs = (app, here) => html`<nav class="crumbs" aria-label="${app.t('common.breadcrumb')}"><a href="#/imports">${app.t('nav.imports')}</a>${here ? html`${icon('chevron-right', 12)}<span aria-current="page">${here}</span>` : ''}</nav>`;

// Issue text: field label + translated code.
export const issueText = (app, kind, x) => {
  const field = x.field === 'label' ? app.t('imp.dxf.label') : app.t(`imp.fields.${kind}.${x.field}`);
  return `${field}: ${app.t(`imp.err.${x.code}`)}`;
};

export function downloadCsv(name, rows) {
  const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
