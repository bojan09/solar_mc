// V5.2 Alarms: inverter alarms imported from monitoring-portal exports. Critical and major alarms on known devices are
// already faults; the rest wait here for review. The file format is unverified until a real export has been tested.
import { html } from '../html.js';
import { icon } from '../icons.js';
import { parseCsv } from '../../core/csv.js';
import { readXlsx } from '../../core/xlsx.js';
import { ALARM_FIELDS, ALARM_SEVERITIES, findHeader, guessAlarmMapping, detectSource, readAlarmRows, demoRows, isActive } from '../../domain/alarms.js';

export const title = (app) => app.t('nav.alarms');
const CHIPS = ['review', 'active', 'cleared', 'all'];
const PAGE = 50;
let page = 1;
const SEV_TONE = { critical: 'danger', major: 'warn', minor: 'info', warning: 'neutral' };
const sevBadge = (app, s) => html`<span class="badge badge-${SEV_TONE[s]}">${app.t(`alm.sev.${s}`)}</span>`;
const go = (app, q) => app.navigate(`#/alarms?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`);
const curQuery = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
const matches = (a, chip) => (chip === 'review' ? a.status === 'review' : chip === 'active' ? isActive(a) && a.status !== 'dismissed' : chip === 'cleared' ? !isActive(a) : true);

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const q = { status: CHIPS.includes(query.status) ? query.status : 'review', sev: ALARM_SEVERITIES.includes(query.sev) ? query.sev : '' };
  const all = repo.all('alarms');
  const rows = all.filter((a) => matches(a, q.status) && (!q.sev || a.severity === q.sev))
    .sort((a, b) => ALARM_SEVERITIES.indexOf(a.severity) - ALARM_SEVERITIES.indexOf(b.severity) || b.occurredAt.localeCompare(a.occurredAt));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  if (page > pages) page = pages;
  const view = rows.slice((page - 1) * PAGE, page * PAGE);
  const canImport = app.can('importData');
  const btn = (action, ic, label, a, cls = 'btn btn-sm') => html`<button class="${cls}" type="button" data-action="${action}" data-id="${a.id}">${icon(ic, 14)}${label}</button>`;
  const actionsFor = (a) => {
    if (a.status !== 'review') return '';
    const out = [];
    if (!a.positionId && app.can('editRecords')) out.push(btn('almAssign', 'link', t('alm.assign'), a));
    if (a.positionId && app.can('reportFault')) out.push(btn('almFault', 'alert-triangle', t('alm.toFault'), a, 'btn btn-sm btn-primary'));
    if (app.can('editRecords')) out.push(btn('almDismiss', 'ban', t('alm.dismiss'), a));
    return html`<div class="btn-row nowrap">${out}</div>`;
  };
  const statusCell = (a) => {
    const f = a.faultId && repo.get('faults', a.faultId);
    if (a.status === 'fault' && f) return html`<a class="mono" href="#/faults/${f.id}">${f.number}</a>`;
    if (a.status === 'dismissed') return html`<span class="badge badge-neutral" title="${a.dismissReason || ''}">${t('alm.st.dismissed')}</span>`;
    return html`<span class="badge badge-warn">${t(a.positionId ? 'alm.st.review' : 'alm.st.unmatched')}</span>`;
  };
  const table = rows.length ? html`<div class="table-wrap"><table class="dt" id="alarms"><thead><tr><th>${t('alm.occurred')}</th><th>${t('alm.severity')}</th><th>${t('alm.device')}</th><th>${t('alm.alarm')}</th><th class="p2">${t('alm.cleared')}</th><th class="p3">${t('alm.source')}</th><th>${t('alm.statusCol')}</th><th><span class="sr-only">${t('common.actions')}</span></th></tr></thead><tbody>
    ${view.map((a) => { const p = a.positionId && repo.get('positions', a.positionId); return html`<tr>
      <td class="nowrap small">${i18n.dateTime(a.occurredAt)}</td><td>${sevBadge(app, a.severity)}</td>
      <td>${p ? html`<a class="mono" href="#/positions/${p.id}">${p.code}</a>` : html`<span class="mono">${a.device || a.serial || '—'}</span>`}${a.serial ? html`<br><span class="muted small mono">${a.serial}</span>` : ''}</td>
      <td>${a.code ? html`<span class="mono small">${a.code}</span> · ` : ''}${a.name}</td>
      <td class="p2 nowrap small">${a.clearedAt ? i18n.dateTime(a.clearedAt) : html`<span class="badge badge-danger">${t('alm.activeNow')}</span>`}</td>
      <td class="p3 small">${t(`alm.src.${a.source}`)}</td><td>${statusCell(a)}</td><td>${actionsFor(a)}</td></tr>`; })}</tbody></table></div>
    ${pages > 1 ? html`<div class="btn-row pager"><button class="btn btn-sm" type="button" data-action="almPage" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${icon('chevron-left', 14)}</button><span class="muted small">${t('imp.page', { p: page, n: pages })}</span><button class="btn btn-sm" type="button" data-action="almPage" data-p="${page + 1}" ${page >= pages ? 'disabled' : ''}>${icon('chevron-right', 14)}</button></div>` : ''}`
    : html`<div class="empty-state">${all.length ? t('alm.noneHere') : t('alm.none')}</div>`;
  const count = (c) => all.filter((a) => matches(a, c)).length;
  return html`<div class="page-head"><div><h1>${t('nav.alarms')}</h1><div class="sub">${t('alm.sub')}</div></div>
    <div class="page-actions">${canImport ? html`<label class="btn btn-primary">${icon('upload', 16)}${t('alm.import')}<input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-change="almFile" hidden></label>
      <button class="btn" type="button" data-action="almDemo">${icon('play', 16)}${t('alm.demo')}</button>` : ''}</div></div>
  <p class="notice" role="note">${icon('info', 14)} ${t('alm.unverified')}</p>
  <div class="chips" role="group" aria-label="${t('common.status')}">${CHIPS.map((c) => html`<button type="button" data-action="almChip" data-chip="${c}" aria-pressed="${c === q.status}">${t(`alm.chips.${c}`)}<span class="n">${i18n.num(count(c))}</span></button>`)}</div>
  <div class="wo-filters"><select class="select" id="alm-sev" data-change="almSev" aria-label="${t('alm.severity')}"><option value="">${t('alm.allSev')}</option>${ALARM_SEVERITIES.map((s) => html`<option value="${s}" ${s === q.sev ? 'selected' : ''}>${t(`alm.sev.${s}`)}</option>`)}</select></div>
  <section class="card flush">${table}</section>`;
}

