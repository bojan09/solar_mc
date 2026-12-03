import { html, raw } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { woStatusBadge, priorityBadge } from '../components/woBadges.js';
import { pill } from '../components/badge.js';
import { auditTimeline, notFound, userName, hrefFor, byAtDesc } from './common.js';
import { PERMIT_ITEMS, isActive, isOverdue, needsPermit, permitComplete, woCost, costLinesOf } from '../../domain/workorders.js';
import { codeLabel } from '../../domain/taxonomy.js';
import { partQty } from '../../domain/inventory.js';
import { CLAIM_FLOW } from '../../domain/actions/warranty.js';
import { readImage } from '../photo.js';

const STEPS = ['open', 'assigned', 'in_progress', 'completed'];

export const title = (app, { id }) => app.repo.get('workOrders', id)?.number || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t } = app;
  const wo = repo.get('workOrders', id);
  if (!wo) return notFound(app);
  const pos = repo.get('positions', wo.positionId);
  const site = repo.get('positions', wo.siteId);
  const eq = wo.equipmentId ? repo.get('equipment', wo.equipmentId) : null;
  const active = isActive(wo);
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/work-orders">${t('nav.workOrders')}</a>${icon('chevron-right', 12)}<span aria-current="page">${wo.number}</span></nav>
  <div class="page-head"><div><h1><span class="mono">${wo.number}</span> · ${wo.title}</h1>
    <div class="sub">${woStatusBadge(app, wo.status)}${priorityBadge(app, wo.priority)}${isOverdue(wo, app.clock.todayIso()) ? pill(t('wo.overdue'), 'danger') : ''}<a class="mono" href="${hrefFor(pos)}">${pos.code}</a></div></div>
    <div class="page-actions">${actionButtons(app, wo)}</div></div>
  ${stepper(app, wo)}
  <div class="grid-2">${detailsCard(app, wo, pos, site, eq)}${needsPermit(wo, app.settings()) ? permitCard(app, wo, active) : workCard(app, wo, active)}</div>
  <div class="grid-2">${needsPermit(wo, app.settings()) ? workCard(app, wo, active) : ''}${costsCard(app, wo, active)}</div>
  ${wo.status === 'completed' ? completionCard(app, wo) : ''}
  <div class="grid-2">${commentsCard(app, wo)}${photosCard(app, wo)}</div>
  <div class="grid-2">${wo.type === 'preventive' ? '' : warrantyCard(app, wo, eq)}${card({ title: t('common.history'), icon: 'history', body: auditTimeline(app, repo.all('audit').filter((a) => a.entityId === wo.id).sort(byAtDesc)) })}</div>`;
}

function actionButtons(app, wo) {
  const { t } = app;
  const b = (action, label, ic, primary = false) => html`<button class="btn${primary ? ' btn-primary' : ''}" type="button" data-action="${action}" data-id="${wo.id}">${icon(ic, 16)}${label}</button>`;
  const out = [];
  if (isActive(wo) && app.can('cancelWO')) out.push(b('cancel', t('wo.actions.cancel'), 'ban'));
  if (isActive(wo) && app.can('assignWO')) out.push(b('assign', wo.assigneeId ? t('wo.actions.reassign') : t('wo.actions.assign'), 'user-check', wo.status === 'open'));
  if (wo.status === 'assigned') out.push(b('start', t('wo.actions.start'), 'play', true));
  if (wo.status === 'on_hold') out.push(b('start', t('wo.actions.resume'), 'play', true));
  if (wo.status === 'in_progress') { out.push(b('hold', t('wo.actions.hold'), 'pause')); out.push(b('complete', t('wo.actions.complete'), 'check', true)); }
  return out;
}

function stepper(app, wo) {
  const { t } = app;
  const idx = wo.status === 'on_hold' ? 2 : STEPS.indexOf(wo.status);
  const cls = (i) => (wo.status === 'completed' || i < idx ? 'done' : i === idx ? 'current' : '');
  return html`<ol class="stepper" aria-label="${t('wo.steps')}">${STEPS.map((s, i) => html`<li class="${cls(i)}" ${i === idx ? raw('aria-current="step"') : ''}>${t(`wo.status.${s}`)}</li>`)}</ol>
  ${wo.status === 'on_hold' ? html`<p class="warn-note">${icon('pause', 14)}${t('wo.holdReason')}: ${wo.holdReason}</p>` : ''}
  ${wo.status === 'cancelled' ? html`<p class="warn-note">${icon('ban', 14)}${t('wo.cancelReason')}: ${wo.cancelReason}</p>` : ''}`;
}

function detailsCard(app, wo, pos, site, eq) {
  const { t, i18n, repo } = app;
  const m = eq && repo.get('models', eq.modelId);
  return card({ title: t('wo.details'), icon: 'file-text', body: html`<dl class="dl">
    <dt>${t('common.position')}</dt><dd><a class="mono" href="${hrefFor(pos)}">${pos.code}</a> · ${pos.name}</dd>
    <dt>${t('common.site')}</dt><dd><a href="#/sites/${site.id}">${site.code} · ${site.name}</a></dd>
    <dt>${t('profile.unit')}</dt><dd>${eq ? html`<a class="mono" href="#/units/${eq.id}">${eq.serial}</a> · ${m.manufacturer} ${m.model}` : '—'}</dd>
    <dt>${t('wo.type')}</dt><dd>${t(`wo.types.${wo.type}`)}${origin(app, wo)}</dd>
    <dt>${t('wo.description')}</dt><dd>${wo.description || '—'}</dd>
    <dt>${t('wo.reportedBy')}</dt><dd>${userName(app, wo.reportedBy)} · ${i18n.dateTime(wo.reportedAt)}</dd>
    <dt>${t('wo.assignee')}</dt><dd>${wo.assigneeId ? userName(app, wo.assigneeId) : html`<span class="muted">${t('wo.unassigned')}</span>`}</dd>
    <dt>${t('wo.due')}</dt><dd>${i18n.date(wo.dueDate)}</dd>
    <dt>${t('wo.priority')}</dt><dd>${priorityBadge(app, wo.priority)} <span class="muted small">${t('wo.suggested', { priority: t(`priority.${wo.suggestedPriority}`) })}</span>${wo.priorityOverrideReason ? html`<br><span class="muted small">“${wo.priorityOverrideReason}”</span>` : ''}</dd>
    ${wo.type === 'preventive' ? '' : html`<dt>${t('wo.estLoss')}</dt><dd class="mono">${i18n.num(wo.estLostKWh)} kWh · ${i18n.money(wo.estLostValue)}</dd>`}</dl>` });
}

// Where a WO came from: its PM schedule or the inspection that failed.
function origin(app, wo) {
  const { repo, t } = app;
  const occ = wo.pmOccurrenceId && repo.get('pmOccurrences', wo.pmOccurrenceId);
  if (occ) return html` · <a href="#/maintenance?tab=schedules">${repo.get('pmTemplates', occ.templateId)?.name || t('nav.pm')}</a>`;
  const ins = wo.inspectionId && repo.get('inspections', wo.inspectionId);
  return ins ? html` · <a class="mono" href="#/inspections/${ins.id}">${ins.number}</a>` : '';
}

const workCard = (app, wo, active) => (wo.type === 'preventive' ? tasksCard(app, wo, active) : diagnosisCard(app, wo, active));

function tasksCard(app, wo, active) {
  const { t } = app;
  const tasks = wo.tasks || [];
  const done = tasks.filter((x) => x.done).length;
  return card({ title: t('wo.tasks'), icon: 'list-checks', actions: pill(`${done}/${tasks.length}`, done === tasks.length ? 'ok' : 'neutral'), body: html`
    <ul class="checklist">${tasks.map((x) => html`<li><label><input type="checkbox" id="task-${x.id}" data-change="task" data-id="${wo.id}" data-task="${x.id}" ${x.done ? 'checked' : ''} ${active ? '' : 'disabled'}>${x.text}</label></li>`)}</ul>
    <form class="stack" data-submit="findings" data-id="${wo.id}" style="margin-top:var(--sp-4)"><div class="field"><label for="dg-findings">${t('wo.observations')}</label><textarea class="input" id="dg-findings" name="findings" rows="2" ${active ? '' : 'disabled'}>${wo.findings}</textarea></div>
    ${active ? html`<div><button class="btn btn-sm" type="submit">${t('wo.saveObservations')}</button></div>` : ''}</form>` });
}

function permitCard(app, wo, active) {
  const { t } = app;
  return card({ title: t('wo.permit'), icon: 'shield-check', actions: permitComplete(wo) ? pill(t('wo.permitDone'), 'ok') : '', body: html`<p class="muted small">${t('wo.permitHelp')}</p>
    <ul class="checklist">${PERMIT_ITEMS.map((k) => html`<li><label><input type="checkbox" id="permit-${k}" data-change="permit" data-id="${wo.id}" data-item="${k}" ${wo.permit?.[k] ? 'checked' : ''} ${active ? '' : 'disabled'}>${t(`permit.${k}`)}</label></li>`)}</ul>` });
}

function diagnosisCard(app, wo, active) {
  const { t, repo } = app;
  const lang = app.i18n.lang;
  const codes = (kind) => repo.where('failureCodes', (c) => c.kind === kind).sort((a, b) => a.code.localeCompare(b.code));
  const sel = (name, kind, label) => html`<div class="field"><label for="dg-${name}">${label}</label><select class="select" id="dg-${name}" name="${name}" ${active ? '' : 'disabled'}><option value="">${t('common.choose')}</option>${codes(kind).map((c) =>
    html`<option value="${c.id}" ${wo[name] === c.id ? 'selected' : ''}>${c.code} · ${c.label[lang] || c.label.en}</option>`)}</select></div>`;
  return card({ title: t('wo.diagnosis'), icon: 'clipboard-check', body: html`<form class="stack" data-submit="diagnosis" data-id="${wo.id}">
    ${sel('problemCode', 'problem', t('wo.problem'))}${sel('causeCode', 'cause', t('wo.cause'))}${sel('remedyCode', 'remedy', t('wo.remedy'))}
    <div class="field"><label for="dg-findings">${t('wo.findings')}</label><textarea class="input" id="dg-findings" name="findings" rows="3" ${active ? '' : 'disabled'}>${wo.findings}</textarea></div>
    ${active ? html`<div><button class="btn btn-primary" type="submit">${t('wo.saveDiagnosis')}</button></div>` : ''}</form>` });
}

function costsCard(app, wo, active) {
  const { t, i18n, repo } = app;
  const lines = costLinesOf(repo, wo.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const sum = woCost(repo, wo.id);
  const desc = (l) => {
    if (l.kind === 'labour') return `${userName(app, l.userId)} · ${i18n.num(l.hours)} ${t('common.hoursShort')}${l.note ? ` · ${l.note}` : ''}`;
    if (l.kind === 'part') return `${l.quantity} × ${l.note}`;
    if (l.kind === 'external') return `${l.note}${l.vendor ? ` · ${l.vendor}` : ''}`;
    return l.note;
  };
  const btn = (a, ic, label) => html`<button class="btn btn-sm" type="button" data-action="${a}" data-id="${wo.id}">${icon(ic, 14)}${label}</button>`;
  const table = lines.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.date')}</th><th>${t('common.type')}</th><th>${t('common.description')}</th><th class="num">${t('common.amount')}</th></tr></thead>
      <tbody>${lines.map((l) => html`<tr><td>${i18n.date(l.date)}</td><td>${t(`wo.kinds.${l.kind}`)}</td><td>${desc(l)}</td><td class="num">${i18n.money(l.amount)}</td></tr>`)}</tbody>
      <tfoot><tr><th colspan="3">${t('common.total')}</th><th class="num" data-role="wo-total">${i18n.money(sum.total)}</th></tr></tfoot></table></div>`
    : html`<div class="empty-state">${t('wo.noCosts')}</div>`;
  return card({ title: t('wo.costs'), icon: 'package', body: html`${table}${active ? html`<div class="btn-row">${btn('addLabour', 'clock', t('wo.addLabour'))}${btn('issuePart', 'package', t('wo.issuePart'))}${btn('addExternal', 'plus', t('wo.addExternal'))}</div>` : ''}` });
}

