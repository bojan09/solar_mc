import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { userName, hrefFor } from './common.js';
import { historyOf, isEscalated, isReview, rulesOf } from '../../domain/reviews.js';

export const title = (app) => app.t('approvals.title');

function details(app, a) {
  const { repo, t, i18n } = app;
  const p = a.payload;
  const model = (id) => { const m = repo.get('models', id); return m ? `${m.manufacturer} ${m.model}` : '—'; };
  const pos = repo.get('positions', a.positionId);
  const rows = [[t('common.position'), html`<a class="mono" href="${hrefFor(pos)}">${pos?.code}</a>`]];
  if (a.type === 'replace_equipment') {
    const old = repo.get('equipment', repo.where('installations', (i) => i.positionId === a.positionId && !i.to)[0]?.equipmentId);
    rows.push([t('approvals.current'), old ? html`<a class="mono" href="#/units/${old.id}">${old.serial}</a>` : '—']);
    rows.push([t('approvals.newUnit'), html`${model(p.modelId)} · <span class="mono">${p.serial}</span>`]);
    rows.push([t('replace.disposition'), t(`replace.dispositions.${p.disposition}`)]);
    if (p.woId) { const wo = repo.get('workOrders', p.woId); rows.push([t('approvals.linkedWo'), html`<a class="mono" href="#/work-orders/${p.woId}">${wo?.number}</a>`]); }
  }
  if (isReview(a.type)) {
    const wo = repo.get('workOrders', p.woId);
    if (p.woId) rows.push([t('approvals.reviewOf'), wo ? html`<a class="mono" href="#/work-orders/${p.woId}">${wo.number}</a> ${wo.title}` : '—']);
    if (p.incidentId) { const inc = repo.get('incidents', p.incidentId); rows.push([t('approvals.reviewOf'), inc ? html`<a class="mono" href="#/incidents/${inc.id}">${inc.number}</a> ${inc.title}` : '—']); }
    if (p.amount !== undefined) rows.push([t('approvals.amount'), i18n.money(p.amount)]);
  }
  if (a.type === 'create_equipment') rows.push([t('approvals.newUnit'), html`${model(p.modelId)} · <span class="mono">${p.serial}</span>`]);
  if (a.type === 'transfer_equipment') {
    const e = repo.get('equipment', p.equipmentId);
    rows.push([t('profile.unit'), html`<span class="mono">${e?.serial}</span>`]);
  }
  if (p.cost !== undefined) rows.push([t('replace.cost'), i18n.money(p.cost)]);
  if (p.reason) rows.push([t('common.reason'), p.reason]);
  if (a.note) rows.push([t('common.note'), a.note]);
  return html`<dl class="dl">${rows.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>`;
}

