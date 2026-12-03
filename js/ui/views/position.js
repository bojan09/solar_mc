import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { statusBadge, statusInfo, pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { dataTable } from '../components/table.js';
import { crumbs, auditTimeline, hrefFor, notFound, editButton, editPosition, installationTable, byAtDesc } from './common.js';

export const title = (app, { id }) => app.repo.get('positions', id)?.code || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t } = app;
  const p = repo.get('positions', id);
  if (!p) return notFound(app);
  if (p.kind === 'site' || p.kind === 'block') { queueMicrotask(() => location.replace(hrefFor(p))); return ''; }
  const eq = H.currentEquipment(repo, p.id);
  const m = eq && repo.get('models', eq.modelId);
  const kids = H.childrenOf(repo, p.id);
  const tabs = [['overview', t('common.overview')], ...(kids.length ? [['contents', t('common.contents')]] : []), ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const statusBtn = eq && app.can('editRecords')
    ? html`<button class="btn btn-primary" type="button" data-action="changeStatus" data-id="${eq.id}">${icon('wrench', 16)}${t('profile.changeStatus')}</button>` : '';
  const head = html`${crumbs(app, p)}<div class="page-head"><div><h1 class="mono">${p.code}</h1><div class="sub">${pill(t(`kind.${p.kind}`), 'info')}<span>${p.name}</span>${eq ? statusBadge(app, eq.status) : ''}</div></div><div class="page-actions">${statusBtn}${editButton(app, p.id)}</div></div>${tabsNav(tabs, tab, `#/positions/${p.id}`)}`;
  if (tab === 'contents') return html`${head}${contents(app, p, kids)}`;
  if (tab === 'history') return html`${head}${history(app, p)}`;
  return html`${head}${overview(app, p, eq, m)}`;
}

function overview(app, p, eq, m) {
  const { repo, t, i18n } = app;
  const today = app.clock.todayIso();
  const inWarranty = eq && eq.warrantyEnd >= today;
  const unit = eq
    ? html`<dl class="dl">
      <dt>${t('common.manufacturer')}</dt><dd>${m.manufacturer}</dd>
      <dt>${t('common.model')}</dt><dd>${m.model}</dd>
      <dt>${t('common.serial')}</dt><dd><a class="mono" href="#/units/${eq.id}">${eq.serial}</a></dd>
      <dt>${t('common.status')}</dt><dd>${statusBadge(app, eq.status)}</dd>
      <dt>${t('common.installed')}</dt><dd>${i18n.date(H.currentInstallation(repo, p.id).from)}</dd>
      <dt>${t('common.warrantyUntil')}</dt><dd>${i18n.date(eq.warrantyEnd)} ${pill(inWarranty ? t('common.inWarranty') : t('common.outOfWarranty'), inWarranty ? 'ok' : 'neutral')}</dd>
      <dt>${t('common.purchaseCost')}</dt><dd class="mono">${i18n.money(eq.purchaseCost)}</dd></dl>`
    : html`<div class="empty-state">${t('profile.noUnit')}</div>`;
  const specs = [];
  const add = (k, v) => specs.push(html`<dt>${k}</dt><dd>${v}</dd>`);
  const c = H.countByKind(repo, p.id);
  if (p.kind === 'inverter' && m) { add(t('profile.ratedKw'), `${m.ratedKw} kW`); add(t('profile.mppts'), m.mppts); }
  if (p.kind === 'inverter' || p.kind === 'mppt' || p.kind === 'string') {
    add(t('profile.dcKwp'), `${i18n.num(H.kwp(repo, p.id), { maximumFractionDigits: 2 })} kWp`);
    if (c.string && p.kind !== 'string') add(t('profile.strings'), c.string);
    if (c.module) add(t('profile.modules'), c.module);
  }
  if (p.kind === 'module' && m) {
    add(t('profile.moduleWp'), `${m.wp} Wp`);
    if (eq.flashPmax) add(t('profile.flashPmax'), `${i18n.num(eq.flashPmax, { minimumFractionDigits: 1 })} W`);
  }
  add(t('common.notes'), p.notes || '—');
  return html`<div class="grid-2">${card({ title: t('profile.installedUnit'), icon: 'cpu', body: unit })}${card({ title: t('profile.specs'), icon: 'zap', body: html`<dl class="dl">${specs}</dl>` })}</div>`;
}

function contents(app, p, kids) {
  const { repo, t, i18n } = app;
  const rows = kids.map((k) => {
    const e = H.currentEquipment(repo, k.id);
    return { id: k.id, kind: k.kind, code: k.code, name: k.name, status: e?.status || null, kwp: H.kwp(repo, k.id) };
  });
  const cols = [
    { key: 'code', label: t('common.code'), render: (r) => html`<a class="mono" href="#/positions/${r.id}">${r.code}</a>` },
    { key: 'name', label: t('common.name') },
    { key: 'kind', label: t('common.kind'), text: (r) => t(`kind.${r.kind}`) },
    { key: 'status', label: t('common.status'), text: (r) => (r.status ? statusInfo(app, r.status).label : ''), render: (r) => (r.status ? statusBadge(app, r.status) : '—') },
    { key: 'kwp', label: 'kWp', num: true, render: (r) => i18n.num(r.kwp, { maximumFractionDigits: 2 }) },
  ];
  const id = `contents-${p.id}`;
  return html`<section class="card flush">${dataTable(app, { id, columns: cols, rows, state: app.tableState(id, { sort: 'code' }) })}</section>`;
}

function history(app, p) {
  const { repo, t } = app;
  const ins = repo.all('installations').filter((i) => i.positionId === p.id);
  const ids = new Set([p.id, ...ins.map((i) => i.equipmentId)]);
  const entries = repo.all('audit').filter((a) => ids.has(a.entityId) || a.positionId === p.id).sort(byAtDesc);
  return html`<div class="grid-2">${card({ title: t('profile.installHistory'), icon: 'layers', body: installationTable(app, ins, 'unit') })}${card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, entries) })}</div>`;
}

export const actions = {
  async changeStatus(app, el) {
    const { t } = app;
    const eq = app.repo.get('equipment', el.dataset.id);
    const values = await app.form({
      title: t('profile.changeStatus'),
      fields: [
        { name: 'status', label: t('profile.newStatus'), type: 'select', required: true, placeholder: t('common.choose'),
          options: app.settings().statuses.filter((s) => s.id !== eq.status).map((s) => ({ value: s.id, label: statusInfo(app, s.id).label })) },
        { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
      ],
    });
    if (!values) return;
    const r = app.run('equipment.setStatus', { equipmentId: eq.id, status: values.status, reason: values.reason });
    if (r.ok) app.toast(t('profile.statusChanged'));
  },
  edit: (app, el) => editPosition(app, el.dataset.id),
};