function completionCard(app, wo) {
  const { t, i18n, repo } = app;
  if (wo.type === 'preventive') {
    return card({ title: t('wo.completion'), icon: 'circle-check', body: html`<p>${wo.completionNote}</p><dl class="dl"><dt>${t('wo.tasks')}</dt><dd>${(wo.tasks || []).filter((x) => x.done).length}/${(wo.tasks || []).length}</dd>${wo.findings ? html`<dt>${t('wo.observations')}</dt><dd>${wo.findings}</dd>` : ''}</dl>
      <p class="muted small">${t('wo.completedBy', { date: i18n.dateTime(wo.completedAt), name: userName(app, wo.assigneeId) })}</p>` });
  }
  return card({ title: t('wo.completion'), icon: 'circle-check', body: html`<p>${wo.completionNote}</p>
    <dl class="dl"><dt>${t('wo.problem')}</dt><dd>${codeLabel(repo, wo.problemCode, i18n.lang)}</dd><dt>${t('wo.cause')}</dt><dd>${codeLabel(repo, wo.causeCode, i18n.lang)}</dd><dt>${t('wo.remedy')}</dt><dd>${codeLabel(repo, wo.remedyCode, i18n.lang)}</dd><dt>${t('wo.findings')}</dt><dd>${wo.findings}</dd></dl>
    <p class="muted small">${t('wo.completedBy', { date: i18n.dateTime(wo.completedAt), name: userName(app, wo.assigneeId) })}</p>` });
}

