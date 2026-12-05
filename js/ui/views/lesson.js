import { html } from '../html.js';
import { icon } from '../icons.js';
import { pill } from '../components/badge.js';
import { lessonAccess, lessonContent, lessonDone, lessonsOf, modulesOf, doneAt, pathProgress, quizAttemptsOf, activeCertificate } from '../../domain/academy.js';
import { makeRng } from '../../core/prng.js';
import { localized, publishedRevision } from '../../domain/knowledge.js';
import { tourStatus } from '../../domain/tours.js';
import { renderMarkdown } from '../../domain/markdown.js';
import { raw } from '../html.js';
import { bodyHtml } from './kbCommon.js';
import { lessonTitle, L } from './academy.js';

export const title = (app, { id }) => { const l = app.repo.get('lrnLessons', id); return l ? lessonTitle(app, l) : app.t('acad.title'); };

// Lessons of the path in order (modules in order, lessons in order) for previous / next.
const sequence = (repo, path) => modulesOf(repo, path.id).flatMap((m) => lessonsOf(repo, m.id));

export function render(app, { id }, q = {}) {
  const { t, repo, user, i18n } = app;
  const l = repo.get('lrnLessons', id);
  const path = l && repo.get('lrnPaths', l.pathId);
  const err = l ? lessonAccess(repo, user, l) : 'not_found';
  if (!l || !path || err === 'not_found' || err === 'forbidden') return html`<div class="empty-state" role="alert">${t('notfound.title')}</div>`;
  const mod = repo.get('lrnModules', l.moduleId);
  const crumbs = html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/academy">${t('acad.title')}</a>${icon('chevron-right', 12)}<a href="#/academy/path/${path.id}">${L(app, path.title)}</a>${icon('chevron-right', 12)}<span aria-current="page">${lessonTitle(app, l)}</span></nav>`;
  if (err) return html`${crumbs}<div class="page-head"><div><h1>${lessonTitle(app, l)}</h1></div></div><p class="notice" role="note">${t(`acad.err.${err}`)}</p>`;
  const done = lessonDone(repo, user.id, l);
  const content = lessonContent(repo, user, l);
  const seq = sequence(repo, path);
  const i = seq.findIndex((x) => x.id === l.id);
  const link = (x, label, cls) => (x ? html`<a class="btn ${cls}" href="#/academy/lesson/${x.id}">${label}</a>` : '');
  const nextOpen = seq.slice(i + 1).find((x) => !lessonAccess(repo, user, x));
  const p = pathProgress(repo, user.id, path);
  let body, action;
  if (content.article) {
    const c = localized(publishedRevision(repo, content.article), i18n.lang);
    body = html`<article class="card kb-article">${c.fallback ? html`<p class="notice" role="note">${t('kb.fallback', { lang: t(`lang.${c.lang}`) })}</p>` : ''}${bodyHtml(app, content.article, c.body)}</article>`;
    action = done ? html`<button class="btn" type="button" data-action="acadReopen" data-id="${l.id}">${t('acad.markNotDone')}</button>` : html`<button class="btn btn-primary" type="button" data-action="acadComplete" data-id="${l.id}">${icon('check', 16)}${t('acad.markDone')}</button>`;
  } else if (content.assessment) {
    const a = content.assessment;
    const tries = quizAttemptsOf(repo, user.id, a.id);
    const last = tries[0];
    const retake = !last || q.retake === '1';
    const opt = (qq, o, name, type) => html`<label class="check quiz-opt"><input type="${type === 'multi' ? 'checkbox' : 'radio'}" name="${name}" value="${o.id}"><span>${L(app, o.text)}</span></label>`;
    if (retake) {
      const rng = makeRng([...`${user.id}${a.id}${tries.length}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));
      const shuffled = (arr) => { const out = [...arr]; for (let i = out.length - 1; i > 0; i--) { const j = rng.int(0, i); [out[i], out[j]] = [out[j], out[i]]; } return out; };
      body = html`<form class="card quiz" data-submit="acadQuiz" data-assessment="${a.id}" data-lesson="${l.id}"><p>${L(app, a.intro)} <strong>${t('acad.quiz.pass', { pct: a.passPct })}</strong></p>
        ${shuffled(a.questions).map((qq, n) => html`<fieldset class="quiz-q" data-q="${qq.id}"><legend>${n + 1}. ${L(app, qq.text)}${qq.type === 'multi' ? html` <small class="muted">${t('acad.quiz.multi')}</small>` : ''}</legend>${shuffled(qq.options).map((o) => opt(qq, o, qq.id, qq.type))}</fieldset>`)}
        <div class="btn-row"><button class="btn btn-primary" type="submit">${t('acad.quiz.submit')}</button>${last ? html`<a class="btn" href="#/academy/lesson/${l.id}">${t('common.cancel')}</a>` : ''}</div></form>`;
    } else {
      const wrong = last.wrong.map((qid) => a.questions.find((x) => x.id === qid)).filter(Boolean);
      const cert = last.passed ? activeCertificate(repo, user.id, path.id) : null;
      const complete = pathProgress(repo, user.id, path).state === 'completed';
      body = html`<article class="card quiz-result" data-result="${last.passed ? 'passed' : 'failed'}"><h2>${last.passed ? icon('circle-check', 20) : icon('circle-x', 20)} ${t('acad.quiz.score', { pct: last.pct, correct: last.correct, total: last.total })}</h2>
        <p>${last.passed ? t('acad.quiz.passed') : t('acad.quiz.failed', { pct: a.passPct })}</p>
        ${wrong.length ? html`<h3>${t('acad.quiz.review')}</h3><ul class="quiz-review">${wrong.map((qq) => html`<li><strong>${L(app, qq.text)}</strong><div>${t('acad.quiz.correctIs')}: ${qq.options.filter((o) => qq.correct.includes(o.id)).map((o) => L(app, o.text)).join('; ')}</div><div class="muted small">${L(app, qq.explain)}</div></li>`)}</ul>` : ''}
        <div class="btn-row"><a class="btn ${last.passed ? '' : 'btn-primary'}" href="#/academy/lesson/${l.id}?retake=1">${t('acad.quiz.retake')}</a>
          ${last.passed && complete ? (cert ? html`<a class="btn btn-primary" href="#/academy/certificate/${cert.id}">${icon('graduation-cap', 16)}${t('cert.view')}</a>` : html`<button class="btn btn-primary" type="button" data-action="acadCertIssue" data-path="${path.id}">${icon('graduation-cap', 16)}${t('cert.get')}</button>`) : ''}</div>
        ${last.passed && !complete ? html`<p class="muted small">${t('cert.needAll')}</p>` : ''}
        <h3>${t('train.attempts')}</h3><ul class="plain-list">${tries.slice(0, 6).map((x) => html`<li>#${x.number} · ${i18n.date(x.takenAt)} · ${x.pct}% · ${x.passed ? t('train.passed') : t('train.notPassed')}</li>`)}</ul></article>`;
    }
    action = done ? '' : html`<span class="muted small">${t('acad.quiz.completesOnPass')}</span>`;
  } else if (content.exercise) {
    const ex = content.exercise;
    const tries = repo.where('lrnAttempts', (a) => a.userId === user.id && a.lessonId === l.id).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
    body = html`<article class="card" data-exercise="${ex.id}"><p>${L(app, ex.intro)}</p>
      <div class="notice" role="note">${icon('shield-check', 14)} ${t('train.safe')}</div>
      <h3>${t('train.whatYouDo')}</h3><ol class="train-steps">${ex.steps.map((s) => html`<li>${raw(renderMarkdown(L(app, s)).replace(/^<p>|<\/p>$/g, ''))}</li>`)}</ol>
      <div class="btn-row"><button class="btn btn-primary" type="button" data-action="trainStart" data-id="${l.id}">${icon('play', 14)}${done || tries.length ? t('train.again') : t('train.start')}</button></div>
      ${tries.length ? html`<h3>${t('train.attempts')}</h3><ul class="plain-list">${tries.slice(0, 5).map((a) => html`<li>${i18n.date(a.finishedAt)} · ${a.passed ? t('train.passed') : t('train.notPassed')} · ${Math.max(1, Math.round(a.seconds / 60))} ${t('acad.min')}</li>`)}</ul>` : ''}</article>`;
    action = done ? '' : html`<span class="muted small">${t('train.completesOnPass')}</span>`;
  } else {
    const ts = tourStatus(repo, user.id, l.ref);
    body = html`<article class="card"><p>${t(`tour.${l.ref}.sum`)}</p><p class="muted small">${t('acad.tourHelp')}</p><div class="btn-row"><button class="btn btn-primary" type="button" data-action="tourStart" data-tour="${l.ref}">${icon('play', 14)}${ts.completions ? t('tour.restart') : t('tour.start')}</button></div></article>`;
    action = done ? '' : html`<span class="muted small">${t('acad.tourDone')}</span>`;
  }
  return html`${crumbs}
    <div class="page-head"><div><h1>${lessonTitle(app, l)}</h1><div class="sub">${L(app, mod.title)} · ${l.minutes} ${t('acad.min')} · ${t(`acad.kind.${l.kind}`)}</div></div>${done ? pill(t('acad.doneOn', { date: i18n.date(doneAt(repo, user.id, l)) }), 'ok') : ''}</div>
    <p class="acad-goal">${icon('graduation-cap', 16)} <strong>${t('acad.goal')}:</strong> ${L(app, l.goal)}</p>
    ${body}
    <div class="btn-row acad-nav">${link(seq[i - 1], html`${icon('chevron-left', 14)}${t('acad.prev')}`, '')}${action}${p.state === 'completed' && !nextOpen ? html`<a class="btn btn-primary" href="#/academy/path/${path.id}">${t('acad.finish')}</a>` : link(nextOpen, html`${t('acad.next')}${icon('chevron-right', 14)}`, done ? 'btn-primary' : '')}</div>`;
}

export const actions = {
  acadQuiz(app, form) {
    const answers = {};
    for (const fs of form.querySelectorAll('fieldset[data-q]')) answers[fs.dataset.q] = [...fs.querySelectorAll('input:checked')].map((i) => i.value);
    const r = app.run('academy.quizSubmit', { assessmentId: form.dataset.assessment, answers });
    if (r.ok) location.hash = `#/academy/lesson/${form.dataset.lesson}`;
  },
  acadCertIssue(app, el) { const r = app.run('academy.certificateIssue', { pathId: el.dataset.path }); if (r.ok) location.hash = `#/academy/certificate/${r.result.id}`; },
  acadComplete(app, el) { const r = app.run('academy.complete', { lessonId: el.dataset.id }); if (r.ok) app.toast(app.t('acad.doneToast')); },
  acadReopen(app, el) { app.run('academy.complete', { lessonId: el.dataset.id, done: false }); },
};
