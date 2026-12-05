import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { progressTab, learnActions } from './learningDashboard.js';
import { certificatesOf, pathsFor, pathProgress, modulesOf, lessonsOf, moduleState, moduleLocked, lessonDone, assignmentsOf, allPaths, fmtMinutes, doneAt } from '../../domain/academy.js';
import { localized, publishedRevision } from '../../domain/knowledge.js';
import { exerciseById } from '../../training/exercises.js';

// V3.9 Training Academy: my learning (home), a path with modules, and the Owner's assignment and lesson settings.
export const title = (app) => app.t('acad.title');
export const L = (app, obj) => obj?.[app.i18n.lang] || obj?.mk || '';
const TONE = { not_started: 'neutral', in_progress: 'info', completed: 'ok', empty: 'neutral' };
export const bar = (pct, label) => html`<div class="onb-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${label}"><span style="width:${pct}%"></span></div>`;
export const lessonTitle = (app, l) => {
  if (l.kind === 'read') { const a = app.repo.get('kbArticles', l.ref); return a ? localized(publishedRevision(app.repo, a), app.i18n.lang).title || l.key : l.key; }
  if (l.kind === 'tour') return app.t(`tour.${l.ref}.name`);
  if (l.kind === 'exercise') return L(app, exerciseById(l.ref)?.title) || l.key;
  if (l.kind === 'quiz') return L(app, app.repo.get('lrnAssessments', l.ref)?.title) || l.key;
  return l.key;
};
const KIND_ICON = { read: 'book-open', tour: 'play', exercise: 'wrench', quiz: 'clipboard-check' };

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const manage = app.can('manageKnowledge');
  const dash = app.can('viewEmployees');
  const tab = manage && q.tab === 'manage' ? 'manage' : dash && q.tab === 'progress' ? 'progress' : 'mine';
  const tabs = manage || dash ? html`<nav class="tabs" aria-label="${t('acad.title')}"><a href="#/academy" ${tab === 'mine' ? 'aria-current="page"' : ''}>${t('acad.mine')}</a>${dash ? html`<a href="#/academy?tab=progress" ${tab === 'progress' ? 'aria-current="page"' : ''}>${t('learn.tab')}</a>` : ''}${manage ? html`<a href="#/academy?tab=manage" ${tab === 'manage' ? 'aria-current="page"' : ''}>${t('acad.manage')}</a>` : ''}</nav>` : '';
  const sub = tab === 'manage' ? t('acad.manageSub') : tab === 'progress' ? t('learn.sub') : t('acad.sub', { role: t(`role.${app.user.role}`) });
  const head = html`<div class="page-head"><div><h1>${t('acad.title')}</h1><div class="sub">${sub}</div></div></div>${tabs}`;
  return html`${head}${tab === 'manage' ? manageTab(app) : tab === 'progress' ? progressTab(app, q) : mine(app)}`;
}

function pathCard(app, { path, via }) {
  const { t, repo, user, i18n } = app;
  const p = pathProgress(repo, user.id, path);
  const asg = assignmentsOf(repo, user.id).find((a) => a.pathId === path.id);
  const nextHref = p.next ? `#/academy/lesson/${p.next.id}` : `#/academy/path/${path.id}`;
  return html`<article class="card acad-path" data-path="${path.key}"><div class="card-head"><h2>${L(app, path.title)}</h2>${pill(t(`acad.via.${via}`), via === 'role' ? 'info' : 'neutral')}</div>
    <div class="card-body"><p>${L(app, path.summary)}</p>${bar(p.pct, t('acad.progress', { done: p.done, total: p.total }))}
      <p class="muted small">${t('acad.progress', { done: p.done, total: p.total })} · ${p.state === 'completed' ? t('acad.state.completed') : t('acad.minLeft', { time: fmtMinutes(p.minutesLeft) })}${asg?.dueDate ? html` · ${t('acad.due', { date: i18n.date(asg.dueDate) })}` : ''}</p>
      <div class="btn-row"><a class="btn btn-primary" href="${nextHref}">${p.state === 'completed' ? t('acad.review') : p.state === 'not_started' ? t('acad.start') : t('acad.continue')}</a><a class="btn" href="#/academy/path/${path.id}">${t('acad.openPath')}</a></div></div></article>`;
}

function mine(app) {
  const { t, repo, user } = app;
  const list = pathsFor(repo, user);
  if (!list.length) return html`<div class="empty-state">${t('acad.none')}</div>`;
  const mineFirst = [...list].sort((a, b) => (a.via === 'owner') - (b.via === 'owner') || a.path.order - b.path.order);
  const certs = certificatesOf(repo, user.id);
  const certCard = certs.length ? card({ title: t('cert.mine'), icon: 'graduation-cap', body: html`<ul class="plain-list">${certs.map((c) => html`<li data-cert-row="${c.number}"><a href="#/academy/certificate/${c.id}"><strong>${c.number}</strong></a> · ${L(app, c.pathTitle)} · ${app.i18n.date(c.issuedAt)}${c.revokedAt ? html` ${pill(t('cert.revoked'), 'warn')}` : ''}</li>`)}</ul>` }) : '';
  return html`<div class="acad-grid">${mineFirst.map((x) => pathCard(app, x))}</div>${certCard}`;
}