function warrantyCard(app, wo, eq) {
  const { t, i18n, repo } = app;
  const claim = repo.where('warrantyClaims', (c) => c.workOrderId === wo.id)[0];
  const inWarranty = eq && eq.warrantyEnd >= app.clock.todayIso();
  if (!claim && !inWarranty) return '';
  if (!claim) {
    return card({ title: t('warranty.title'), icon: 'shield-check', body: html`<p>${t('warranty.eligibleHint', { date: i18n.date(eq.warrantyEnd) })}</p><button class="btn" type="button" data-action="warrantyCreate" data-id="${wo.id}">${t('warranty.open')}</button>` });
  }
  const next = CLAIM_FLOW[claim.status] || [];
  const tone = claim.status === 'credited' ? 'ok' : claim.status === 'rejected' ? 'danger' : 'info';
  return card({ title: t('warranty.title'), icon: 'shield-check', actions: pill(t(`warranty.status.${claim.status}`), tone), body: html`<dl class="dl">
      <dt>${t('common.manufacturer')}</dt><dd>${claim.manufacturer}</dd><dt>${t('warranty.rma')}</dt><dd class="mono">${claim.rmaNumber || '—'}</dd>
      ${claim.creditedAmount ? html`<dt>${t('warranty.credited')}</dt><dd class="mono">${i18n.money(claim.creditedAmount)}</dd>` : ''}</dl>
    <ol class="timeline compact" style="margin-top:var(--sp-4)">${[...claim.history].reverse().map((h) => html`<li><div><div>${t(`warranty.status.${h.status}`)}</div><div class="when">${i18n.dateTime(h.at)} · ${userName(app, h.by)}</div></div></li>`)}</ol>
    ${next.length ? html`<div class="btn-row">${next.map((to) => html`<button class="btn btn-sm" type="button" data-action="warrantyAdvance" data-id="${claim.id}" data-to="${to}">${t(`warranty.advance.${to}`)}</button>`)}</div>` : ''}` });
}

