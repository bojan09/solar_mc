import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { statusBadge } from '../components/badge.js';
import { woStatusBadge, priorityBadge } from '../components/woBadges.js';
import { notFound, userName, hrefFor, auditTimeline, byAtDesc } from './common.js';
import { documentsPanel } from './documents.js';
import { SEVERITIES, FAULT_OPEN } from '../../domain/faults.js';
import { FAULT_CATEGORIES } from '../../domain/workorders.js';
import { codeLabel } from '../../domain/taxonomy.js';
import { severityBadge, faultStatusBadge, ratingBadge } from './faultCommon.js';
import { createWoFor, linkWoFor } from './faults.js';
import { lossAt } from '../../domain/energyLoss.js';
import { lossRow } from '../lossUi.js';

export const title = (app, { id }) => app.repo.get('faults', id)?.number || app.t('nav.faults');

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const f = repo.get('faults', id);
  if (!f) return notFound(app);
  const pos = repo.get('positions', f.positionId);
  const site = f.siteId && repo.get('positions', f.siteId);
  const eq = f.equipmentId && repo.get('equipment', f.equipmentId);
  const wo = f.woId && repo.get('workOrders', f.woId);
  const ins = f.inspectionId && repo.get('inspections', f.inspectionId);
  const cr = f.conditionReportId && repo.get('conditionReports', f.conditionReportId);
  const open = FAULT_OPEN.includes(f.status);
  const b = (action, ic, label, primary) => html`<button class="btn${primary ? ' btn-primary' : ''}" type="button" data-action="${action}" data-id="${f.id}">${icon(ic, 16)}${label}</button>`;
  const btns = [];
  if (open && app.can('assignWO')) btns.push(b('fDismiss', 'ban', t('flt.dismiss')), b('fTriage', 'pencil', t('flt.triage')));
  if (open && app.can('createWO')) btns.push(b('fLink', 'wrench', t('flt.linkWo')), b('fCreateWo', 'plus', t('flt.createWo'), true));
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/faults">${t('nav.faults')}</a>${icon('chevron-right', 12)}<span aria-current="page">${f.number}</span></nav>
  <div class="page-head"><div><h1>${f.title}</h1><div class="sub"><span class="mono">${f.number}</span>${severityBadge(app, f.severity)}${faultStatusBadge(app, f.status)}<span>${t(`wo.categories.${f.category}`)}</span></div></div><div class="page-actions">${btns}</div></div>
  ${f.status === 'dismissed' ? html`<p class="warn-note">${icon('ban', 14)}${t('flt.dismissed')}: ${f.dismissReason}</p>` : ''}
  <div class="grid-2">
    ${card({ title: t('flt.details'), icon: 'alert-triangle', body: html`<p class="wo-desc">${f.description || html`<span class="muted">—</span>`}</p><dl class="dl">
      <dt>${t('flt.recommended')}</dt><dd>${f.recommendedAction || '—'}</dd>
      <dt>${t('wo.problem')}</dt><dd>${f.problemCode ? codeLabel(repo, f.problemCode, i18n.lang) : '—'}</dd>
      <dt>${t('flt.source')}</dt><dd>${t(`flt.sources.${f.source}`)}${ins ? html` · <a class="mono" href="#/inspections/${ins.id}">${ins.number}</a>` : ''}${cr ? html` · <span class="mono">${cr.number}</span> ${ratingBadge(app, cr.rating)}` : ''}</dd>
      <dt>${t('flt.reported')}</dt><dd>${userName(app, f.createdBy)} · ${i18n.dateTime(f.createdAt)}</dd>
      ${f.triagedAt ? html`<dt>${t('flt.triagedBy')}</dt><dd>${userName(app, f.triagedBy)} · ${i18n.dateTime(f.triagedAt)}</dd>` : ''}
      ${f.resolvedAt ? html`<dt>${t('flt.resolvedAt')}</dt><dd>${i18n.dateTime(f.resolvedAt)}</dd>` : ''}
      ${f.status === 'dismissed' ? '' : lossRow(app, lossAt(repo, app.settings(), f.positionId, { from: f.createdAt, to: f.resolvedAt, nowIso: app.clock.nowIso() }))}</dl>` })}
    ${card({ title: t('wo.asset'), icon: 'cpu', body: html`<dl class="dl">
      <dt>${t('common.position')}</dt><dd><a class="mono" href="${hrefFor(pos)}">${pos.code}</a> · ${t(`kind.${pos.kind}`)}</dd>
      <dt>${t('common.site')}</dt><dd>${site ? html`<a href="#/sites/${site.id}">${site.code} · ${site.name}</a>` : '—'}</dd>
      <dt>${t('qr.assetId')}</dt><dd>${eq ? html`<a class="mono" href="#/units/${eq.id}">${eq.assetCode || eq.serial}</a> ${statusBadge(app, eq.status)}` : '—'}</dd>
      <dt>${t('wo.workOrders')}</dt><dd>${wo ? html`<a class="mono" href="#/work-orders/${wo.id}">${wo.number}</a> ${woStatusBadge(app, wo.status)} ${priorityBadge(app, wo.priority)}` : '—'}</dd></dl>` })}
  </div>
  ${documentsPanel(app, 'fault', f.id)}
  ${card({ title: t('common.history'), icon: 'history', body: auditTimeline(app, repo.all('audit').filter((a) => a.entityId === f.id).sort(byAtDesc)) })}`;
}

export const actions = {
  async fTriage(app, el) {
    const { t, repo, i18n } = app;
    const f = repo.get('faults', el.dataset.id);
    const v = await app.form({ title: `${t('flt.triage')} · ${f.number}`, fields: [
      { name: 'severity', label: t('flt.severity'), type: 'select', value: f.severity, options: SEVERITIES.map((s) => ({ value: s, label: t(`flt.sev.${s}`) })) },
      { name: 'category', label: t('wo.faultCategory'), type: 'select', value: f.category, options: FAULT_CATEGORIES.map((c) => ({ value: c, label: t(`wo.categories.${c}`) })) },
      { name: 'problemCode', label: t('wo.problem'), type: 'select', value: f.problemCode || '', placeholder: '—', options: repo.where('failureCodes', (c) => c.kind === 'problem').map((c) => ({ value: c.id, label: `${c.code} · ${c.label[i18n.lang] || c.label.en}` })) },
      { name: 'recommendedAction', label: t('flt.recommended'), value: f.recommendedAction || '' },
    ] });
    if (v && app.run('fault.triage', { faultId: f.id, ...v }).ok) app.toast(t('wo.saved'));
  },
  async fDismiss(app, el) {
    const v = await app.form({ title: app.t('flt.dismiss'), danger: true, submitLabel: app.t('flt.dismiss'), fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v && app.run('fault.dismiss', { faultId: el.dataset.id, reason: v.reason }).ok) app.toast(app.t('wo.saved'));
  },
  async fCreateWo(app, el) { const r = await createWoFor(app, [el.dataset.id]); if (r) app.navigate(`#/work-orders/${r.id}`); },
  async fLink(app, el) { await linkWoFor(app, [el.dataset.id]); },
};
