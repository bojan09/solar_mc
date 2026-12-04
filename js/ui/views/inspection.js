import { severityBadge, faultStatusBadge } from './faultCommon.js';
import { documentsPanel } from './documents.js';
import { person } from '../components/person.js';
import { html, raw } from '../html.js';
import { icon } from '../icons.js';
import { pdfButton } from '../reportPdf.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { insStatusBadge, resultBadge } from '../components/pmBadges.js';
import { woStatusBadge } from '../components/woBadges.js';
import { auditTimeline, notFound, userName, hrefFor, byAtDesc } from './common.js';
import { INS_OPEN, INS_STATUSES, RESULTS, isInsOverdue, inspectionSummary, failedItems } from '../../domain/inspections.js';
import { codeLabel } from '../../domain/taxonomy.js';
import { readImage } from '../photo.js';

export const title = (app, { id }) => app.repo.get('inspections', id)?.number || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const ins = repo.get('inspections', id);
  if (!ins) return notFound(app);
  const pos = repo.get('positions', ins.positionId);
  const open = INS_OPEN.includes(ins.status);
  const mine = ins.assigneeId === app.user.id || app.can('assignWO');
  const editable = open && mine && app.can('updateWO');
  const s = inspectionSummary(ins);
  const btns = [];
  if (editable) btns.push(html`<button class="btn btn-primary" type="button" data-action="submit" data-id="${ins.id}">${icon('check', 16)}${t('ins.submit')}</button>`);
  if (ins.status === 'submitted' && app.can('assignWO')) btns.push(html`<button class="btn btn-primary" type="button" data-action="review" data-id="${ins.id}">${icon('circle-check', 16)}${t('ins.review')}</button>`);
  const idx = INS_STATUSES.indexOf(ins.status);
  const stepper = html`<ol class="stepper" aria-label="${t('wo.steps')}">${INS_STATUSES.map((st, i) => html`<li class="${ins.status === 'reviewed' || i < idx ? 'done' : i === idx ? 'current' : ''}" ${i === idx ? raw('aria-current="step"') : ''}>${t(`ins.status.${st}`)}</li>`)}</ol>`;
  const details = card({ title: t('wo.details'), icon: 'file-text', body: html`<dl class="dl">
    <dt>${t('ins.template')}</dt><dd>${ins.templateName}</dd>${planRow(app, ins)}
    <dt>${t('common.position')}</dt><dd><a class="mono" href="${hrefFor(pos)}">${pos.code}</a> · ${pos.name}</dd>
    <dt>${t('wo.assignee')}</dt><dd>${person(app, ins.assigneeId)}</dd>
    <dt>${t('wo.due')}</dt><dd>${i18n.date(ins.dueDate)}</dd>
    <dt>${t('ins.started')}</dt><dd>${i18n.dateTime(ins.startedAt)}</dd>
    <dt>${t('ins.submitted')}</dt><dd>${ins.submittedAt ? `${i18n.dateTime(ins.submittedAt)} · ${userName(app, ins.submittedBy)}` : '—'}</dd>
    <dt>${t('ins.result')}</dt><dd><span class="btn-row" style="margin:0">${RESULTS.map((r) => html`${resultBadge(app, r)}<span class="mono">${s[r]}</span>`)}</span>
      <span class="muted small">${t('ins.answered', { a: s.answered, n: s.total })}</span>${!mine && open ? html`<br><span class="muted small">${t('ins.onlyAssignee')}</span>` : ''}</dd>
    <dt>${t('ins.reviewed')}</dt><dd>${ins.reviewedAt ? `${i18n.dateTime(ins.reviewedAt)} · ${userName(app, ins.reviewedBy)}` : '—'}${ins.reviewNote ? html`<br><span class="muted small">“${ins.reviewNote}”</span>` : ''}</dd></dl>` });
  const items = card({ title: t('ins.checklist'), icon: 'list-checks', body: html`<ol class="ins-items">${ins.items.map((it, i) => {
    const a = ins.answers[it.id] || {};
    const dis = editable ? '' : 'disabled';
    return html`<li><div class="ins-q"><span class="n">${i + 1}.</span><div><div>${it.text}</div><div class="muted small">${[it.ref, it.failProblemCode ? `${t('ins.onFail')}: ${codeLabel(repo, it.failProblemCode, i18n.lang)}` : ''].filter(Boolean).join(' · ')}</div></div></div>
      <div class="seg" role="radiogroup" aria-label="${it.text}">${RESULTS.map((r) => html`<label class="r-${r}"><input type="radio" name="ans-${it.id}" id="ans-${it.id}-${r}" value="${r}" data-change="answer" data-id="${ins.id}" data-item="${it.id}" ${a.result === r ? 'checked' : ''} ${dis}><span>${t(`ins.results.${r}`)}</span></label>`)}</div>
      <label class="sr-only" for="cm-${it.id}">${t('ins.comment')}: ${it.text}</label><input class="input" id="cm-${it.id}" value="${a.comment || ''}" placeholder="${a.result === 'fail' ? t('ins.failCommentPh') : t('ins.commentPh')}" data-change="comment" data-id="${ins.id}" data-item="${it.id}" ${dis}>
      ${editable && a.result === 'fail' && !String(a.comment || '').trim() ? html`<span class="fail-note">${t('ins.failNeedsComment')}</span>` : ''}</li>`;
  })}</ol>` });
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/inspections">${t('nav.inspections')}</a>${icon('chevron-right', 12)}<span aria-current="page">${ins.number}</span></nav>
  <div class="page-head"><div><h1><span class="mono">${ins.number}</span> · ${ins.templateName}</h1>
    <div class="sub">${insStatusBadge(app, ins.status)}${isInsOverdue(ins, app.clock.todayIso()) ? pill(t('wo.overdue'), 'danger') : ''}<a class="mono" href="${hrefFor(pos)}">${pos.code}</a></div></div>
    <div class="page-actions">${btns}${pdfButton(app, 'inspection', ins.id, icon)}</div></div>
  ${stepper}<div class="grid-2">${details}${photosCard(app, ins)}</div>${failedCard(app, ins)}${items}${documentsPanel(app, 'inspection', ins.id, { exclude: ['photo'] })}
  ${card({ title: t('common.history'), icon: 'history', body: auditTimeline(app, repo.all('audit').filter((a) => a.entityId === ins.id).sort(byAtDesc)) })}`;
}

// V2.10: failed items are fault reports; older inspections keep their direct follow-up WOs.
function failedCard(app, ins) {
  const { t, repo } = app;
  if (!['submitted', 'reviewed'].includes(ins.status)) return '';
  const failed = failedItems(ins);
  if (!failed.length) return '';
  const row = (it) => {
    const f = (ins.faultIds || []).map((id) => repo.get('faults', id)).find((x) => x?.itemId === it.id);
    const link = (ins.followUps || []).find((x) => x.itemId === it.id);
    const wo = (f?.woId && repo.get('workOrders', f.woId)) || (link && repo.get('workOrders', link.woId));
    return html`<tr><td>${it.text}<br><span class="muted small">${ins.answers[it.id]?.comment || ''}</span>${it.recommendation ? html`<br><span class="small">→ ${it.recommendation}</span>` : ''}</td><td class="nowrap">${it.failProblemCode || '—'}</td>
      <td>${f ? html`<a class="mono" href="#/faults/${f.id}">${f.number}</a> ${severityBadge(app, f.severity)} ${faultStatusBadge(app, f.status)}` : '—'}</td><td>${wo ? html`<a class="mono" href="#/work-orders/${wo.id}">${wo.number}</a> ${woStatusBadge(app, wo.status)}` : '—'}</td></tr>`;
  };
  const table = html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('ins.item')}</th><th>${t('wo.problem')}</th><th>${t('nav.faults')}</th><th>${t('ins.followUp')}</th></tr></thead><tbody>${failed.map(row)}</tbody></table></div>
    ${(ins.faultIds || []).length ? html`<p class="muted small">${t('flt.fromInspectionHelp')} <a href="#/faults">${t('nav.faults')}</a></p>` : ''}`;
  return card({ title: t('ins.failedItems'), icon: 'alert-triangle', actions: pill(String(failed.length), 'danger'), body: table });
}

