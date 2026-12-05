import { html } from '../html.js';
import { icon } from '../icons.js';
import { applyTableState } from './tableState.js';

// columns: {key, label, render?(row), text?(row), sortValue?(row), num?, sortable?, searchable?, priority?}
//   priority 2 = hidden below 1200px, 3 = hidden below 1440px (V5 list template: the essentials stay, details open the record).
// rowHref(row): the whole row opens the record (links and buttons inside keep their own behaviour).
export function dataTable(app, { id, columns, rows, state, toolbar = '', searchable = true, empty, rowHref = null }) {
  const { t, i18n } = app;
  const res = applyTableState(rows, columns, state);
  state.page = res.page;
  const head = columns.map((c) => {
    const cls = [c.num ? 'num' : '', c.priority ? `p${c.priority}` : ''].filter(Boolean).join(' ');
    if (c.sortable === false) return html`<th class="${cls}" scope="col">${c.label}</th>`;
    const sorted = state.sort === c.key;
    const aria = sorted ? (state.dir === 'desc' ? 'descending' : 'ascending') : 'none';
    const ic = sorted ? (state.dir === 'desc' ? 'chevron-down' : 'chevron-up') : 'arrow-up-down';
    return html`<th class="${cls}" scope="col" aria-sort="${aria}"><button type="button" data-action="tsort" data-table="${id}" data-key="${c.key}">${c.label}${icon(ic, 12)}</button></th>`;
  });
  const cell = (c, r) => {
    if (c.render) return c.render(r);
    const v = c.text ? c.text(r) : r[c.key];
    return c.num && typeof v === 'number' ? i18n.num(v) : v;
  };
  const body = res.rows.length
    ? res.rows.map((r) => { const href = rowHref ? rowHref(r) : ''; return html`<tr${href ? html` class="row-link-tr" data-href="${href}"` : ''}>${columns.map((c) => html`<td class="${[c.num ? 'num' : '', c.priority ? `p${c.priority}` : ''].filter(Boolean).join(' ')}">${cell(c, r)}</td>`)}</tr>`; })
    : html`<tr><td class="empty" colspan="${columns.length}">${empty || t('common.noResults')}</td></tr>`;
  const search = searchable
    ? html`<label class="grow"><span class="sr-only">${t('common.search')}</span><input class="input" style="width:100%" type="search" id="${id}-q" data-input="tsearch" data-table="${id}" value="${state.q || ''}" placeholder="${t('common.searchTable')}"></label>`
    : '';
  return html`<div class="dt-box">
    ${search || toolbar ? html`<div class="toolbar">${search}${toolbar}</div>` : ''}
    <div class="table-wrap"><table class="dt" data-table-id="${id}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
    <div class="pager"><span data-role="range">${t('common.rowsOf', { from: i18n.num(res.from), to: i18n.num(res.to), total: i18n.num(res.total) })}</span>
      <span class="btns">
        <button class="btn btn-sm btn-icon" type="button" data-action="tpage" data-table="${id}" data-page="${res.page - 1}" ${res.page <= 1 ? 'disabled' : ''} aria-label="${t('common.prev')}">${icon('chevron-left', 14)}</button>
        <span class="mono">${res.page}/${res.pages}</span>
        <button class="btn btn-sm btn-icon" type="button" data-action="tpage" data-table="${id}" data-page="${res.page + 1}" ${res.page >= res.pages ? 'disabled' : ''} aria-label="${t('common.next')}">${icon('chevron-right', 14)}</button>
      </span></div>
  </div>`;
}
