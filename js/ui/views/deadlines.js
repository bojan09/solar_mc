// V5.3 Deadlines (Одржување → Рокови): everything that expires or falls due, in one list.
import { html } from '../html.js';
import { icon } from '../icons.js';
import { collect, DEADLINE_KINDS } from '../../domain/deadlines.js';

export const title = (app) => app.t('dl.title');
const CHIPS = ['next90', 'overdue', 'd30', 'later', 'all'];
const SOURCES = ['deadline', 'document', 'warranty', 'equipment'];
const TONE = { overdue: 'danger', d30: 'warn', d90: 'info', later: 'neutral' };
const go = (app, q) => app.navigate(`#/deadlines?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`);
const cur = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
const inChip = (x, c) => (c === 'all' ? true : c === 'next90' ? x.bucket !== 'later' : x.bucket === c);

function what(app, x) {
  const { t, i18n } = app;
  if (x.source === 'deadline') return html`<b>${x.title}</b><div class="muted small">${t(`dl.kinds.${x.kind}`)}</div>`;
  if (x.source === 'document') return html`<b>${x.title}</b><div class="muted small">${t('dl.src.document')} · ${t(`docs.kinds.${x.kind}`)}</div>`;
  if (x.source === 'warranty') return html`<b>${t('dl.warrantyOf', { model: x.title })}</b><div class="muted small">${t('dl.units', { n: i18n.num(x.count) })}</div>`;
  return html`<b>${x.fieldLabel[i18n.lang] || x.fieldLabel.en}</b><div class="muted small mono">${x.title}</div>`;
}

