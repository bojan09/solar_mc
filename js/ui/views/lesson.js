import { html } from '../html.js';
import { icon } from '../icons.js';
import { pill } from '../components/badge.js';
import { lessonAccess, lessonContent, lessonDone, lessonsOf, modulesOf, doneAt, pathProgress } from '../../domain/academy.js';
import { localized, publishedRevision } from '../../domain/knowledge.js';
import { tourStatus } from '../../domain/tours.js';
import { renderMarkdown } from '../../domain/markdown.js';
import { raw } from '../html.js';
import { bodyHtml } from './kbCommon.js';
import { lessonTitle, L } from './academy.js';

export const title = (app, { id }) => { const l = app.repo.get('lrnLessons', id); return l ? lessonTitle(app, l) : app.t('acad.title'); };

// Lessons of the path in order (modules in order, lessons in order) for previous / next.
const sequence = (repo, path) => modulesOf(repo, path.id).flatMap((m) => lessonsOf(repo, m.id));

export function render(app, { id }) {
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
  acadComplete(app, el) { const r = app.run('academy.complete', { lessonId: el.dataset.id }); if (r.ok) app.toast(app.t('acad.doneToast')); },
  acadReopen(app, el) { app.run('academy.complete', { lessonId: el.dataset.id, done: false }); },
};