function photosCard(app, wo) {
  const { t, repo } = app;
  const docs = repo.where('documents', (d) => d.ownerType === 'workOrder' && d.ownerId === wo.id && d.kind === 'photo');
  return card({ title: t('wo.photos'), icon: 'image', body: html`${docs.length ? html`<div class="thumbs">${docs.map((d) => html`<img src="${d.dataUrl}" alt="${d.name}" loading="lazy">`)}</div>` : html`<p class="muted">${t('wo.noPhotos')}</p>`}
    ${app.can('woAttachments') ? html`<label class="btn btn-sm file-btn">${icon('camera', 14)}${t('wo.addPhoto')}<input type="file" accept="image/*" capture="environment" data-change="photo" data-id="${wo.id}" hidden></label>` : ''}` });
}

function commentsCard(app, wo) {
  const { t, i18n } = app;
  const list = [...(wo.comments || [])].reverse();
  return card({ title: t('wo.comments'), icon: 'message-square', body: html`<form class="comment-form" data-submit="comment" data-id="${wo.id}">
      <label class="sr-only" for="cmt-text">${t('wo.addComment')}</label><textarea class="input" id="cmt-text" name="text" rows="2" placeholder="${t('wo.commentPlaceholder')}"></textarea>
      <div><button class="btn btn-sm btn-primary" type="submit">${t('wo.addComment')}</button></div></form>
    ${list.length ? html`<ul class="comments">${list.map((c) => html`<li><div class="who">${userName(app, c.userId)}<span class="when">${i18n.dateTime(c.at)}</span></div><div>${c.text}</div></li>`)}</ul>` : html`<p class="muted">${t('wo.noComments')}</p>`}` });
}

