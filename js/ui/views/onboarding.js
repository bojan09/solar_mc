import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { stepsFor, progress, recordId, statusOf } from '../../domain/onboarding.js';

export const title = (app) => app.t('onb.title');
const TONE = { not_started: 'neutral', in_progress: 'info', completed: 'ok' };

const bar = (pct, label) => html`<div class="onb-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${label}"><span style="width:${pct}%"></span></div>`;

export function render(app, _p, q = {}) {
  const { t } = app;
  const team = app.can('viewEmployees');
  const tab = team && q.tab === 'team' ? 'team' : 'mine';
  const tabs = team ? html`<nav class="tabs" aria-label="${t('onb.title')}"><a href="#/onboarding" ${tab === 'mine' ? 'aria-current="page"' : ''}>${t('onb.mine')}</a><a href="#/onboarding?tab=team" ${tab === 'team' ? 'aria-current="page"' : ''}>${t('onb.team')}</a></nav>` : '';
  return html`<div class="page-head"><div><h1>${t('onb.title')}</h1><div class="sub">${tab === 'team' ? t('onb.teamSub') : t('onb.sub', { role: t(`role.${app.user.role}`) })}</div></div></div>${tabs}${tab === 'team' ? teamTab(app) : mine(app)}`;
}

function mine(app) {
  const { t, repo, i18n } = app;
  const rec = repo.get('onboarding', recordId(app.user.id));
  const role = app.user.role;
  const p = progress(rec, role);
  const steps = stepsFor(role);
  const head = card({ title: t('onb.progress', { done: p.done, total: p.total }), icon: 'graduation-cap', actions: pill(t(`onb.state.${p.state}`), TONE[p.state]), body: html`${bar(p.pct, t('onb.progress', { done: p.done, total: p.total }))}
    <div class="btn-row">${p.state === 'not_started' ? html`<button class="btn btn-primary" type="button" data-action="onbStart">${t('onb.start')}</button>` : p.next ? html`<button class="btn btn-primary" type="button" data-action="onbContinue" data-step="${p.next.id}">${t('onb.continue')}</button>` : ''}
      ${p.state !== 'not_started' ? html`<button class="btn" type="button" data-action="onbRestart">${icon('rotate-ccw', 16)}${t('onb.restart')}</button>` : ''}</div>
    ${p.state !== 'not_started' ? html`<p class="muted small">${t('onb.restartHelp')}</p>` : ''}
    ${p.state === 'completed' ? html`<div class="onb-done" role="status">${icon('circle-check', 18)}<div><strong>${t('onb.completedTitle')}</strong> · ${i18n.date(p.completedAt)}<br><span class="muted small">${t('onb.completedBody')}</span></div></div>` : ''}` });
  const list = steps.map((s, i) => {
    const done = !!rec?.steps?.[s.id];
    const key = `onb.steps.${s.id}`;
    const cur = p.next?.id === s.id;
    return html`<article class="onb-step${done ? ' is-done' : ''}${cur ? ' is-current' : ''}" id="onb-${s.id.replace('.', '-')}" aria-labelledby="onb-h-${i}">
      <div class="onb-n" aria-hidden="true">${done ? icon('check', 16) : i + 1}</div>
      <div class="onb-body"><h2 id="onb-h-${i}">${t(`${key}.t`)}${cur ? html` ${pill(t('onb.next'), 'info')}` : ''}</h2><p>${t(`${key}.b`)}</p>
        <h3 class="onb-tips-h">${t('onb.tips')}</h3><ul class="onb-tips">${i18n.list(`${key}.tips`).map((x) => html`<li>${x}</li>`)}</ul>
        <div class="btn-row"><a class="btn btn-sm" href="${s.route}">${icon('arrow-right-left', 14)}${t('onb.open')}</a>
          <button class="btn btn-sm ${done ? '' : 'btn-primary'}" type="button" data-action="onbStep" data-step="${s.id}" data-done="${done ? '0' : '1'}">${done ? t('onb.undo') : t('onb.done')}</button></div></div></article>`;
  });
  const hist = (rec?.history || []).length ? card({ title: t('onb.earlier'), icon: 'history', body: html`<ul class="plain-list">${rec.history.map((h) => html`<li>${i18n.date(h.completedAt || h.startedAt)} · ${t('onb.progress', { done: h.done, total: h.total })}</li>`)}</ul>` }) : '';
  return html`${head}<div class="onb-steps">${list}</div>${hist}`;
}

function teamTab(app) {
  const { t, repo, i18n } = app;
  const users = repo.where('users', (u) => u.active).sort((a, b) => a.name.localeCompare(b.name));
  const rows = users.map((u) => {
    const rec = repo.get('onboarding', recordId(u.id));
    const s = statusOf(repo, u);
    return html`<tr><td>${app.can('viewEmployees') ? html`<a href="#/employees/${u.id}">${u.name}</a>` : u.name}</td><td>${t(`role.${u.role}`)}</td><td>${pill(t(`onb.state.${s.state}`), TONE[s.state])}</td>
      <td>${t('onb.progress', { done: s.done, total: s.total })}</td><td class="nowrap">${rec?.startedAt ? i18n.date(rec.startedAt) : '—'}</td><td class="nowrap">${s.completedAt ? i18n.date(s.completedAt) : '—'}</td><td class="num">${rec?.restarts || 0}</td></tr>`;
  });
  return card({ title: t('onb.team'), icon: 'user', flush: true, body: rows.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('onb.employee')}</th><th>${t('onb.role')}</th><th>${t('onb.status')}</th><th>${t('onb.stepsCol')}</th><th>${t('onb.started')}</th><th>${t('onb.completedOn')}</th><th class="num">${t('onb.restarts')}</th></tr></thead><tbody>${rows}</tbody></table></div>` : html`<div class="empty-state">${t('onb.none')}</div>` });
}

export const actions = {
  onbStart(app) { app.run('onboarding.start', {}); },
  onbStep(app, el) { app.run('onboarding.step', { stepId: el.dataset.step, done: el.dataset.done === '1' }); },
  onbContinue(app, el) {
    if (!app.repo.get('onboarding', recordId(app.user.id))?.startedAt) app.run('onboarding.start', {});
    document.getElementById(`onb-${el.dataset.step.replace('.', '-')}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  },
  async onbRestart(app) {
    if (await app.confirm({ title: app.t('onb.restartConfirm'), body: app.t('onb.restartHelp'), confirmLabel: app.t('onb.restart') })) app.run('onboarding.restart', {});
  },
};

// The banner appears on other screens, so dismissing it is a global action.
export const onboardingActions = { onbDismiss: (app) => { app.run('onboarding.dismiss', {}); } };
