import { relationsCard } from '../components/relations.js';
import { conditionPanel, latestRatingBadge } from './faultCommon.js';
import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { statusBadge, statusInfo, pill } from '../components/badge.js';
import { tabsNav } from '../components/tabs.js';
import { dataTable } from '../components/table.js';
import { lifecycleEvents } from '../../domain/lifecycle.js';
import { crumbs, auditTimeline, hrefFor, notFound, editButton, editPosition, installationTable, byAtDesc, woTable, qrPanel, lifecycleList, qrButton } from './common.js';
import { documentsPanel } from './documents.js';
import { diagramsOf } from './diagramPanel.js';
import { pmPanel } from './common.js';
import { specsCard } from './catalogCommon.js';
import { positionTopology } from './topology.js';
import { inspectionTable, newInspectionDialog } from './inspections.js';
import { PM_TARGET_KINDS } from '../../domain/pm.js';
import { INS_TARGET_KINDS } from '../../domain/inspections.js';
import { replaceDialog, installDialog } from './equipmentActions.js';
import { isStation } from '../../domain/stations.js';

const UNIT_KINDS = ['inverter', 'module', 'device'];

export const title = (app, { id }) => app.repo.get('positions', id)?.code || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t } = app;
  const p = repo.get('positions', id);
  if (!p) return notFound(app);
  if (p.kind === 'site' || p.kind === 'block') { queueMicrotask(() => location.replace(hrefFor(p))); return ''; }
  if (isStation(repo, p)) { queueMicrotask(() => location.replace(`#/stations/${p.id}${location.hash.includes('?') ? `?${location.hash.split('?')[1]}` : ''}`)); return ''; }
  const eq = H.currentEquipment(repo, p.id);
  const m = eq && repo.get('models', eq.modelId);
  const kids = H.childrenOf(repo, p.id);
  const tabs = [['overview', t('common.overview')], ...(kids.length ? [['contents', t('common.contents')]] : []), ['workorders', t('wo.workOrders')], ['condition', t('flt.historyTab')],
    ...(eq ? [['lifecycle', t('lifecycle.title')]] : []), ...(PM_TARGET_KINDS.includes(p.kind) ? [['pm', t('pm.tab')]] : []), ...(INS_TARGET_KINDS.includes(p.kind) ? [['inspections', t('nav.inspections')]] : []),
    ['topology', t('topo.tab')], ['documents', t('docs.title')], ['qr', t('qr.title')], ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const btns = [];
  if (app.can('reportFault')) btns.push(html`<a class="btn btn-primary" href="#/faults/new?position=${p.id}">${icon('alert-triangle', 16)}${t('profile.reportFault')}</a>`);
  if (eq && app.can('editRecords')) btns.push(html`<button class="btn" type="button" data-action="changeStatus" data-id="${eq.id}">${icon('wrench', 16)}${t('profile.changeStatus')}</button>`);
  if (UNIT_KINDS.includes(p.kind) && eq) btns.push(html`<button class="btn" type="button" data-action="replace" data-id="${p.id}">${icon('repeat', 16)}${t('profile.replace')}</button>`);
  if (UNIT_KINDS.includes(p.kind) && !eq) btns.push(html`<button class="btn" type="button" data-action="install" data-id="${p.id}">${icon('plus', 16)}${t('profile.install')}</button>`);
  btns.push(qrButton(app, `#/positions/${p.id}`, 'position', p));
  btns.push(editButton(app, p.id));
  const head = html`${crumbs(app, p)}<div class="page-head"><div><h1 class="mono">${p.code}</h1><div class="sub">${pill(t(`kind.${p.kind}`), 'info')}<span>${p.name}</span>${eq ? statusBadge(app, eq.status) : statusBadge(app, 'empty')}${eq ? latestRatingBadge(app, eq.id) : ''}</div></div><div class="page-actions">${btns}</div></div>${tabsNav(tabs, tab, `#/positions/${p.id}`)}`;
  let body;
  if (tab === 'contents') body = contents(app, p, kids);
  else if (tab === 'condition') body = conditionPanel(app, p.id, eq?.id || null);
  else if (tab === 'workorders') {
    const ids = new Set(H.subtree(repo, p.id).map((x) => x.id));
    body = woTable(app, repo.where('workOrders', (w) => ids.has(w.positionId)), `pos-wo-${p.id}`);
  } else if (tab === 'lifecycle') body = card({ title: t('lifecycle.title'), icon: 'history', body: lifecycleList(app, lifecycleEvents(repo, eq.id)) });
  else if (tab === 'documents') body = html`${documentsPanel(app, 'position', p.id)}${diagramsOf(app, 'position', p.id)}`;
  else if (tab === 'pm') body = pmPanel(app, p.id);
  else if (tab === 'topology') body = positionTopology(app, p);
  else if (tab === 'inspections') {
    const ids = new Set(H.subtree(repo, p.id).map((x) => x.id));
    const add = app.can('assignWO') ? html`<div class="btn-row" style="margin-top:0"><button class="btn btn-primary" type="button" data-action="inspect" data-id="${p.id}">${icon('plus', 16)}${t('ins.new')}</button></div>` : '';
    body = html`${add}${inspectionTable(app, repo.where('inspections', (i) => ids.has(i.positionId)), `pos-ins-${p.id}`)}`;
  }
  else if (tab === 'qr') body = qrPanel(app, 'position', p, t('qr.positionHelp'));
  else if (tab === 'history') body = history(app, p);
  else body = overview(app, p, eq, m);
  return html`${head}${body}`;
}

