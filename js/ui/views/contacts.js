// V5.3 Contacts: outside people and organisations per plant, emergency first, one tap to call.
import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { CONTACT_KINDS, byPriority, servesSite, telHref, forSite } from '../../domain/contacts.js';

export const title = (app) => app.t('ct.title');
const go = (app, q) => app.navigate(`#/contacts?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`);
const sitesOf = (repo) => repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));

// One contact as a card row: name, organisation, type, plants, call buttons.
export function contactRow(app, c, { edit = false, compact = false } = {}) {
  const { t, repo } = app;
  const kindLabel = t(`ct.kinds.${c.kind}`);
  const org = c.organisation && !kindLabel.toLowerCase().includes(c.organisation.toLowerCase()) ? c.organisation : '';
  const plants = c.siteIds?.length ? c.siteIds.map((id) => repo.get('positions', id)?.code).filter(Boolean).join(', ') : t('ct.allSites');
  return html`<li class="ct-row${c.emergency ? ' is-emergency' : ''}">
    <div class="ct-main"><div class="ct-name">${c.emergency ? html`<span class="badge badge-danger">${t('ct.emergency')}</span> ` : ''}<b>${c.name}</b></div>
      <div class="muted small">${kindLabel}${org ? ` · ${org}` : ''}${compact ? '' : ` · ${plants}`}</div>
      ${!compact && c.notes ? html`<div class="small ct-notes">${c.notes}</div>` : ''}</div>
    <div class="ct-actions">
      ${c.phone ? html`<a class="btn btn-sm btn-primary" href="${telHref(c.phone)}">${icon('phone', 14)}<span>${c.phone}</span></a>` : ''}
      ${!compact && c.phone2 ? html`<a class="btn btn-sm" href="${telHref(c.phone2)}">${icon('phone', 14)}<span>${c.phone2}</span></a>` : ''}
      ${!compact && c.email ? html`<a class="btn btn-sm" href="mailto:${c.email}">${icon('send', 14)}<span class="sr-only">${t('ct.email')}</span>${c.email}</a>` : ''}
      ${edit ? html`<button class="btn btn-sm" type="button" data-action="ctEdit" data-id="${c.id}">${icon('pencil', 14)}<span class="sr-only">${t('ct.edit')}</span></button>
        <button class="btn btn-sm" type="button" data-action="ctRemove" data-id="${c.id}">${icon('trash', 14)}<span class="sr-only">${t('ct.remove')}</span></button>` : ''}
    </div></li>`;
}

// Plant page / work order: the contacts for one plant (emergency first).
export function contactsCard(app, siteId, { limit = 12, compact = false } = {}) {
  const { t } = app;
  const list = forSite(app.repo, siteId);
  return card({ title: t('ct.cardTitle'), icon: 'phone', actions: html`<a href="#/contacts?site=${siteId}">${t('ct.all')}</a>`,
    body: list.length ? html`<ul class="ct-list">${list.slice(0, limit).map((c) => contactRow(app, c, { compact }))}</ul>` : html`<p class="muted">${t('ct.noneSite')}</p>` });
}

export function render(app, _, query) {
  const { t, repo } = app;
  const sites = sitesOf(repo);
  const site = sites.some((s) => s.id === query.site) ? query.site : '';
  const kind = CONTACT_KINDS.includes(query.kind) ? query.kind : '';
  const edit = app.can('editRecords');
  const list = repo.where('contacts', (c) => !c.archived && (!site || servesSite(c, site)) && (!kind || c.kind === kind)).sort(byPriority);
  return html`<div class="page-head"><div><h1>${t('ct.title')}</h1><div class="sub">${t('ct.sub')}</div></div>
    <div class="page-actions">${edit ? html`<button class="btn btn-primary" type="button" data-action="ctEdit">${icon('plus', 16)}${t('ct.add')}</button>` : ''}</div></div>
  <div class="wo-filters"><select class="select" id="ct-site" data-change="ctFilter" data-k="site" aria-label="${t('common.site')}"><option value="">${t('ct.allSites')}</option>${sites.map((s) => html`<option value="${s.id}" ${s.id === site ? 'selected' : ''}>${s.code} · ${s.name}</option>`)}</select>
    <select class="select" id="ct-kind" data-change="ctFilter" data-k="kind" aria-label="${t('ct.kind')}"><option value="">${t('rel.all')}</option>${CONTACT_KINDS.map((k) => html`<option value="${k}" ${k === kind ? 'selected' : ''}>${t(`ct.kinds.${k}`)}</option>`)}</select></div>
  <section class="card">${list.length ? html`<ul class="ct-list" id="ct-list">${list.map((c) => contactRow(app, c, { edit }))}</ul>` : html`<div class="empty-state">${t('ct.none')}</div>`}</section>`;
}

const cur = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));

export const actions = {
  ctFilter(app, el) { go(app, { ...cur(), [el.dataset.k]: el.value }); },
  async ctEdit(app, el) {
    const { t, repo } = app;
    const c = el.dataset.id ? repo.get('contacts', el.dataset.id) : null;
    const site = c ? (c.siteIds?.[0] || '') : (cur().site || '');
    const v = await app.form({
      title: c ? t('ct.edit') : t('ct.add'), submitLabel: t('common.save'),
      fields: [
        { name: 'kind', label: t('ct.kind'), type: 'select', required: true, value: c?.kind || 'other', options: CONTACT_KINDS.map((k) => ({ value: k, label: t(`ct.kinds.${k}`) })) },
        { name: 'name', label: t('ct.name'), required: true, value: c?.name || '' },
        { name: 'organisation', label: t('ct.organisation'), value: c?.organisation || '' },
        { name: 'phone', label: t('ct.phone'), type: 'tel', value: c?.phone || '' },
        { name: 'siteId', label: t('ct.forPlants'), type: 'select', value: site, options: [{ value: '', label: t('ct.allSites') }, ...sitesOf(repo).map((s) => ({ value: s.id, label: `${s.code} · ${s.name}` }))] },
        { name: 'emergency', label: t('ct.emergencyLabel'), type: 'select', value: c?.emergency ? '1' : '', options: [{ value: '', label: '—' }, { value: '1', label: t('ct.emergency') }] },
        { name: 'phone2', label: t('ct.phone2'), type: 'tel', value: c?.phone2 || '', advanced: true },
        { name: 'email', label: t('ct.email'), type: 'email', value: c?.email || '', advanced: true },
        { name: 'notes', label: t('ct.notes'), type: 'textarea', value: c?.notes || '', advanced: true },
      ],
    });
    if (!v) return;
    // A contact kept for several plants keeps them unless the person picks one plant or "all".
    const siteIds = c && c.siteIds?.length > 1 && v.siteId === site ? c.siteIds : v.siteId ? [v.siteId] : [];
    const r = app.run('contact.save', { id: c?.id, kind: v.kind, name: v.name, organisation: v.organisation, phone: v.phone, phone2: v.phone2, email: v.email, notes: v.notes, siteIds, emergency: v.emergency === '1' });
    if (r.ok) { app.toast(t('ct.saved')); app.renderMain(); }
  },
  async ctRemove(app, el) {
    const { t } = app;
    const c = app.repo.get('contacts', el.dataset.id);
    if (!c || !(await app.confirm({ title: t('ct.remove'), body: c.name, confirmLabel: t('ct.remove'), danger: true }))) return;
    if (app.run('contact.remove', { id: c.id }).ok) { app.toast(t('ct.removed')); app.renderMain(); }
  },
};
