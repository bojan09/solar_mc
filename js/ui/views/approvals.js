import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { userName, hrefFor } from './common.js';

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
  if (a.type === 'create_equipment') rows.push([t('approvals.newUnit'), html`${model(p.modelId)} · <span class="mono">${p.serial}</span>`]);
  if (a.type === 'transfer_equipment') {
    const e = repo.get('equipment', p.equipmentId);
    rows.push([t('profile.unit'), html`<span class="mono">${e?.serial}</span>`]);
  }
  if (p.cost !== undefined) rows.push([t('replace.cost'), i18n.money(p.cost)]);
  rows.push([t('common.reason'), p.reason]);
  if (a.note) rows.push([t('common.note'), a.note]);
  return html`<dl class="dl">${rows.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>`;
}

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const tab = query.tab === 'decided' ? 'decided' : 'pending';
  const all = repo.all('approvals');
  const pending = all.filter((a) => a.status === 'pending');
  const list = (tab === 'pending' ? pending : all.filter((a) => a.status !== 'pending')).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  const canDecide = app.can('approveEquipment');
  const tone = { pending: 'warn', approved: 'ok', rejected: 'danger' };
  return html`<div class="page-head"><div><h1>${t('approvals.title')}</h1><div class="sub">${t('approvals.sub')}</div></div></div>
  ${tabsNav([['pending', `${t('approvals.pending')} (${pending.length})`], ['decided', t('approvals.decided')]], tab, '#/approvals')}
  <div class="approval-list">${list.length ? list.map((a) => card({
    title: t(`approvals.type.${a.type}`), icon: 'user-check', actions: pill(t(`approvals.status.${a.status}`), tone[a.status]),
    body: html`<p class="muted small">${t('approvals.requestedBy', { name: userName(app, a.requestedBy) })} · ${i18n.dateTime(a.requestedAt)}</p>${details(app, a)}
      ${a.status !== 'pending' ? html`<p class="muted small" style="margin-top:var(--sp-3)">${t('approvals.decidedBy', { status: t(`approvals.status.${a.status}`), name: userName(app, a.decidedBy) })} · ${i18n.dateTime(a.decidedAt)}${a.decisionNote ? html` · “${a.decisionNote}”` : ''}</p>` : ''}
      ${a.status === 'pending' ? (canDecide
        ? html`<div class="btn-row"><button class="btn btn-primary" type="button" data-action="approve" data-id="${a.id}">${icon('check', 16)}${t('common.approve')}</button><button class="btn" type="button" data-action="reject" data-id="${a.id}">${icon('ban', 16)}${t('common.reject')}</button></div>`
        : html`<p class="warn-note" style="margin-top:var(--sp-3)">${icon('clock', 14)}${t('approvals.waiting')}</p>`) : ''}`,
  })) : html`<div class="card empty-state">${t('approvals.none')}</div>`}</div>`;
}

export const actions = {
  async approve(app, el) {
    const v = await app.form({ title: app.t('approvals.approveTitle'), submitLabel: app.t('common.approve'), fields: [{ name: 'note', label: app.t('approvals.decision'), type: 'textarea' }] });
    if (v && app.run('approval.decide', { approvalId: el.dataset.id, decision: 'approved', note: v.note }).ok) app.toast(app.t('approvals.approved'));
  },
  async reject(app, el) {
    const v = await app.form({ title: app.t('approvals.rejectTitle'), danger: true, submitLabel: app.t('common.reject'), fields: [{ name: 'note', label: app.t('approvals.decision'), type: 'textarea', required: true }] });
    if (v && app.run('approval.decide', { approvalId: el.dataset.id, decision: 'rejected', note: v.note }).ok) app.toast(app.t('approvals.rejected'));
  },
};
