import { html, raw } from '../html.js';
import { lossAt } from '../../domain/energyLoss.js';
import { lossRow, lossText } from '../lossUi.js';
import { pendingFor } from '../offline.js';
import { contactsCard } from './contacts.js';
import { pdfButton } from '../reportPdf.js';
import { documentsPanel } from './documents.js';
import { timerButton, timerActions, stopTimer } from '../woTimer.js';
import { docsOf } from '../../domain/documents.js';
import { person } from '../components/person.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { woStatusBadge, priorityBadge } from '../components/woBadges.js';
import { pill } from '../components/badge.js';
import { auditText, notFound, userName, hrefFor } from './common.js';
import { statusBadge } from '../components/badge.js';
import { warrantyState } from '../../domain/lifecycle.js';
import { PERMIT_ITEMS, isActive, isOverdue, needsPermit, permitComplete, woCost, costLinesOf, faultCategory, issuedTo, reservedQty } from '../../domain/workorders.js';
import { codeLabel } from '../../domain/taxonomy.js';
import { partQty, isCompatible, isUniversal, activeWarehouses, defaultIssueWarehouse, netIssued, centralWarehouse } from '../../domain/inventory.js';
import { CLAIM_FLOW } from '../../domain/actions/warranty.js';
import { readImage } from '../photo.js';
import { replaceDialog } from './equipmentActions.js';

const STEPS = ['open', 'assigned', 'accepted', 'in_progress', 'completed', 'closed'];

export const title = (app, { id }) => app.repo.get('workOrders', id)?.number || app.t('notfound.title');