const summaryToast = (app, r) => app.toast(app.t('alm.done', { n: r.created, faults: r.faults, linked: r.linked, review: r.review, dup: r.duplicates, cleared: r.cleared }));

async function runImport(app, source, fileName, rows) {
  const r = app.run('alarm.import', { source, fileName, rows });
  if (!r.ok) return;
  summaryToast(app, r.result);
  page = 1;
  go(app, { status: r.result.review ? 'review' : 'all' });
}

export const actions = {
  almChip(app, el) { page = 1; go(app, { ...curQuery(), status: el.dataset.chip }); },
  almPage(app, el) { page = Number(el.dataset.p) || 1; app.renderMain(); },
  async almDemo(app) { await runImport(app, 'demo', app.t('alm.demoFile'), demoRows(app.repo, app.clock.nowIso())); },
  async almFault(app, el) {
    const r = app.run('alarm.review', { id: el.dataset.id, decision: 'fault' });
    if (r.ok) { app.toast(app.t('alm.faulted')); app.renderMain(); }
  },
  async almDismiss(app, el) {
    const { t } = app;
    const v = await app.form({ title: t('alm.dismiss'), fields: [{ name: 'reason', label: t('alm.reason'), required: true }], submitLabel: t('alm.dismiss') });
    if (!v) return;
    if (app.run('alarm.review', { id: el.dataset.id, decision: 'dismiss', reason: v.reason }).ok) { app.toast(t('alm.dismissed')); app.renderMain(); }
  },
  async almAssign(app, el) {
    const { t, repo } = app;
    const a = repo.get('alarms', el.dataset.id);
    const invs = repo.where('positions', (p) => ['inverter', 'station', 'device'].includes(p.kind)).sort((x, y) => x.code.localeCompare(y.code, undefined, { numeric: true }));
    const v = await app.form({ title: t('alm.assign'), body: html`<p class="muted small">${t('alm.assignHelp', { device: a.device || a.serial || '—' })}</p>`,
      fields: [{ name: 'positionId', label: t('common.position'), type: 'select', required: true, placeholder: t('common.choose'), options: invs.map((p) => ({ value: p.id, label: `${p.code}${p.name ? ` · ${p.name}` : ''}` })) }] });
    if (!v) return;
    if (app.run('alarm.assign', { id: a.id, positionId: v.positionId }).ok) { app.toast(t('alm.assigned')); app.renderMain(); }
  },
};