export function pathPage(app, { id }) {
  const { t, repo, user, i18n } = app;
  const path = repo.get('lrnPaths', id);
  const via = path && pathsFor(repo, user).find((x) => x.path.id === id)?.via;
  if (!path || !via) return html`<div class="empty-state" role="alert">${t('notfound.title')}</div>`;
  const p = pathProgress(repo, user.id, path);
  const mods = modulesOf(repo, path.id).map((m) => {
    const st = moduleState(repo, user.id, m), locked = moduleLocked(repo, user.id, m);
    const ls = lessonsOf(repo, m.id);
    const req = (m.requires || []).map((r) => repo.get('lrnModules', r)).filter(Boolean).map((r) => L(app, r.title)).join(', ');
    return html`<section class="card acad-mod${locked ? ' is-locked' : ''}" data-module="${m.key}"><div class="card-head"><h2>${locked ? icon('shield-check', 18) : st.complete ? icon('circle-check', 18) : icon('book-open', 18)}${L(app, m.title)}</h2>${pill(`${st.done}/${st.total}`, st.complete ? 'ok' : 'neutral')}</div>
      <div class="card-body"><p class="muted">${L(app, m.goal)} · ${fmtMinutes(st.minutes)}</p>${locked ? html`<p class="notice" role="note">${icon('shield-check', 14)} ${t('acad.locked', { modules: req })}</p>` : ''}
      <ol class="acad-lessons">${ls.map((l) => {
        const done = lessonDone(repo, user.id, l);
        const row = html`<span class="acad-k">${icon(KIND_ICON[l.kind] || 'book-open', 16)}</span><span class="acad-t">${lessonTitle(app, l)}<small class="muted">${t(`acad.kind.${l.kind}`)} · ${l.minutes} ${t('acad.min')}${done ? html` · ${t('acad.doneOn', { date: i18n.date(doneAt(repo, user.id, l)) })}` : ''}</small></span><span class="acad-s">${done ? pill(t('acad.done'), 'ok') : ''}</span>`;
        return html`<li class="${done ? 'is-done' : ''}" data-lesson="${l.key}">${locked ? html`<span class="acad-row is-off">${row}</span>` : html`<a class="acad-row" href="#/academy/lesson/${l.id}">${row}</a>`}</li>`;
      })}</ol></div></section>`;
  });
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/academy">${t('acad.title')}</a>${icon('chevron-right', 12)}<span aria-current="page">${L(app, path.title)}</span></nav>
    <div class="page-head"><div><h1>${L(app, path.title)}</h1><div class="sub">${L(app, path.summary)}</div></div></div>
    ${card({ title: t('acad.progress', { done: p.done, total: p.total }), icon: 'graduation-cap', actions: pill(t(`acad.state.${p.state}`), TONE[p.state]), body: html`${bar(p.pct, t('acad.progress', { done: p.done, total: p.total }))}<p class="muted small">${t('acad.totalTime', { time: fmtMinutes(p.minutes) })}${p.minutesLeft ? ` · ${t('acad.minLeft', { time: fmtMinutes(p.minutesLeft) })}` : ''}</p>` })}
    <div class="acad-mods">${mods}</div>`;
}

function manageTab(app) {
  const { t, repo, i18n } = app;
  const people = repo.where('users', (u) => u.active).sort((a, b) => a.name.localeCompare(b.name));
  const paths = allPaths(repo);
  const asg = repo.all('lrnAssignments').sort((a, b) => b.assignedAt.localeCompare(a.assignedAt));
  const rows = asg.map((a) => {
    const u = repo.get('users', a.userId), p = repo.get('lrnPaths', a.pathId);
    const pr = u && p ? pathProgress(repo, u.id, p) : { pct: 0, done: 0, total: 0 };
    return html`<tr><td>${u?.name || a.userId}</td><td>${p ? L(app, p.title) : a.pathId}</td><td>${t('acad.progress', { done: pr.done, total: pr.total })}</td><td class="nowrap">${a.dueDate ? i18n.date(a.dueDate) : '—'}</td><td class="nowrap">${i18n.date(a.assignedAt)}</td><td><button class="btn btn-sm btn-ghost" type="button" data-action="acadUnassign" data-id="${a.id}">${t('acad.unassign')}</button></td></tr>`;
  });
  const assignCard = card({ title: t('acad.assignTitle'), icon: 'user-check', body: html`<form class="form-grid acad-assign" data-submit="acadAssign">
    <div class="field"><label for="as-user">${t('acad.person')}</label><select class="select" id="as-user" name="userId" required>${people.map((u) => html`<option value="${u.id}">${u.name} · ${t(`role.${u.role}`)}</option>`)}</select></div>
    <div class="field"><label for="as-path">${t('acad.path')}</label><select class="select" id="as-path" name="pathId" required>${paths.map((p) => html`<option value="${p.id}">${L(app, p.title)}</option>`)}</select></div>
    <div class="field"><label for="as-due">${t('acad.dueDate')}</label><input class="input" id="as-due" name="dueDate" type="date" min="${app.clock.todayIso()}"></div>
    <div class="field"><button class="btn btn-primary" type="submit">${t('acad.assign')}</button></div></form><p class="muted small">${t('acad.assignHelp')}</p>` });
  const asgCard = card({ title: t('acad.assignments'), icon: 'clipboard-list', flush: true, body: rows.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('acad.person')}</th><th>${t('acad.path')}</th><th>${t('acad.progressCol')}</th><th>${t('acad.dueDate')}</th><th>${t('acad.assignedOn')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('acad.noAssignments')}</p>` });
  const lessonRows = paths.flatMap((p) => modulesOf(repo, p.id).flatMap((m) => repo.where('lrnLessons', (l) => l.moduleId === m.id).sort((a, b) => a.order - b.order).map((l) => html`<tr data-lesson-row="${l.id}"><td>${L(app, p.title)}</td><td>${L(app, m.title)}</td><td>${lessonTitle(app, l)}</td><td>${t(`acad.kind.${l.kind}`)}</td><td class="num">${l.minutes}</td><td>${l.active ? pill(t('acad.active'), 'ok') : pill(t('acad.hidden'), 'warn')}</td><td><button class="btn btn-sm" type="button" data-action="acadLessonEdit" data-id="${l.id}">${t('kb.edit')}</button></td></tr>`)));
  const lessonCard = card({ title: t('acad.lessons'), icon: 'book-open', flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('acad.path')}</th><th>${t('acad.module')}</th><th>${t('acad.lesson')}</th><th>${t('acad.type')}</th><th class="num">${t('acad.min')}</th><th>${t('kb.statusCol')}</th><th></th></tr></thead><tbody>${lessonRows}</tbody></table></div>` });
  const certRows = repo.all('lrnCertificates').sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)).map((c) => html`<tr><td><a href="#/academy/certificate/${c.id}">${c.number}</a></td><td>${c.userName}</td><td>${L(app, c.pathTitle)}</td><td class="nowrap">${i18n.date(c.issuedAt)}</td><td>${c.revokedAt ? pill(t('cert.revoked'), 'warn') : pill(t('cert.valid'), 'ok')}</td></tr>`);
  const certCard = card({ title: t('cert.all'), icon: 'graduation-cap', flush: true, body: certRows.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('cert.number')}</th><th>${t('acad.person')}</th><th>${t('acad.path')}</th><th>${t('cert.issued')}</th><th>${t('kb.statusCol')}</th></tr></thead><tbody>${certRows}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('cert.none')}</p>` });
  return html`${assignCard}${asgCard}${lessonCard}${certCard}`;
}