const histCard = (app, a) => {
  const { t, i18n } = app;
  return html`<details class="appr-hist"><summary>${t('approvals.history')} (${historyOf(a).length})</summary><ol class="plain-list">${historyOf(a).map((h) => html`<li data-hist="${h.action}">${i18n.dateTime(h.at)} · <strong>${h.by === 'system' ? t('user.system') : userName(app, h.by)}</strong> · ${t(`approvals.hist.${h.action}`)}${h.note ? html` — ${h.note}` : ''}</li>`)}</ol>
    <button class="btn btn-sm btn-ghost" type="button" data-action="apprComment" data-id="${a.id}">${t('approvals.comment')}</button></details>`;
};
const rulesCard = (app) => {
  const { t } = app;
  const r = rulesOf(app.settings());
  return card({ title: t('approvals.rules'), icon: 'shield-check', body: html`<p class="muted small">${t('approvals.rulesSub')}</p><form class="form-grid" data-submit="apprRules">
    <label class="check"><input type="checkbox" name="wo" ${r.wo_review.enabled ? 'checked' : ''}><span>${t('approvals.ruleWo')}</span></label>
    <label class="check"><input type="checkbox" name="exp" ${r.major_expense.enabled ? 'checked' : ''}><span>${t('approvals.ruleExpense')}</span></label><div class="field"><input class="input" name="threshold" type="number" min="0" value="${r.major_expense.threshold}" aria-label="${t('approvals.ruleExpense')}"></div>
    <label class="check"><input type="checkbox" name="inc" ${r.incident_review.enabled ? 'checked' : ''}><span>${t('approvals.ruleIncident')}</span></label>
    <div class="field"><label for="esc-d">${t('approvals.ruleEsc')}</label><input class="input" id="esc-d" name="esc" type="number" min="1" max="30" value="${r.escalationDays}"></div>
    <div class="field"><button class="btn btn-primary" type="submit">${t('common.save')}</button></div></form>` });
};

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const tab = query.tab === 'decided' ? 'decided' : 'pending';
  const all = repo.all('approvals');
  const pending = all.filter((a) => a.status === 'pending');
  const list = (tab === 'pending' ? pending : all.filter((a) => a.status !== 'pending')).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  const canDecide = app.can('approveEquipment');
  const tone = { pending: 'warn', approved: 'ok', rejected: 'danger' };
  const rules = rulesOf(app.settings());
  const today = app.clock.todayIso();
  return html`<div class="page-head"><div><h1>${t('approvals.title')}</h1><div class="sub">${t('approvals.sub')}</div></div></div>
  ${app.can('configure') ? rulesCard(app) : ''}
  ${tabsNav([['pending', `${t('approvals.pending')} (${pending.length})`], ['decided', t('approvals.decided')]], tab, '#/approvals')}
  <div class="approval-list">${list.length ? list.map((a) => card({
    title: t(`approvals.type.${a.type}`), icon: 'user-check', actions: html`${isEscalated(a, today, rules) || a.escalatedAt ? pill(t('approvals.escalated'), 'danger') : ''} ${pill(t(`approvals.status.${a.status}`), tone[a.status])}`,
    body: html`<div data-approval="${a.type}"></div><p class="muted small">${t('approvals.requestedBy', { name: userName(app, a.requestedBy) })} · ${i18n.dateTime(a.requestedAt)}</p>${details(app, a)}
      ${a.status !== 'pending' ? html`<p class="muted small" style="margin-top:var(--sp-3)">${t('approvals.decidedBy', { status: t(`approvals.status.${a.status}`), name: userName(app, a.decidedBy) })} · ${i18n.dateTime(a.decidedAt)}${a.decisionNote ? html` · “${a.decisionNote}”` : ''}</p>` : ''}
      ${a.status === 'pending' ? (canDecide
        ? html`<div class="btn-row"><button class="btn btn-primary" type="button" data-action="approve" data-id="${a.id}">${icon('check', 16)}${t('common.approve')}</button><button class="btn" type="button" data-action="reject" data-id="${a.id}">${icon('ban', 16)}${t('common.reject')}</button></div>`
        : html`<p class="warn-note" style="margin-top:var(--sp-3)">${icon('clock', 14)}${t('approvals.waiting')}</p>`) : ''}`,
  })) : html`<div class="card empty-state">${t('approvals.none')}</div>`}</div>`;
}

export const actions = {
  async apprComment(app, el) {
    const v = await app.form({ title: app.t('approvals.comment'), submitLabel: app.t('common.save'), fields: [{ name: 'text', label: app.t('approvals.comment'), type: 'textarea', required: true }] });
    if (v && app.run('approval.comment', { approvalId: el.dataset.id, text: v.text }).ok) app.toast(app.t('approvals.commentSent'));
  },
  apprRules(app, form) {
    const fd = new FormData(form);
    const r = app.run('approval.setRules', { rules: { wo_review: { enabled: fd.get('wo') === 'on' }, major_expense: { enabled: fd.get('exp') === 'on', threshold: Number(fd.get('threshold')) }, incident_review: { enabled: fd.get('inc') === 'on' }, escalationDays: Number(fd.get('esc')) } });
    if (r.ok) app.toast(app.t('approvals.rulesSaved'));
  },
  async approve(app, el) {
    const v = await app.form({ title: app.t('approvals.approveTitle'), submitLabel: app.t('common.approve'), fields: [{ name: 'note', label: app.t('approvals.decision'), type: 'textarea' }] });
    if (v && app.run('approval.decide', { approvalId: el.dataset.id, decision: 'approved', note: v.note }).ok) app.toast(app.t('approvals.approved'));
  },
  async reject(app, el) {
    const v = await app.form({ title: app.t('approvals.rejectTitle'), danger: true, submitLabel: app.t('common.reject'), fields: [{ name: 'note', label: app.t('approvals.decision'), type: 'textarea', required: true }] });
    if (v && app.run('approval.decide', { approvalId: el.dataset.id, decision: 'rejected', note: v.note }).ok) app.toast(app.t('approvals.rejected'));
  },
};