function overview(app, p, eq, m) {
  const { repo, t, i18n } = app;
  const inWarranty = eq && eq.warrantyEnd >= app.clock.todayIso();
  const unit = eq
    ? html`<dl class="dl">
      <dt>${t('common.manufacturer')}</dt><dd>${m.manufacturer}</dd>
      <dt>${t('common.model')}</dt><dd>${m.model}</dd>
      <dt>${t('catalog.assetId')}</dt><dd><a class="mono" href="#/units/${eq.id}">${eq.assetCode || '—'}</a></dd>
      <dt>${t('common.serial')}</dt><dd class="mono">${eq.serial}</dd>
      <dt>${t('common.status')}</dt><dd>${statusBadge(app, eq.status)}</dd>
      <dt>${t('common.installed')}</dt><dd>${i18n.date(H.currentInstallation(repo, p.id).from)}</dd>
      <dt>${t('common.warrantyUntil')}</dt><dd>${i18n.date(eq.warrantyEnd)} ${pill(inWarranty ? t('common.inWarranty') : t('common.outOfWarranty'), inWarranty ? 'ok' : 'neutral')}</dd>
      <dt>${t('common.purchaseCost')}</dt><dd class="mono">${i18n.money(eq.purchaseCost)}</dd></dl>`
    : html`<div class="empty-state">${t('profile.noUnit')}</div>`;
  const specs = [];
  const add = (k, v) => specs.push(html`<dt>${k}</dt><dd>${v}</dd>`);
  const c = H.countByKind(repo, p.id);
  if (p.kind === 'inverter' && m) { add(t('profile.ratedKw'), `${m.ratedKw} kW`); add(t('profile.mppts'), m.mppts); }
  if (['inverter', 'mppt', 'string'].includes(p.kind)) {
    add(t('profile.dcKwp'), `${i18n.num(H.kwp(repo, p.id), { maximumFractionDigits: 2 })} kWp`);
    if (c.string && p.kind !== 'string') add(t('profile.strings'), c.string);
    if (c.module) add(t('profile.modules'), c.module);
  }
  if (p.kind === 'module' && m) {
    add(t('profile.moduleWp'), `${m.wp} Wp`);
    if (eq.flashPmax) add(t('profile.flashPmax'), `${i18n.num(eq.flashPmax, { minimumFractionDigits: 1 })} W`);
  }
  add(t('common.notes'), p.notes || '—');
  const unitCard = card({ title: t('profile.installedUnit'), icon: 'cpu', body: unit });
  if (p.kind === 'device') return html`${relationsCard(app, p.id)}<div class="grid-2">${unitCard}${eq ? specsCard(app, m, eq) : card({ title: t('catalog.specs'), icon: 'sliders', body: html`<p class="muted">${t('profile.noUnit')}</p>` })}</div>`;
  return html`<div class="grid-2">${unitCard}${card({ title: t('profile.specs'), icon: 'zap', body: html`<dl class="dl">${specs}</dl>` })}</div>${relationsCard(app, p.id)}${eq ? specsCard(app, m, eq) : ''}`;
}

function contents(app, p, kids) {
  const { repo, t, i18n } = app;
  const rows = kids.map((k) => {
    const e = H.currentEquipment(repo, k.id);
    return { id: k.id, kind: k.kind, code: k.code, name: k.name, status: e?.status || (UNIT_KINDS.includes(k.kind) ? 'empty' : null), kwp: H.kwp(repo, k.id) };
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
    const pos = H.currentPosition(app.repo, eq.id);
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
    if (!r.ok) return;
    app.toast(t('profile.statusChanged'));
    const f = r.result?.followUp;
    if (f === 'auto') app.toast(t('wo.autoCreated', { number: r.result.woNumber }));
    if (f === 'existing') app.toast(t('wo.existing'));
    if (f === 'ask' && pos && app.can('createWO') && await app.confirm({ title: t('wo.askCreate'), body: t('wo.askCreateBody'), confirmLabel: t('wo.create') })) {
      app.navigate(`#/work-orders/new?position=${pos.id}`);
    }
  },
  replace: (app, el) => replaceDialog(app, el.dataset.id),
  install: (app, el) => installDialog(app, el.dataset.id),
  edit: (app, el) => editPosition(app, el.dataset.id),
  inspect: (app, el) => newInspectionDialog(app, el.dataset.id),
};