export function render(app, _, query) {
  const { t, i18n, repo } = app;
  const today = app.clock.todayIso();
  const q = { chip: CHIPS.includes(query.chip) ? query.chip : 'next90', site: query.site || '', src: SOURCES.includes(query.src) ? query.src : '' };
  const all = collect(repo, app.user, today).filter((x) => (!q.site || x.site?.id === q.site) && (!q.src || x.source === q.src));
  const rows = all.filter((x) => inChip(x, q.chip));
  const sites = repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const edit = app.can('editRecords');
  const days = (x) => html`<span class="badge badge-${TONE[x.bucket]}">${x.days < 0 ? t('dl.overdueBy', { n: -x.days }) : x.days === 0 ? t('dl.today') : t('dl.inDays', { n: x.days })}</span>`;
  const actions = (x) => (edit && x.source === 'deadline' ? html`<div class="btn-row nowrap"><button class="btn btn-sm btn-primary" type="button" data-action="dlRenew" data-id="${x.record.id}">${icon('repeat', 14)}${t('dl.renew')}</button>
    <button class="btn btn-sm" type="button" data-action="dlEdit" data-id="${x.record.id}">${icon('pencil', 14)}<span class="sr-only">${t('dl.edit')}</span></button><button class="btn btn-sm" type="button" data-action="dlRemove" data-id="${x.record.id}">${icon('trash', 14)}<span class="sr-only">${t('dl.remove')}</span></button></div>` : '');
  const table = rows.length ? html`<div class="table-wrap"><table class="dt" id="dl-table"><thead><tr><th>${t('dl.due')}</th><th>${t('dl.what')}</th><th>${t('common.site')}</th><th class="p3">${t('dl.source')}</th>${edit ? html`<th><span class="sr-only">${t('common.actions')}</span></th>` : ''}</tr></thead><tbody>
    ${rows.map((x) => html`<tr class="row-link-tr" data-href="${x.link}"><td class="nowrap">${i18n.date(x.date)}<br>${days(x)}</td><td><a href="${x.link}">${what(app, x)}</a></td><td>${x.site ? html`<span class="mono">${x.site.code}</span>` : html`<span class="muted">${t('dl.company')}</span>`}</td><td class="p3 small">${t(`dl.src.${x.source}`)}</td>${edit ? html`<td>${actions(x)}</td>` : ''}</tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('dl.none')}</div>`;
  const count = (c) => all.filter((x) => inChip(x, c)).length;
  return html`<div class="page-head"><div><h1>${t('dl.title')}</h1><div class="sub">${t('dl.sub')}</div></div>
    <div class="page-actions">${edit ? html`<button class="btn btn-primary" type="button" data-action="dlEdit">${icon('plus', 16)}${t('dl.add')}</button>` : ''}</div></div>
  <div class="chips" role="group" aria-label="${t('dl.due')}">${CHIPS.map((c) => html`<button type="button" data-action="dlChip" data-chip="${c}" aria-pressed="${c === q.chip}">${t(`dl.chips.${c}`)}<span class="n">${i18n.num(count(c))}</span></button>`)}</div>
  <div class="wo-filters"><select class="select" id="dl-site" data-change="dlFilter" data-k="site" aria-label="${t('common.site')}"><option value="">${t('dash.allSites')}</option>${sites.map((s) => html`<option value="${s.id}" ${s.id === q.site ? 'selected' : ''}>${s.code} · ${s.name}</option>`)}</select>
    <select class="select" id="dl-src" data-change="dlFilter" data-k="src" aria-label="${t('dl.source')}"><option value="">${t('dl.allSources')}</option>${SOURCES.map((s) => html`<option value="${s}" ${s === q.src ? 'selected' : ''}>${t(`dl.src.${s}`)}</option>`)}</select></div>
  <section class="card flush">${table}</section>`;
}

export const actions = {
  dlChip(app, el) { go(app, { ...cur(), chip: el.dataset.chip }); },
  dlFilter(app, el) { go(app, { ...cur(), [el.dataset.k]: el.value }); },
  async dlEdit(app, el) {
    const { t, repo } = app;
    const d = el.dataset.id ? repo.get('deadlines', el.dataset.id) : null;
    const v = await app.form({ title: d ? t('dl.edit') : t('dl.add'), submitLabel: t('common.save'), fields: [
      { name: 'kind', label: t('dl.kind'), type: 'select', required: true, value: d?.kind || 'insurance', options: DEADLINE_KINDS.map((k) => ({ value: k, label: t(`dl.kinds.${k}`) })) },
      { name: 'title', label: t('dl.titleLabel'), required: true, value: d?.title || '' },
      { name: 'dueDate', label: t('dl.due'), type: 'date', required: true, value: d?.dueDate || '' },
      { name: 'siteId', label: t('common.site'), type: 'select', value: d?.siteId || cur().site || '', options: [{ value: '', label: t('dl.company') }, ...repo.where('positions', (p) => p.kind === 'site').map((s) => ({ value: s.id, label: `${s.code} · ${s.name}` }))] },
      { name: 'note', label: t('dl.note'), type: 'textarea', value: d?.note || '', advanced: true },
    ] });
    if (!v) return;
    if (app.run('deadline.save', { id: d?.id, kind: v.kind, title: v.title, dueDate: v.dueDate, siteId: v.siteId || null, note: v.note }).ok) { app.toast(t('dl.saved')); app.renderMain(); }
  },
  async dlRenew(app, el) {
    const { t, repo } = app;
    const d = repo.get('deadlines', el.dataset.id);
    const next = new Date(Date.parse(`${d.dueDate}T00:00:00Z`)); next.setUTCFullYear(next.getUTCFullYear() + 1);
    const v = await app.form({ title: t('dl.renew'), submitLabel: t('dl.renew'), body: html`<p><b>${d.title}</b></p><p class="muted small">${t('dl.renewHelp')}</p>`, fields: [
      { name: 'dueDate', label: t('dl.newDate'), type: 'date', required: true, value: next.toISOString().slice(0, 10) },
      { name: 'note', label: t('dl.note'), advanced: true },
    ] });
    if (!v) return;
    if (app.run('deadline.renew', { id: d.id, dueDate: v.dueDate, note: v.note }).ok) { app.toast(t('dl.renewed')); app.renderMain(); }
  },
  async dlRemove(app, el) {
    const { t } = app;
    const d = app.repo.get('deadlines', el.dataset.id);
    if (!d || !(await app.confirm({ title: t('dl.remove'), body: d.title, confirmLabel: t('dl.remove'), danger: true }))) return;
    if (app.run('deadline.remove', { id: d.id }).ok) { app.toast(t('dl.removed')); app.renderMain(); }
  },
};
