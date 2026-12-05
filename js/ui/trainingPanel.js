import { html, raw } from './html.js';
import { icon } from './icons.js';
import { renderMarkdown } from '../domain/markdown.js';
import { createSandbox, evaluate, elapsedSeconds } from '../training/runtime.js';
import { lessonAccess, lessonContent } from '../domain/academy.js';

// V3.10 training mode UI: a permanent banner (so it can never be mistaken for real work) and a task panel with live checks.
const L = (app, o) => o?.[app.i18n.lang] || o?.mk || '';
const md = (s) => raw(renderMarkdown(s).replace(/^<p>|<\/p>$/g, ''));

export function trainingBannerHtml(app) {
  if (!app.sandbox) return '';
  const { t } = app;
  return html`<div class="train-banner" role="status">${icon('shield-check', 16)}<strong>${t('train.mode')}</strong><span>${t('train.notReal')}</span><button class="btn btn-sm" type="button" data-action="trainExit">${t('train.exit')}</button></div>`;
}

function checksHtml(app, res) {
  return html`<ul class="train-checks">${res.checks.map((c) => html`<li class="${c.ok ? 'is-ok' : ''}" data-check="${c.id}">${icon(c.ok ? 'circle-check' : 'circle-pause', 16)}<span>${L(app, c.label)}</span></li>`)}</ul>`;
}

export function trainingPanelHtml(app) {
  const sb = app.sandbox;
  if (!sb?.training) return '';
  const { t } = app;
  const ex = sb.exercise, tr = sb.training;
  const res = evaluate(sb);
  const ctxLine = ex.context ? L(app, ex.context({ data: tr.data })) : '';
  // On a phone the panel starts collapsed so it never covers the screen being practised on.
  const small = typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches && !tr.opened;
  const answers = (ex.answers || []).map((a) => html`<div class="field"><label for="train-a-${a.id}">${L(app, a.label)}</label><input class="input" id="train-a-${a.id}" data-input="trainAnswer" data-key="${a.id}" value="${tr.answers[a.id] || ''}" autocomplete="off"></div>`);
  return html`<aside class="train-panel" id="training-panel" aria-label="${t('train.panel')}">
    <header><h2>${icon('graduation-cap', 18)}${L(app, ex.title)}</h2><button class="btn btn-ghost btn-icon btn-sm" type="button" data-action="trainToggle" aria-label="${t('train.toggle')}" aria-expanded="${!small}">${icon('chevron-down', 16)}</button></header>
    <div class="train-body" ${small ? 'hidden' : ''}><p>${L(app, ex.intro)}</p>${ctxLine ? html`<p class="train-ctx"><strong>${ctxLine}</strong></p>` : ''}
      <ol class="train-steps">${ex.steps.map((s) => html`<li>${md(L(app, s))}${s.href ? html` <a href="${s.href}">${t('train.open')}</a>` : ''}</li>`)}</ol>
      ${answers.length ? html`<div class="train-answers">${answers}</div>` : ''}
      <h3>${t('train.checks')}</h3><div id="train-checks">${checksHtml(app, res)}</div>
      <div class="btn-row"><button class="btn btn-primary" type="button" id="train-finish" data-action="trainFinish" ${res.passed ? '' : 'disabled'}>${t('train.finish')}</button><button class="btn" type="button" data-action="trainExit">${t('train.exitNoSave')}</button></div></div></aside>`;
}

// Called after every render: refresh only the checks and the Finish button, never the answer fields being typed in.
export function updateTrainingPanel(app) {
  const sb = app.sandbox;
  const box = document.getElementById('train-checks');
  if (!sb?.training || !box) return;
  const res = evaluate(sb);
  box.innerHTML = String(checksHtml(app, res));
  const fin = document.getElementById('train-finish');
  if (fin) fin.disabled = !res.passed;
}

// Start an exercise from its lesson: build the sandbox, switch the app to it, open the first screen.
export async function startExercise(app, lessonId) {
  const { t } = app;
  const live = app.live;
  const lesson = live.repo.get('lrnLessons', lessonId);
  const user = app.user;
  if (!lesson || lesson.kind !== 'exercise' || !user || lessonAccess(live.repo, user, lesson) || !lessonContent(live.repo, user, lesson)) { app.toast(t('err.forbidden'), 'err'); return false; }
  app.toast(t('train.preparing'));
  let sb;
  try { sb = await createSandbox({ user, exerciseId: lesson.ref, forwardBus: app.bus }); } catch (e) { console.error(e); app.toast(t('err.internal_error'), 'err'); return false; }
  sb.training.lessonId = lessonId;
  app.enterSandbox(sb);
  app.renderShell();
  location.hash = sb.training.data.href || '#/';
  return true;
}

export function leaveTraining(app, lessonId) {
  app.leaveSandbox();
  app.renderShell();
  location.hash = lessonId ? `#/academy/lesson/${lessonId}` : '#/academy';
}

export const trainingActions = {
  trainStart(app, el) { return startExercise(app, el.dataset.id); },
  trainAnswer(app, el) {
    const sb = app.sandbox;
    if (sb?.training) { sb.training.answers[el.dataset.key] = el.value; updateTrainingPanel(app); }
  },
  trainToggle(_, el) {
    const body = document.querySelector('#training-panel .train-body');
    if (!body) return;
    body.hidden = !body.hidden;
    el.setAttribute('aria-expanded', String(!body.hidden));
    if (app.sandbox?.training) app.sandbox.training.opened = !body.hidden;
  },
  // The result goes to the live store through the live dispatcher, as the real person; the sandbox is then dropped.
  trainFinish(app) {
    const sb = app.sandbox;
    if (!sb?.training) return;
    const res = evaluate(sb);
    if (!res.passed) return;
    const liveUser = app.live.repo.get('users', sb.traineeId);
    const r = app.live.dispatcher.dispatch('academy.exerciseResult', { lessonId: sb.training.lessonId, checks: res.checks.map((c) => ({ id: c.id, ok: c.ok })), seconds: elapsedSeconds(sb) }, liveUser);
    const lessonId = sb.training.lessonId;
    app.leaveSandbox();
    app.renderShell();
    if (r.ok) app.toast(app.t('train.passedToast')); else app.toast(app.t(`err.${r.error}`), 'err');
    app.bus.emit('change', { action: 'academy.exerciseResult' });
    location.hash = `#/academy/lesson/${lessonId}`;
  },
  trainExit(app) { leaveTraining(app, app.sandbox?.training?.lessonId); },
};
