import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { KINDS, FEATURES, LANGS, MAX_IMAGE_BYTES, revisionsOf, revisionOf, publishedRevision, needsUpdate, staleFeatures, translated } from '../../domain/knowledge.js';
import { ROLE_IDS } from '../../domain/permissions.js';
import { catName, bodyHtml, staleLabel, titleOf } from './kbCommon.js';
import { localized } from '../../domain/knowledge.js';
import { readFile } from './documents.js';
import { feedbackSummary } from '../../domain/support.js';

// V3.6 article editor (Owner). One draft at a time; published revisions stay as they were.
export const title = (app, { id }) => (id === 'new' ? app.t('kb.newArticle') : app.t('kb.edit'));
let lastBody = null;
if (typeof document !== 'undefined') document.addEventListener('focusin', (e) => { if (e.target?.classList?.contains('kb-bodyinput')) lastBody = e.target.id; });

const field = (id, label, control, help = '') => html`<div class="field"><label for="${id}">${label}</label>${control}${help ? html`<small class="muted">${help}</small>` : ''}</div>`;

export function render(app, { id }, q = {}) {
  const { t, repo, i18n } = app;
  const isNew = id === 'new';
  const a = isNew ? null : repo.get('kbArticles', id);
  if (!isNew && !a) return html`<div class="empty-state" role="alert">${t('notfound.title')}</div>`;
  const working = a ? revisionOf(repo, a, a.draftRev || a.publishedRev || a.lastRev) : null;
  const features = new Set((a?.features || []).map((f) => f.id));
  const stale = a ? staleFeatures(a) : [];
  const cats = repo.all('kbCategories').sort((x, y) => x.order - y.order);
  const val = (l, k) => working?.content?.[l]?.[k] || '';
  const langBox = (l) => html`<fieldset class="card kb-lang" data-lang="${l}"><legend>${t(`lang.${l}`)}${l === 'mk' ? html` <span class="muted small">(${t('kb.defaultLang')})</span>` : ''}</legend>
    ${field(`kb-${l}-title`, t('kb.articleTitle'), html`<input class="input" id="kb-${l}-title" name="${l}_title" maxlength="160" value="${val(l, 'title')}">`)}
    ${field(`kb-${l}-sum`, t('kb.summary'), html`<input class="input" id="kb-${l}-sum" name="${l}_summary" maxlength="400" value="${val(l, 'summary')}">`)}
    ${field(`kb-${l}-body`, t('kb.body'), html`<textarea class="input kb-bodyinput mono" id="kb-${l}-body" name="${l}_body" rows="16">${val(l, 'body')}</textarea>`, t('kb.bodyHelp'))}</fieldset>`;
  const imgs = a ? repo.where('kbImages', (i) => i.articleId === a.id) : [];
  const state = a ? html`${pill(t(`kb.status.${a.status}`), a.status === 'published' ? 'ok' : a.status === 'unpublished' ? 'warn' : 'neutral')}${a.draftRev ? html` ${pill(t('kb.hasDraftN', { n: a.draftRev }), 'info')}` : ''}${needsUpdate(a) ? html` ${pill(t('kb.needsUpdate'), 'warn')}` : ''}` : '';
  const form = html`<form class="stack" id="kb-form" data-submit="kbSave" data-article="${isNew ? 'new' : a.id}">
    <div class="card"><div class="form-grid">
      ${field('kb-cat', t('kb.category'), html`<select class="select" id="kb-cat" name="categoryId" required>${cats.map((c) => html`<option value="${c.id}" ${a?.categoryId === c.id ? 'selected' : ''}>${catName(app, c.id)}</option>`)}</select>`)}
      ${field('kb-kind', t('kb.kind'), html`<select class="select" id="kb-kind" name="kind">${KINDS.map((k) => html`<option value="${k}" ${(a?.kind || 'guide') === k ? 'selected' : ''}>${t(`kb.kinds.${k}`)}</option>`)}</select>`)}
      ${field('kb-tags', t('kb.tags'), html`<input class="input" id="kb-tags" name="tags" value="${(a?.tags || []).join(', ')}">`, t('kb.tagsHelp'))}
    </div>
    <fieldset class="field role-checks"><legend>${t('kb.audience')}</legend><small class="muted">${t('kb.audienceHelp')}</small>
      <div class="check-list">${ROLE_IDS.map((r) => html`<label class="check"><input type="checkbox" name="audience" value="${r}" ${(a?.audience || ['admin', 'technician', 'viewer']).includes(r) ? 'checked' : ''}><span>${t(`role.${r}`)}</span></label>`)}</div></fieldset>
    ${field('kb-ctx', t('kb.contextRoutes'), html`<input class="input mono" id="kb-ctx" name="contextRoutes" value="${(a?.contextRoutes || []).join(', ')}">`, t('kb.contextRoutesHelp'))}
    ${field('kb-related', t('kb.relatedField'), html`<select class="select" id="kb-related" name="related" multiple size="5">${repo.all('kbArticles').filter((x) => x.id !== a?.id).map((x) => html`<option value="${x.id}" ${(a?.related || []).includes(x.id) ? 'selected' : ''}>${titleOf(app, x)}</option>`)}</select>`, t('kb.relatedHelp'))}
    <details class="kb-features" ${stale.length ? 'open' : ''}><summary>${t('kb.features')} (${features.size})</summary><small class="muted">${t('kb.featuresHelp')}</small>
      <div class="check-list">${FEATURES.map((f) => html`<label class="check"><input type="checkbox" name="features" value="${f}" ${features.has(f) ? 'checked' : ''}><span>${t(`kb.feature.${f}`)}${stale.includes(f) ? html` ${pill(t('kb.changed'), 'warn')}` : ''}</span></label>`)}</div></details></div>
    <div class="kb-langs">${LANGS.map(langBox)}</div>
    ${field('kb-note', t('kb.revNote'), html`<input class="input" id="kb-note" name="note" maxlength="300" value="${working?.note || ''}">`)}
    <div class="btn-row"><button class="btn btn-primary" type="submit" data-then="save">${icon('check', 16)}${t('kb.saveDraft')}</button>
      ${a ? html`<button class="btn" type="submit" data-then="publish">${icon('upload', 16)}${a.status === 'published' ? t('kb.publishRev') : t('kb.publish')}</button>` : ''}
      <a class="btn btn-ghost" href="#/knowledge">${t('common.cancel')}</a></div>
  </form>`;
  if (isNew) return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/knowledge">${t('kb.manage')}</a>${icon('chevron-right', 12)}<span aria-current="page">${t('kb.newArticle')}</span></nav>
    <div class="page-head"><div><h1>${t('kb.newArticle')}</h1></div></div>${form}`;
  const lang = LANGS.includes(q.lang) ? q.lang : i18n.lang;
  const pubRev = publishedRevision(repo, a);
  const revs = revisionsOf(repo, a.id);
  const imgBox = card({ title: t('kb.images'), icon: 'image', body: html`<p class="muted small">${t('kb.imagesHelp', { mb: (MAX_IMAGE_BYTES / 1e6).toFixed(1) })}</p>
    <label class="btn btn-sm"><input type="file" accept="image/png,image/jpeg,image/webp" class="sr-only" data-change="kbImageAdd" data-article="${a.id}" id="kb-img-file">${icon('upload', 14)}${t('kb.addImage')}</label>
    <ul class="kb-imgs">${imgs.map((i) => html`<li><img src="${i.dataUrl}" alt="" class="kb-thumb"><div><code>![${i.name}](img:${i.id})</code><div class="btn-row"><button class="btn btn-sm" type="button" data-action="kbInsert" data-id="${i.id}" data-name="${i.name}">${t('kb.insert')}</button><button class="btn btn-sm btn-ghost" type="button" data-action="kbImageRemove" data-id="${i.id}">${t('common.delete')}</button></div></div></li>`)}</ul>` });
  const revTable = card({ title: t('kb.revisions'), icon: 'history', flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('kb.rev')}</th><th>${t('kb.statusCol')}</th><th>${t('kb.translations')}</th><th>${t('kb.updatedCol')}</th><th>${t('kb.revNote')}</th><th></th></tr></thead><tbody>
    ${revs.map((r) => html`<tr data-rev="${r.n}"><td>v${r.n}</td><td>${r.n === a.draftRev ? pill(t('kb.status.draft'), 'neutral') : r.n === a.publishedRev ? pill(a.status === 'published' ? t('kb.status.published') : t('kb.status.unpublished'), a.status === 'published' ? 'ok' : 'warn') : pill(t('kb.older'), 'neutral')}</td>
      <td>${LANGS.map((l) => `${l.toUpperCase()} ${translated(r, l) ? '✓' : '✗'}`).join(' ')}</td><td class="nowrap">${i18n.date(r.publishedAt || r.updatedAt || r.createdAt)}</td><td>${r.note || ''}</td>
      <td class="nowrap"><a class="btn btn-sm" href="#/kb/${a.id}?rev=${r.n}">${t('kb.view')}</a>${a.draftRev ? '' : html` <button class="btn btn-sm" type="button" data-action="kbRestore" data-rev="${r.n}" data-article="${a.id}">${t('kb.restore')}</button>`}</td></tr>`)}</tbody></table></div>` });
  const fbRows = repo.where('kbFeedback', (f) => f.articleId === a.id).sort((x, y) => y.at.localeCompare(x.at)).slice(0, 10);
  const fbSum = feedbackSummary(repo, a.id);
  const fbCard = card({ title: t('kb.fb.title2'), icon: 'circle-help', body: fbSum.total ? html`<p>${t('kb.fb.summary', { yes: fbSum.helpful, no: fbSum.notHelpful })}</p><ul class="plain-list">${fbRows.filter((f) => f.comment || !f.helpful).map((f) => html`<li data-fb="${f.helpful ? 'yes' : 'no'}">${f.helpful ? icon('circle-check', 14) : icon('circle-x', 14)} <strong>${f.userName}</strong> · ${i18n.date(f.at)}${f.comment ? html` · “${f.comment}”` : ''}</li>`)}</ul>` : html`<p class="muted">${t('kb.fb.none')}</p>` });
  const prev = localized(working, lang);
  const preview = card({ title: t('kb.preview'), icon: 'eye', actions: html`<span class="btn-row">${LANGS.map((l) => html`<a class="btn btn-sm ${l === lang ? 'btn-primary' : ''}" href="#/knowledge/${a.id}?lang=${l}">${l.toUpperCase()}</a>`)}</span>`, body: html`<h3>${prev.title}</h3>${bodyHtml(app, a, prev.body)}` });
  const danger = html`<div class="btn-row">
    ${a.status === 'published' ? html`<button class="btn" type="button" data-action="kbUnpublish" data-article="${a.id}">${t('kb.unpublish')}</button>` : ''}
    ${a.status === 'unpublished' ? html`<button class="btn" type="button" data-action="kbRepublish" data-article="${a.id}">${t('kb.republish')}</button>` : ''}
    ${a.draftRev && a.publishedRev ? html`<button class="btn" type="button" data-action="kbDiscard" data-article="${a.id}">${t('kb.discardDraft')}</button>` : ''}
    <button class="btn" type="button" data-action="kbReviewed" data-article="${a.id}">${icon('circle-check', 16)}${t('kb.markReviewed')}</button>
    ${a.publishedRev ? '' : html`<button class="btn btn-danger" type="button" data-action="kbDelete" data-article="${a.id}">${t('common.delete')}</button>`}</div>`;
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/knowledge">${t('kb.manage')}</a>${icon('chevron-right', 12)}<span aria-current="page">${t('kb.edit')}</span></nav>
    <div class="page-head"><div><h1>${t('kb.edit')}</h1><div class="sub">${state} ${pubRev ? t('kb.publishedRevN', { n: a.publishedRev }) : t('kb.neverPublished')}</div></div></div>
    ${stale.length ? html`<p class="notice warn" role="status">${icon('alert-triangle', 16)} ${t('kb.staleNote', { features: staleLabel(app, a) })}</p>` : ''}
    ${form}${danger}${imgBox}${fbCard}${preview}${revTable}`;
}

const readForm = (form) => {
  const fd = new FormData(form);
  const content = {};
  for (const l of LANGS) content[l] = { title: fd.get(`${l}_title`) || '', summary: fd.get(`${l}_summary`) || '', body: fd.get(`${l}_body`) || '' };
  return { meta: { categoryId: fd.get('categoryId'), kind: fd.get('kind'), audience: fd.getAll('audience'), tags: String(fd.get('tags') || '').split(','), features: fd.getAll('features'), related: fd.getAll('related'), contextRoutes: String(fd.get('contextRoutes') || '').split(',').map((x) => x.trim()).filter(Boolean) }, content, note: fd.get('note') || '' };
};
const saveCurrent = (app) => {
  const form = document.getElementById('kb-form');
  if (!form || form.dataset.article === 'new') return { ok: true };
  const f = readForm(form);
  return app.run('kb.save', { articleId: form.dataset.article, ...f });
};

export const actions = {
  async kbSave(app, form, e) {
    const then = e?.submitter?.dataset?.then || 'save';
    const f = readForm(form);
    const { t } = app;
    if (form.dataset.article === 'new') {
      const r = app.run('kb.create', { categoryId: f.meta.categoryId, kind: f.meta.kind, audience: f.meta.audience, tags: f.meta.tags, features: f.meta.features, related: f.meta.related, contextRoutes: f.meta.contextRoutes, content: f.content, note: f.note });
      if (r.ok) { app.toast(t('kb.savedToast')); app.navigate(`#/knowledge/${r.result.id}`); }
      return;
    }
    const r = app.run('kb.save', { articleId: form.dataset.article, ...f });
    if (!r.ok) return;
    if (then === 'publish') {
      const p = app.run('kb.publish', { articleId: form.dataset.article });
      if (p.ok) app.toast(t('kb.publishedToast', { n: p.result.rev }));
    } else app.toast(t('kb.savedToast'));
  },
  async kbImageAdd(app, el) {
    const file = el.files?.[0];
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) { app.toast(app.t('err.file_too_large'), 'err'); return; }
    let dataUrl;
    try { dataUrl = await readFile(file); } catch { app.toast(app.t('err.invalid_doc'), 'err'); return; }
    if (!saveCurrent(app).ok) return;
    app.run('kb.imageAdd', { articleId: el.dataset.article, name: file.name, dataUrl });
  },
  kbInsert(app, el) {
    const ta = document.getElementById(lastBody || 'kb-mk-body') || document.getElementById('kb-mk-body');
    const snip = `\n![${el.dataset.name}](img:${el.dataset.id})\n`;
    const at = ta.selectionStart ?? ta.value.length;
    ta.value = ta.value.slice(0, at) + snip + ta.value.slice(at);
    ta.focus();
  },
  kbImageRemove(app, el) { if (saveCurrent(app).ok) app.run('kb.imageRemove', { imageId: el.dataset.id }); },
  kbUnpublish(app, el) { app.run('kb.unpublish', { articleId: el.dataset.article }); },
  kbRepublish(app, el) { const r = app.run('kb.publish', { articleId: el.dataset.article }); if (r.ok) app.toast(app.t('kb.publishedToast', { n: r.result.rev })); },
  kbDiscard(app, el) { app.run('kb.discardDraft', { articleId: el.dataset.article }); },
  kbReviewed(app, el) { if (saveCurrent(app).ok) { const r = app.run('kb.reviewed', { articleId: el.dataset.article }); if (r.ok) app.toast(app.t('kb.reviewedToast')); } },
  kbRestore(app, el) { app.run('kb.restore', { articleId: el.dataset.article, rev: Number(el.dataset.rev) }); },
  async kbDelete(app, el) {
    if (!(await app.confirm({ title: app.t('kb.deleteTitle'), body: app.t('kb.deleteMsg'), confirmLabel: app.t('common.delete'), danger: true }))) return;
    const r = app.run('kb.remove', { articleId: el.dataset.article });
    if (r.ok) app.navigate('#/knowledge');
  },
};
void needsUpdate;