export const inputs = {
  async almSev(app, el) { page = 1; go(app, { ...curQuery(), sev: el.value }); },
  async almFile(app, el) {
    const { t } = app;
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    let rows;
    try {
      const ext = file.name.toLowerCase().split('.').pop();
      rows = ext === 'csv' ? parseCsv(await file.text()) : await readXlsx(await file.arrayBuffer(), { keepTime: true });
    } catch (e) { app.toast(t(`err.${e?.code || 'not_xlsx'}`), 'err'); return; }
    const h = findHeader(rows);
    if (h < 0) { app.toast(t('alm.noHeader'), 'err'); return; }
    const headers = rows[h].map((c) => String(c ?? ''));
    const guess = guessAlarmMapping(headers);
    const source = detectSource(headers);
    const preview = (m) => readAlarmRows(rows, h, m);
    const first = preview(guess);
    const bad = first.filter((i) => i.issues.length).length;
    const opts = [{ value: '', label: t('alm.noColumn') }, ...headers.map((c, i) => ({ value: String(i), label: c || `#${i + 1}` }))];
    const v = await app.form({
      title: t('alm.mapTitle'), submitLabel: t('alm.importN', { n: first.length - bad }),
      body: html`<p><strong>${file.name}</strong> · ${t(`alm.src.${source}`)} · ${t('alm.rowsFound', { n: first.length })}${bad ? html` · <span class="err">${t('alm.rowsBad', { n: bad })}</span>` : ''}</p>
        <p class="muted small">${t('alm.mapHelp')}</p>
        <div class="table-wrap"><table class="dt"><thead><tr><th>${t('alm.occurred')}</th><th>${t('alm.device')}</th><th>${t('alm.alarm')}</th><th>${t('alm.severity')}</th></tr></thead><tbody>
        ${first.slice(0, 3).map((i) => html`<tr><td class="small nowrap">${i.values.occurredAt ? app.i18n.dateTime(i.values.occurredAt) : '—'}</td><td class="mono small">${i.values.serial || i.values.device || '—'}</td><td>${i.values.name || '—'}</td><td>${t(`alm.sev.${i.values.severity}`)}</td></tr>`)}</tbody></table></div>`,
      fields: ALARM_FIELDS.map((fd) => ({ name: `m_${fd.key}`, label: t(`alm.f.${fd.key}`), type: 'select', required: !!fd.required, value: guess[fd.key] === null ? '' : String(guess[fd.key]), options: opts, section: t('alm.mapSection') })),
    });
    if (!v) return;
    const mapping = Object.fromEntries(ALARM_FIELDS.map((fd) => [fd.key, v[`m_${fd.key}`] === '' ? null : Number(v[`m_${fd.key}`])]));
    const items = preview(mapping).filter((i) => !i.issues.includes('time') && !i.issues.includes('name'));
    if (!items.length) { app.toast(t('alm.nothing'), 'err'); return; }
    await runImport(app, source, file.name, items.map((i) => i.values));
  },
};
Object.assign(actions, inputs);