// Fleetio pattern (V2.9): header strip, main column + sidebar, activity feed at the bottom.
export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const wo = repo.get('workOrders', id);
  if (!wo) return notFound(app);
  const pos = repo.get('positions', wo.positionId);
  const site = repo.get('positions', wo.siteId);
  const eq = wo.equipmentId ? repo.get('equipment', wo.equipmentId) : null;
  const active = isActive(wo);
  const cat = faultCategory(repo, wo);
  const permitNeeded = needsPermit(wo, app.settings());
  const head = html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/work-orders">${t('nav.workOrders')}</a>${icon('chevron-right', 12)}<span aria-current="page">${wo.number}</span></nav>
  <header class="page-head wo-head">
    <div class="wo-head-main"><h1>${wo.title}</h1>
      <div class="sub wo-head-meta"><span class="wo-head-num mono">${wo.number}</span>${woStatusBadge(app, wo.status)}${priorityBadge(app, wo.priority)}${isOverdue(wo, app.clock.todayIso()) ? pill(t('wo.overdue'), 'danger') : ''}${person(app, wo.assigneeId)}
        ${cat ? pill(t(`wo.categories.${cat}`), 'neutral') : ''}${(wo.reworkCount || 0) > 0 ? pill(t('wo.reworkN', { n: wo.reworkCount }), 'warn') : ''}${pendingFor(wo.id) ? pill(t('net.woPending'), 'warn') : ''}
        <span class="wo-head-asset">${icon('map-pin', 14)}<a class="mono" href="${hrefFor(pos)}">${pos.code}</a>${eq ? html` · <a class="mono" href="#/units/${eq.id}">${eq.assetCode || eq.serial}</a>` : ''}</span>
        <span class="muted small">${t('wo.due')}: ${i18n.date(wo.dueDate)}</span></div></div>
    <div class="page-actions">${actionButtons(app, wo)}${pdfButton(app, 'workOrder', wo.id, icon)}</div></header>`;
  const main = html`${eqStrip(app, wo, eq)}${banner(app, wo)}${stepper(app, wo)}
    ${descriptionCard(app, wo)}
    ${permitNeeded ? permitCard(app, wo, active) : ''}${workCard(app, wo, active)}
    ${partsCard(app, wo, active)}${costsCard(app, wo, active)}
    ${['completed', 'closed'].includes(wo.status) ? completionCard(app, wo) : ''}${wo.status === 'closed' ? verificationCard(app, wo) : ''}`;
  const side = html`${planningCard(app, wo)}${assetCard(app, wo, pos, site, eq)}${site ? contactsCard(app, site.id, { limit: 4, compact: true }) : ''}${wo.type === 'preventive' ? '' : warrantyCard(app, wo, eq)}${photosCard(app, wo)}${documentsPanel(app, 'workOrder', wo.id, { exclude: ['photo'] })}`;
  return html`${head}<div class="wo-layout"><div class="wo-main">${main}</div><aside class="wo-side" aria-label="${t('wo.sidebar')}">${side}</aside></div>${activityCard(app, wo)}${stickyBar(app, wo)}`;
}

// The next step for this user (sticky bar on phones; same rules as the header buttons).
export function primaryAction(app, wo) {
  const { t } = app;
  const s = wo.status, me = app.user.id;
  if (s === 'assigned' && wo.assigneeId === me) return ['accept', t('wo.actions.accept'), 'check'];
  if (s === 'open' && app.can('assignWO')) return ['assign', t('wo.actions.assign'), 'user-check'];
  if (s === 'accepted' && app.can('updateWO')) return ['start', t('wo.actions.start'), 'play'];
  if (['waiting_parts', 'paused'].includes(s) && app.can('updateWO')) return ['start', t('wo.actions.resume'), 'play'];
  if (s === 'in_progress' && app.can('completeWO')) return ['complete', t('wo.actions.complete'), 'check'];
  if (s === 'completed' && app.can('verifyWO') && wo.assigneeId !== me) return ['verify', t('wo.actions.verify'), 'clipboard-check'];
  return null;
}

function stickyBar(app, wo) {
  const p = primaryAction(app, wo);
  const timer = timerButton(app, wo, { cls: 'btn btn-lg' });
  if (!p && !timer) return '';
  return html`<div class="wo-sticky" role="toolbar" aria-label="${app.t('wb.nextStep')}">${timer}${p ? html`<button class="btn btn-primary btn-lg" type="button" data-action="${p[0]}" data-id="${wo.id}">${icon(p[2], 18)}${p[1]}</button>` : ''}</div>`;
}

// Phones: what is being worked on, before scrolling (V2.11).
function eqStrip(app, wo, eq) {
  if (!eq) return '';
  const { t, repo } = app;
  const m = repo.get('models', eq.modelId);
  const w = warrantyState(eq, app.clock.todayIso());
  const docs = docsOf(repo, 'equipment', eq.id).length + (m ? docsOf(repo, 'model', m.id).length : 0);
  return html`<a class="wo-eq-strip" href="#/units/${eq.id}">${icon('cpu', 18)}<span><strong>${m ? `${m.manufacturer} ${m.model}` : ''}</strong><br><span class="mono small">${eq.assetCode || eq.serial}</span></span>
    <span class="wo-eq-badges">${statusBadge(app, eq.status)}${pill(t(`life.warranty.${w}`), w === 'active' ? 'ok' : w === 'expiring' ? 'warn' : 'neutral')}${docs ? pill(t('wb.docsN', { n: docs }), 'info') : ''}</span></a>`;
}

function actionButtons(app, wo) {
  const { t } = app;
  const b = (action, label, ic, primary = false) => html`<button class="btn${primary ? ' btn-primary' : ''}" type="button" data-action="${action}" data-id="${wo.id}">${icon(ic, 16)}${label}</button>`;
  const me = app.user.id;
  const out = [];
  const s = wo.status;
  if (isActive(wo) && app.can('cancelWO')) out.push(b('cancel', t('wo.actions.cancel'), 'ban'));
  if (['open', 'assigned', 'accepted'].includes(s) && app.can('assignWO')) out.push(b('assign', wo.assigneeId ? t('wo.actions.reassign') : t('wo.actions.assign'), 'user-check', s === 'open'));
  if (s === 'assigned' && wo.assigneeId === me) { out.push(b('decline', t('wo.actions.decline'), 'circle-x')); out.push(b('accept', t('wo.actions.accept'), 'check', true)); }
  if (s === 'accepted' && app.can('updateWO')) out.push(b('start', t('wo.actions.start'), 'play', true));
  if (['waiting_parts', 'paused'].includes(s) && app.can('updateWO')) out.push(b('start', t('wo.actions.resume'), 'play', true));
  if (s === 'in_progress' && app.can('updateWO')) { out.push(b('waitParts', t('wo.actions.waitParts'), 'package')); out.push(b('pause', t('wo.actions.pause'), 'pause')); }
  out.push(timerButton(app, wo));
  if (s === 'in_progress' && wo.equipmentId && (app.can('directEquipment') || app.can('createWO'))) out.push(b('replaceFromWo', app.can('directEquipment') ? t('replace.title') : t('wo.actions.requestReplace'), 'arrow-right-left'));
  if (s === 'in_progress' && app.can('completeWO')) out.push(b('complete', t('wo.actions.complete'), 'check', true));
  if (s === 'completed' && app.can('verifyWO') && wo.assigneeId !== me) { out.push(b('rework', t('wo.actions.rework'), 'rotate-ccw')); out.push(b('verify', t('wo.actions.verify'), 'clipboard-check', true)); }
  return out;
}

function banner(app, wo) {
  const { t, repo } = app;
  const note = (ic, text, extra = '') => html`<p class="warn-note">${icon(ic, 14)}<span>${text}${extra}</span></p>`;
  if (wo.status === 'waiting_parts') { const part = wo.waitPartId && repo.get('parts', wo.waitPartId); return note('package', `${t('wo.status.waiting_parts')}: ${wo.waitReason || ''}`, part ? html` · <a href="#/parts/${part.id}">${part.name}</a>` : ''); }
  if (wo.status === 'paused') return note('pause', `${t('wo.status.paused')}: ${wo.waitReason || ''}`);
  if (wo.status === 'waiting_approval') return note('shield-check', t('wo.waitingApproval'), html` · <a href="#/approvals">${t('nav.approvals')}</a>`);
  if (wo.status === 'cancelled') return note('ban', `${t('wo.cancelReason')}: ${wo.cancelReason}`);
  if (wo.status === 'completed') return note('clipboard-check', wo.assigneeId === app.user.id ? t('wo.awaitingVerificationOwn') : t('wo.awaitingVerification'));
  if (wo.status === 'open' && wo.declineReason) return note('circle-x', `${t('wo.declined')}: ${wo.declineReason}`);
  if (wo.status === 'in_progress' && wo.reworkReason && (wo.reworkCount || 0) > 0) return note('rotate-ccw', `${t('wo.reworkReason')}: ${wo.reworkReason}`);
  return '';
}

function stepper(app, wo) {
  const { t } = app;
  const map = { waiting_parts: 'in_progress', waiting_approval: 'in_progress', paused: 'in_progress' };
  const idx = STEPS.indexOf(map[wo.status] || wo.status);
  if (wo.status === 'cancelled') return '';
  const cls = (i) => (wo.status === 'closed' || i < idx ? 'done' : i === idx ? 'current' : '');
  return html`<ol class="stepper" aria-label="${t('wo.steps')}">${STEPS.map((s, i) => html`<li class="${cls(i)}" ${i === idx ? raw('aria-current="step"') : ''}>${t(`wo.status.${s}`)}</li>`)}</ol>`;
}

function descriptionCard(app, wo) {
  const { t, i18n } = app;
  return card({ title: t('wo.description'), icon: 'file-text', body: html`<p class="wo-desc">${wo.description || html`<span class="muted">—</span>`}</p>
    <dl class="dl"><dt>${t('wo.type')}</dt><dd>${t(`wo.types.${wo.type}`)}${origin(app, wo)}</dd>
    <dt>${t('wo.reportedBy')}</dt><dd>${userName(app, wo.reportedBy)} · ${i18n.dateTime(wo.reportedAt)}</dd>
    ${wo.problemCode ? html`<dt>${t('wo.problem')}</dt><dd>${codeLabel(app.repo, wo.problemCode, i18n.lang)}</dd>` : ''}</dl>` });
}

function planningCard(app, wo) {
  const { t, i18n } = app;
  const d = (v, f = 'date') => (v ? i18n[f](v) : html`<span class="muted">—</span>`);
  const edit = isActive(wo) && app.can('assignWO') ? html`<button class="btn btn-sm" type="button" data-action="schedule" data-id="${wo.id}">${icon('calendar', 14)}${t('wo.editDates')}</button>` : '';
  return card({ title: t('wo.planning'), icon: 'calendar', actions: edit, body: html`<dl class="dl">
    <dt>${t('wo.assignee')}</dt><dd>${person(app, wo.assigneeId)}</dd>
    <dt>${t('wo.acceptedAt')}</dt><dd>${d(wo.acceptedAt, 'dateTime')}</dd>
    <dt>${t('wo.plannedStart')}</dt><dd>${d(wo.plannedStart)}</dd>
    <dt>${t('wo.due')}</dt><dd>${d(wo.dueDate)}</dd>
    <dt>${t('wo.startedAt')}</dt><dd>${d(wo.startedAt, 'dateTime')}</dd>
    <dt>${t('wo.completedAt')}</dt><dd>${d(wo.completedAt, 'dateTime')}</dd>
    <dt>${t('wo.closedAt')}</dt><dd>${d(wo.closedAt, 'dateTime')}</dd>
    <dt>${t('wo.priority')}</dt><dd>${priorityBadge(app, wo.priority)} <span class="muted small">${t('wo.suggested', { priority: t(`priority.${wo.suggestedPriority}`) })}</span>${wo.priorityOverrideReason ? html`<br><span class="muted small">“${wo.priorityOverrideReason}”</span>` : ''}</dd>
    ${wo.type === 'preventive' ? '' : html`<dt>${t('wo.estLoss')}</dt><dd class="mono small">${lossText(app, { kwh: wo.estLostKWh, value: wo.estLostValue })}</dd>${lossRow(app, lossAt(app.repo, app.settings(), wo.positionId, { from: wo.reportedAt, to: wo.completedAt || wo.closedAt, nowIso: app.clock.nowIso() }))}`}</dl>` });
}

function assetCard(app, wo, pos, site, eq) {
  const { t, i18n, repo } = app;
  const m = eq && repo.get('models', eq.modelId);
  const w = eq ? warrantyState(eq, app.clock.todayIso()) : null;
  return card({ title: t('wo.asset'), icon: 'cpu', body: html`<dl class="dl">
    <dt>${t('common.position')}</dt><dd><a class="mono" href="${hrefFor(pos)}">${pos.code}</a><br><span class="muted small">${pos.name}</span></dd>
    <dt>${t('common.site')}</dt><dd><a href="#/sites/${site.id}">${site.code} · ${site.name}</a></dd>
    ${eq ? html`<dt>${t('qr.assetId')}</dt><dd><a class="mono" href="#/units/${eq.id}">${eq.assetCode || eq.serial}</a> ${statusBadge(app, eq.status)}</dd>
    <dt>${t('common.model')}</dt><dd>${m ? `${m.manufacturer} ${m.model}` : '—'}</dd><dt>${t('common.serial')}</dt><dd class="mono small">${eq.serial}</dd>
    <dt>${t('wo.warranty')}</dt><dd>${eq.warrantyEnd ? i18n.date(eq.warrantyEnd) : '—'} ${w ? pill(t(`life.warranty.${w}`), w === 'active' ? 'ok' : w === 'expiring' ? 'warn' : 'neutral') : ''}</dd>` : html`<dt>${t('profile.unit')}</dt><dd class="muted">—</dd>`}</dl>
    ${eq ? unitHistory(app, wo, eq) : ''}` });
}

// Last 3 other WOs on this unit and its documents (V2.11).
function unitHistory(app, wo, eq) {
  const { t, repo, i18n } = app;
  const prev = repo.where('workOrders', (w) => w.equipmentId === eq.id && w.id !== wo.id).sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)).slice(0, 3);
  const docs = docsOf(repo, 'equipment', eq.id).length;
  return html`<h3 class="sub-h">${t('wb.unitHistory')}</h3>${prev.length ? html`<ul class="mini-list">${prev.map((w) => html`<li><a class="mono" href="#/work-orders/${w.id}">${w.number}</a><span class="muted small">${w.title}</span><span class="small nowrap">${i18n.date(w.reportedAt)}</span></li>`)}</ul>` : html`<p class="muted small">${t('wb.noHistory')}</p>`}
    <a class="small" href="#/units/${eq.id}?tab=documents">${icon('file-text', 14)} ${t('wb.unitDocs', { n: docs })}</a>`;
}

function partsCard(app, wo, active) {
  const { t, repo, i18n } = app;
  const req = wo.requiredParts || [];
  if (!req.length && !active) return '';
  const rows = req.map((r) => {
    const part = repo.get('parts', r.partId);
    const issued = issuedTo(repo, wo.id, r.partId);
    const onHand = partQty(repo, r.partId);
    const avail = onHand - reservedQty(repo, r.partId, wo.id);
    const left = Math.max(0, r.qty - issued);
    const tone = !left ? 'ok' : avail >= left ? 'info' : 'danger';
    const label = !left ? t('wo.parts.issuedAll') : avail >= left ? t('wo.parts.ready') : t('wo.parts.short', { n: left - Math.max(0, avail) });
    return html`<tr><td><a href="#/parts/${part.id}">${part.name}</a><br><span class="muted small mono">${part.partNumber}</span></td><td class="num">${i18n.num(r.qty)}</td><td class="num">${i18n.num(issued)}</td><td class="num">${i18n.num(Math.max(0, avail))}</td><td>${pill(label, tone)}</td>
      <td class="nowrap">${active && left && avail > 0 ? html`<button class="btn btn-sm" type="button" data-action="issueRequired" data-id="${wo.id}" data-part="${r.partId}" data-qty="${Math.min(left, avail)}">${t('wo.parts.issue')}</button>` : ''}
      ${active && !issued ? html`<button class="btn btn-sm btn-ghost" type="button" data-action="removeRequired" data-id="${wo.id}" data-part="${r.partId}" aria-label="${t('wo.parts.remove')} ${part.name}">${icon('trash', 14)}</button>` : ''}</td></tr>`;
  });
  const table = req.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('wo.part')}</th><th class="num">${t('wo.parts.required')}</th><th class="num">${t('wo.parts.issued')}</th><th class="num">${t('wo.parts.available')}</th><th>${t('common.status')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
    : html`<p class="muted">${t('wo.parts.none')}</p>`;
  return card({ title: t('wo.parts.title'), icon: 'package', actions: active && app.can('updateWO') ? html`<button class="btn btn-sm" type="button" data-action="addRequired" data-id="${wo.id}">${icon('plus', 14)}${t('wo.parts.add')}</button>` : '', body: html`${table}<p class="muted small">${t('wo.parts.help')}</p>` });
}

function verificationCard(app, wo) {
  const { t, i18n } = app;
  return card({ title: t('wo.verification'), icon: 'clipboard-check', body: html`<dl class="dl"><dt>${t('wo.verifiedBy')}</dt><dd>${userName(app, wo.verifiedBy)} · ${i18n.dateTime(wo.verifiedAt)}</dd>
    ${wo.verificationNote ? html`<dt>${t('common.note')}</dt><dd>${wo.verificationNote}</dd>` : ''}${wo.reworkCount ? html`<dt>${t('wo.reworks')}</dt><dd>${i18n.num(wo.reworkCount)}</dd>` : ''}</dl>` });
}

// Comments and audit merged, newest first.
function activityCard(app, wo) {
  const { t, i18n, repo } = app;
  const items = [
    ...(wo.comments || []).map((c) => ({ at: c.at, kind: 'comment', who: c.userId, body: html`<div class="feed-text">${c.text}</div>` })),
    ...repo.all('audit').filter((a) => a.entityId === wo.id && a.action !== 'wo.comment').map((a) => ({ at: a.at, kind: 'event', who: a.actorId, body: html`<div>${auditText(app, a)}${a.reason ? html` · <span class="muted">“${a.reason}”</span>` : ''}</div>` })),
  ].sort((x, y) => String(y.at).localeCompare(String(x.at)));
  return card({ title: t('wo.activity'), icon: 'history', body: html`<form class="comment-form" data-submit="comment" data-id="${wo.id}">
      <label class="sr-only" for="cmt-text">${t('wo.addComment')}</label><textarea class="input" id="cmt-text" name="text" rows="2" placeholder="${t('wo.commentPlaceholder')}"></textarea>
      <div><button class="btn btn-sm btn-primary" type="submit">${t('wo.addComment')}</button></div></form>
    <ol class="feed">${items.map((x) => html`<li class="feed-${x.kind}"><span class="feed-icon">${icon(x.kind === 'comment' ? 'message-square' : 'activity', 14)}</span><div><div class="feed-who">${userName(app, x.who)} <span class="when">${i18n.dateTime(x.at)}</span></div>${x.body}</div></li>`)}</ol>` });
}

// Where a WO came from: its PM schedule or the inspection that failed.
function origin(app, wo) {
  const { repo, t } = app;
  const occ = wo.pmOccurrenceId && repo.get('pmOccurrences', wo.pmOccurrenceId);
  if (occ) return html` · <a href="#/maintenance/plans/${occ.templateId}">${repo.get('pmTemplates', occ.templateId)?.name || t('nav.pm')}</a>`;
  const ins = wo.inspectionId && repo.get('inspections', wo.inspectionId);
  return ins ? html` · <a class="mono" href="#/inspections/${ins.id}">${ins.number}</a>` : '';
}

const workCard = (app, wo, active) => (wo.type === 'preventive' ? tasksCard(app, wo, active)
  : wo.tasks?.length ? html`${tasksCard(app, wo, active)}${diagnosisCard(app, wo, active)}` : diagnosisCard(app, wo, active));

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
  return card({ title: t('wo.costs'), icon: 'package', body: html`${table}${active ? html`<div class="btn-row">${btn('addLabour', 'clock', t('wo.addLabour'))}${btn('issuePart', 'package', t('wo.issuePart'))}${lines.some((l) => l.kind === 'part' && l.quantity > 0) ? btn('returnPart', 'rotate-ccw', t('wh.return')) : ''}${btn('addExternal', 'plus', t('wo.addExternal'))}</div>` : ''}` });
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

const get = (app, el) => app.repo.get('workOrders', el.dataset.id);

// Parts for a WO: compatible with its unit's model first (marked), universal next, the rest last.
function partOptions(app, wo, label) {
  const { repo, t } = app;
  const modelId = wo.equipmentId ? repo.get('equipment', wo.equipmentId)?.modelId : null;
  const rank = (p) => (!isUniversal(p) && isCompatible(p, modelId) ? 0 : isUniversal(p) ? 1 : 2);
  return repo.all('parts').sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
    .map((p) => ({ value: p.id, label: `${rank(p) === 0 ? `✓ ${t('wh.compatibleShort')} · ` : rank(p) === 2 && modelId ? `⚠ ` : ''}${p.partNumber} · ${p.name} (${label(p)})` }));
}

export const actions = {
  ...timerActions,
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
  replaceFromWo(app, el) { replaceDialog(app, get(app, el).positionId); },
  accept(app, el) { if (app.run('wo.accept', { woId: el.dataset.id }).ok) app.toast(app.t('wo.acceptedToast')); },
  async decline(app, el) {
    const v = await app.form({ title: app.t('wo.declineTitle'), danger: true, submitLabel: app.t('wo.actions.decline'), fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v && app.run('wo.decline', { woId: el.dataset.id, reason: v.reason }).ok) app.toast(app.t('wo.saved'));
  },
  async pause(app, el) {
    const v = await app.form({ title: app.t('wo.pauseTitle'), body: html`<p class="muted small">${app.t('wo.pauseHelp')}</p>`, fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v) app.run('wo.transition', { woId: el.dataset.id, to: 'paused', reason: v.reason });
  },
  async waitParts(app, el) {
    const { t, repo } = app;
    const wo = get(app, el);
    const req = (wo.requiredParts || []).map((r) => repo.get('parts', r.partId)).filter(Boolean);
    const parts = req.length ? req : repo.all('parts').sort((a, b) => a.name.localeCompare(b.name));
    const v = await app.form({ title: t('wo.waitPartsTitle'), fields: [
      { name: 'partId', label: t('wo.part'), type: 'select', placeholder: t('common.choose'), options: parts.map((p) => ({ value: p.id, label: `${p.partNumber} · ${p.name} (${t('wo.onHand', { qty: partQty(repo, p.id) })})` })) },
      { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
    ] });
    if (v) app.run('wo.transition', { woId: wo.id, to: 'waiting_parts', reason: v.reason, partId: v.partId || null });
  },
  async verify(app, el) {
    const v = await app.form({ title: app.t('wo.verifyTitle'), body: html`<p class="muted small">${app.t('wo.verifyHelp')}</p>`, submitLabel: app.t('wo.actions.verify'), fields: [{ name: 'note', label: app.t('common.note'), type: 'textarea' }] });
    if (v && app.run('wo.verify', { woId: el.dataset.id, note: v.note }).ok) app.toast(app.t('wo.closedToast'));
  },
  async rework(app, el) {
    const v = await app.form({ title: app.t('wo.reworkTitle'), danger: true, submitLabel: app.t('wo.actions.rework'), fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v && app.run('wo.reject', { woId: el.dataset.id, reason: v.reason }).ok) app.toast(app.t('wo.saved'));
  },
  async schedule(app, el) {
    const { t } = app;
    const wo = get(app, el);
    const v = await app.form({ title: t('wo.editDates'), fields: [
      { name: 'plannedStart', label: t('wo.plannedStart'), type: 'date', value: wo.plannedStart || '' },
      { name: 'dueDate', label: t('wo.due'), type: 'date', required: true, value: wo.dueDate },
      { name: 'reason', label: t('wo.dueReason'), type: 'text', help: t('wo.dueReasonHelp') },
    ] });
    if (v && app.run('wo.schedule', { woId: wo.id, plannedStart: v.plannedStart || null, dueDate: v.dueDate, reason: v.reason }).ok) app.toast(t('wo.saved'));
  },
  async addRequired(app, el) {
    const { t, repo } = app;
    const wo = get(app, el);
    const v = await app.form({ title: t('wo.parts.add'), fields: [
      { name: 'partId', label: t('wo.part'), type: 'select', required: true, placeholder: t('common.choose'), options: partOptions(app, wo, (p) => t('wo.parts.availableN', { n: partQty(repo, p.id) - reservedQty(repo, p.id, wo.id) })) },
      { name: 'qty', label: t('common.quantity'), type: 'number', required: true, value: '1' },
    ] });
    if (!v) return;
    const list = (wo.requiredParts || []).map((r) => ({ ...r }));
    const ex = list.find((r) => r.partId === v.partId);
    if (ex) ex.qty += Number(v.qty); else list.push({ partId: v.partId, qty: Number(v.qty) });
    if (app.run('wo.requireParts', { woId: wo.id, parts: list }).ok) app.toast(t('wo.saved'));
  },
  removeRequired(app, el) {
    const wo = get(app, el);
    app.run('wo.requireParts', { woId: wo.id, parts: (wo.requiredParts || []).filter((r) => r.partId !== el.dataset.part) });
  },
  issueRequired(app, el) { return actions.issuePart(app, el, { partId: el.dataset.part, qty: Number(el.dataset.qty) }); },
  async cancel(app, el) {
    const v = await app.form({ title: app.t('wo.cancelTitle'), danger: true, submitLabel: app.t('wo.actions.cancel'), fields: [{ name: 'reason', label: app.t('common.reason'), type: 'textarea', required: true }] });
    if (v) app.run('wo.transition', { woId: el.dataset.id, to: 'cancelled', reason: v.reason });
  },
  async complete(app, el) {
    const { t, repo } = app;
    let wo = get(app, el);
    if (wo.timers?.[app.user.id]) {
      app.toast(t('wb.stopFirst'));
      if (!(await stopTimer(app, wo.id))) return;
      wo = repo.get('workOrders', wo.id);
    }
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
  async issuePart(app, el, preset = {}) {
    const { t, repo } = app;
    const wo = get(app, el);
    const v = await app.form({ title: t('wo.issuePart'), body: html`<p class="muted small">${t('wh.issueHelp')}</p>`, fields: [
      { name: 'partId', label: t('wo.part'), type: 'select', required: true, placeholder: t('common.choose'), value: preset.partId || '', options: partOptions(app, wo, (p) => t('wo.onHand', { qty: partQty(repo, p.id) })) },
      { name: 'warehouseId', label: t('wh.warehouse'), type: 'select', required: true, value: preset.partId ? defaultIssueWarehouse(repo, preset.partId, wo.siteId, 1) : (activeWarehouses(repo).find((w) => w.siteId === wo.siteId)?.id || centralWarehouse(repo)?.id),
        options: activeWarehouses(repo).map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })) },
      { name: 'qty', label: t('common.quantity'), type: 'number', required: true, value: String(preset.qty || 1) },
    ] });
    if (!v) return;
    const r = app.run('wo.issuePart', { woId: wo.id, partId: v.partId, qty: Number(v.qty), warehouseId: v.warehouseId });
    if (!r.ok) return;
    if (r.result.incompatible) app.toast(t('wh.incompatibleWarn'), 'err');
    app.toast(r.result.lowStock ? t('wo.lowStock', { part: repo.get('parts', v.partId).name, qty: r.result.qtyAfter }) : t('wo.saved'));
  },
  async returnPart(app, el) {
    const { t, repo } = app;
    const wo = get(app, el);
    const issued = [...new Set(repo.where('stockMovements', (m) => m.workOrderId === wo.id).map((m) => m.partId))].map((id) => ({ p: repo.get('parts', id), n: netIssued(repo, wo.id, id) })).filter((x) => x.n > 0);
    if (!issued.length) { app.toast(t('wh.nothingToReturn'), 'err'); return; }
    const v = await app.form({ title: t('wh.return'), fields: [
      { name: 'partId', label: t('wo.part'), type: 'select', required: true, value: el.dataset.part || issued[0].p.id, options: issued.map(({ p, n }) => ({ value: p.id, label: `${p.partNumber} · ${p.name} (${t('wh.issuedN', { n })})` })) },
      { name: 'warehouseId', label: t('wh.warehouse'), type: 'select', required: true, value: activeWarehouses(repo).find((w) => w.siteId === wo.siteId)?.id || centralWarehouse(repo)?.id,
        options: activeWarehouses(repo).map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })) },
      { name: 'qty', label: t('common.quantity'), type: 'number', required: true, value: '1' },
      { name: 'reason', label: t('common.reason'), required: true, value: t('wh.unusedReason') },
    ] });
    if (v && app.run('wo.returnPart', { woId: wo.id, partId: v.partId, qty: Number(v.qty), warehouseId: v.warehouseId, reason: v.reason }).ok) app.toast(t('wh.returned'));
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