const get = (app, el) => app.repo.get('workOrders', el.dataset.id);

export const actions = {
  async assign(app, el) {
    const { t, repo } = app;
    const wo = get(app, el);
    const v = await app.form({ title: t('wo.assignTitle'), fields: [{ name: 'assigneeId', label: t('wo.assignee'), type: 'select', required: true, placeholder: t('common.choose'), value: wo.assigneeId || '',
      options: repo.where('users', (u) => u.active).map((u) => ({ value: u.id, label: `${u.name} · ${t(`role.${u.role}`)}` })) }] });
    if (v && app.run('wo.assign', { woId: wo.id, assigneeId: v.assigneeId }).ok) app.toast(t('wo.saved'));
  },
  start(app, el) {
    if (app.run('wo.transition', { woId: el.dataset.id, to: 'in_progress' }).ok) app.toast(app.t('wo.saved'));
  },
  async hold(app, el) {
    const v = await app.form({ title: app.t('wo.holdTitle'), fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v) app.run('wo.transition', { woId: el.dataset.id, to: 'on_hold', reason: v.reason });
  },
  async cancel(app, el) {
    const v = await app.form({ title: app.t('wo.cancelTitle'), danger: true, submitLabel: app.t('wo.actions.cancel'), fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v) app.run('wo.transition', { woId: el.dataset.id, to: 'cancelled', reason: v.reason });
  },
  async complete(app, el) {
    const { t, repo } = app;
    const wo = get(app, el);
    const eq = wo.equipmentId && repo.get('equipment', wo.equipmentId);
    const fields = [{ name: 'completionNote', label: t('wo.completionNote'), type: 'textarea', required: true, help: t('wo.completionHelp') }];
    if (eq && eq.status !== 'operational') fields.push({ name: 'restore', label: t('wo.restore'), type: 'select', value: 'yes', options: [{ value: 'yes', label: t('common.yes') }, { value: 'no', label: t('common.no') }] });
    const v = await app.form({ title: t('wo.completeTitle'), fields, submitLabel: t('wo.actions.complete') });
    if (!v) return;
    const r = app.run('wo.transition', { woId: wo.id, to: 'completed', completionNote: v.completionNote, restoreOperational: v.restore === 'yes' });
    if (!r.ok) return;
    app.toast(t('wo.saved'));
    if (r.result?.warrantyEligible && await app.confirm({ title: t('warranty.title'), body: t('warranty.askOpen'), confirmLabel: t('warranty.open') })) {
      if (app.run('warranty.create', { woId: wo.id }).ok) app.toast(t('warranty.created'));
    }
  },
  permit(app, el) { app.run('wo.permit', { woId: el.dataset.id, item: el.dataset.item, done: el.checked }); },
  task(app, el) { app.run('wo.task', { woId: el.dataset.id, taskId: el.dataset.task, done: el.checked }); },
  findings(app, form) { if (app.run('wo.update', { woId: form.dataset.id, changes: { findings: new FormData(form).get('findings') } }).ok) app.toast(app.t('wo.saved')); },
  diagnosis(app, form) {
    const fd = new FormData(form);
    const changes = { problemCode: fd.get('problemCode'), causeCode: fd.get('causeCode'), remedyCode: fd.get('remedyCode'), findings: fd.get('findings') };
    if (app.run('wo.update', { woId: form.dataset.id, changes }).ok) app.toast(app.t('wo.saved'));
  },
  async addLabour(app, el) {
    const { t, repo } = app;
    const v = await app.form({ title: t('wo.addLabour'), fields: [
      { name: 'userId', label: t('wo.technician'), type: 'select', required: true, value: app.user.id, options: repo.where('users', (u) => u.active).map((u) => ({ value: u.id, label: u.name })) },
      { name: 'hours', label: t('wo.hours'), type: 'number', required: true, value: '1' },
      { name: 'date', label: t('common.date'), type: 'date', required: true, value: app.clock.todayIso() },
      { name: 'note', label: t('wo.labourNote'), type: 'text' },
    ] });
    if (v && app.run('wo.addLabour', { woId: el.dataset.id, userId: v.userId, hours: Number(v.hours), date: v.date, note: v.note }).ok) app.toast(t('wo.saved'));
  },
  async issuePart(app, el) {
    const { t, repo } = app;
    const parts = repo.all('parts').sort((a, b) => a.name.localeCompare(b.name));
    const v = await app.form({ title: t('wo.issuePart'), fields: [
      { name: 'partId', label: t('wo.part'), type: 'select', required: true, placeholder: t('common.choose'), options: parts.map((p) => ({ value: p.id, label: `${p.partNumber} · ${p.name} (${t('wo.onHand', { qty: partQty(repo, p.id) })})` })) },
      { name: 'qty', label: t('common.quantity'), type: 'number', required: true, value: '1' },
    ] });
    if (!v) return;
    const r = app.run('wo.issuePart', { woId: el.dataset.id, partId: v.partId, qty: Number(v.qty) });
    if (r.ok) app.toast(r.result.lowStock ? t('wo.lowStock', { part: repo.get('parts', v.partId).name, qty: r.result.qtyAfter }) : t('wo.saved'));
  },
  async addExternal(app, el) {
    const { t } = app;
    const v = await app.form({ title: t('wo.addExternal'), fields: [
      { name: 'description', label: t('common.description'), type: 'text', required: true },
      { name: 'vendor', label: t('common.vendor'), type: 'text' },
      { name: 'amount', label: `${t('common.amount')} (MKD)`, type: 'number', required: true },
    ] });
    if (v && app.run('wo.addExternal', { woId: el.dataset.id, description: v.description, vendor: v.vendor, amount: Number(v.amount) }).ok) app.toast(t('wo.saved'));
  },
  comment(app, form) {
    const text = new FormData(form).get('text');
    app.run('wo.comment', { woId: form.dataset.id, text });
  },
  async photo(app, el) {
    const file = el.files?.[0];
    if (!file) return;
    try {
      const ph = await readImage(file);
      if (app.run('wo.attach', { woId: el.dataset.id, name: ph.name, dataUrl: ph.dataUrl }).ok) app.toast(app.t('wo.saved'));
    } catch { app.toast(app.t('err.invalid_file'), 'err'); }
  },
  warrantyCreate(app, el) { if (app.run('warranty.create', { woId: el.dataset.id }).ok) app.toast(app.t('warranty.created')); },
  async warrantyAdvance(app, el) {
    const { t } = app;
    const to = el.dataset.to;
    let extra = {};
    if (to === 'approved') {
      const v = await app.form({ title: t('warranty.advance.approved'), fields: [{ name: 'rmaNumber', label: t('warranty.rma'), required: true }] });
      if (!v) return;
      extra = v;
    }
    if (to === 'credited') {
      const v = await app.form({ title: t('warranty.advance.credited'), fields: [{ name: 'creditedAmount', label: t('warranty.credited'), type: 'number', required: true }] });
      if (!v) return;
      extra = { creditedAmount: Number(v.creditedAmount) };
    }
    if (app.run('warranty.advance', { claimId: el.dataset.id, to, ...extra }).ok) app.toast(t('wo.saved'));
  },
};