function photosCard(app, ins) {
  const { t, repo } = app;
  const docs = repo.where('documents', (d) => d.ownerType === 'inspection' && d.ownerId === ins.id);
  return card({ title: t('wo.photos'), icon: 'image', body: html`${docs.length ? html`<div class="thumbs">${docs.map((d) => html`<img src="${d.dataUrl}" alt="${d.name}" loading="lazy">`)}</div>` : html`<p class="muted">${t('wo.noPhotos')}</p>`}
    ${app.can('uploadInspectionReports') ? html`<label class="btn btn-sm file-btn">${icon('camera', 14)}${t('wo.addPhoto')}<input type="file" accept="image/*" capture="environment" data-change="photo" data-id="${ins.id}" hidden></label>` : ''}` });
}

export const actions = {
  answer(app, el) { app.run('inspection.answer', { inspectionId: el.dataset.id, itemId: el.dataset.item, result: el.value }); },
  comment(app, el) { app.run('inspection.answer', { inspectionId: el.dataset.id, itemId: el.dataset.item, comment: el.value }); },
  async submit(app, el) {
    const { t } = app;
    if (!await app.confirm({ title: t('ins.submit'), body: t('ins.submitConfirm'), confirmLabel: t('ins.submit') })) return;
    const r = app.run('inspection.submit', { inspectionId: el.dataset.id });
    if (!r.ok) return;
    const { failed, created, faults } = r.result;
    app.toast(!failed ? t('ins.submittedOk') : created ? t('ins.submittedAuto', { n: created }) : t('flt.submittedFaults', { n: faults }));
  },
  async review(app, el) {
    const { t } = app;
    const ins = app.repo.get('inspections', el.dataset.id);
    const body = '';
    const v = await app.form({ title: t('ins.review'), body, submitLabel: t('ins.review'), fields: [{ name: 'note', label: t('ins.reviewNote'), type: 'textarea' }] });
    if (v && app.run('inspection.review', { inspectionId: ins.id, note: v.note }).ok) app.toast(t('ins.reviewedToast'));
  },
  async photo(app, el) {
    const file = el.files?.[0];
    if (!file) return;
    try {
      const ph = await readImage(file);
      if (app.run('inspection.attach', { inspectionId: el.dataset.id, name: ph.name, dataUrl: ph.dataUrl }).ok) app.toast(app.t('wo.saved'));
    } catch { app.toast(app.t('err.invalid_file'), 'err'); }
  },
};

// Inspections issued by a maintenance plan link back to it (V2.8).
function planRow(app, ins) {
  const occ = ins.pmOccurrenceId && app.repo.get('pmOccurrences', ins.pmOccurrenceId);
  const tpl = occ && app.repo.get('pmTemplates', occ.templateId);
  return tpl ? html`<dt>${app.t('pm.plan')}</dt><dd><a href="#/maintenance/plans/${tpl.id}">${tpl.name}</a> · ${app.i18n.date(occ.dueDate)}</dd>` : '';
}