export const actions = {
  ...learnActions,
  acadAssign(app, form) {
    const fd = new FormData(form);
    const r = app.run('academy.assign', { userId: fd.get('userId'), pathId: fd.get('pathId'), dueDate: fd.get('dueDate') || undefined });
    if (r.ok) app.toast(app.t('acad.assignedToast'));
  },
  acadUnassign(app, el) { app.run('academy.unassign', { assignmentId: el.dataset.id }); },
  async acadLessonEdit(app, el) {
    const l = app.repo.get('lrnLessons', el.dataset.id);
    const v = await app.form({ title: lessonTitle(app, l), submitLabel: app.t('common.save'), fields: [
      { name: 'minutes', label: app.t('acad.minutes'), type: 'number', value: l.minutes, required: true },
      { name: 'mk', label: `${app.t('acad.goal')} (MK)`, value: l.goal.mk, required: true }, { name: 'en', label: `${app.t('acad.goal')} (EN)`, value: l.goal.en, required: true },
      { name: 'active', label: app.t('acad.inPath'), type: 'select', value: l.active ? '1' : '0', options: [{ value: '1', label: app.t('acad.active') }, { value: '0', label: app.t('acad.hidden') }] }] });
    if (v) app.run('academy.lessonSave', { lessonId: l.id, minutes: Number(v.minutes), goal: { mk: v.mk, en: v.en }, active: v.active === '1' });
  },
};
