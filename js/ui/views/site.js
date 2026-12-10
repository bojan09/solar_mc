import { structureTree } from '../components/structureTree.js';
import { siteDiagrams } from './siteDiagrams.js';
import { donut, barChart } from '../components/charts.js';
import { faultDistribution, maintenanceHistory } from '../../domain/reliability.js';
import { presetRange } from '../../domain/costs.js';
import { costCard } from './costs.js';
import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { kpiTile, card } from '../components/cards.js';
import { lossCard } from '../lossUi.js';
import { productionPanel } from '../productionUi.js';
import { contactsCard } from './contacts.js';
import { directionsUrl } from '../../domain/geo.js';
import { orderedCounts } from '../components/badge.js';
import { statusPanel } from '../components/statusPanel.js';
import { tabsNav } from '../components/tabs.js';
import { crumbs, auditTimeline, notFound, editButton, editPosition, invertersTable, blocksTable, byAtDesc, qrPanel, qrButton } from './common.js';
import { documentsPanel } from './documents.js';
import { plantSummary } from '../../domain/plants.js';
import { plantTopology } from './topology.js';
import { plantStatusBadge, plantDialog } from './plantCommon.js';
import { pmPanel } from './common.js';
import { inspectionTable, newInspectionDialog } from './inspections.js';

export const title = (app, { id }) => app.repo.get('positions', id)?.name || app.t('notfound.title');

export function render(app, { id }, query) {
  const { repo, t } = app;
  const s = repo.get('positions', id);
  if (!s || s.kind !== 'site') return notFound(app);
  const tabs = [['overview', t('common.overview')], ['production', t('prod.title')], ['structure', t('tree.title')], ['diagrams', t('conn.diagrams')], ['blocks', t('dash.blocks')], ['inverters', t('dash.inverters')], ['topology', t('topo.tab')], ['pm', t('pm.tab')], ['inspections', t('nav.inspections')], ['documents', t('docs.title')], ['qr', t('qr.title')], ['history', t('common.history')]];
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const head = html`${crumbs(app, s)}<div class="page-head"><div><h1>${s.name}</h1><div class="sub"><span class="mono">${s.code}</span>${plantStatusBadge(app, s.status || 'operational')}${icon('map-pin', 14)}<span>${s.city}</span></div></div><div class="page-actions">${qrButton(app, `#/sites/${s.id}`, 'position', s)}${editButton(app, s.id)}</div></div>${tabsNav(tabs, tab, `#/sites/${s.id}`)}`;
  let body;
  if (tab === 'blocks') body = blocksTable(app, s.id);
  else if (tab === 'structure') body = card({ title: t('tree.title'), icon: 'layers', body: html`<p class="muted small">${t('tree.sub')}</p>${structureTree(app, s.id)}` });
  else if (tab === 'diagrams') body = siteDiagrams(app, s);
  else if (tab === 'inverters') body = invertersTable(app, s.id, `site-inv-${s.id}`);
  else if (tab === 'documents') body = documentsPanel(app, 'position', s.id);
  else if (tab === 'pm') body = pmPanel(app, s.id);
  else if (tab === 'topology') body = plantTopology(app, s, query);
  else if (tab === 'inspections') {
    const add = app.can('assignWO') ? html`<div class="btn-row" style="margin-top:0"><button class="btn btn-primary" type="button" data-action="inspect" data-id="${s.id}">${icon('plus', 16)}${t('ins.new')}</button></div>` : '';
    body = html`${add}${inspectionTable(app, repo.where('inspections', (i) => i.siteId === s.id), `site-ins-${s.id}`)}`;
  }
  else if (tab === 'qr') body = qrPanel(app, 'position', s, t('qr.positionHelp'));
  else if (tab === 'production') body = productionPanel(app, s);
  else if (tab === 'history') body = card({ title: t('common.history'), icon: 'activity', body: auditTimeline(app, repo.all('audit').filter((a) => a.siteId === s.id).sort(byAtDesc)) });
  else body = html`${overview(app, s)}${costCard(app, { site: s.id })}`;
  return html`${head}${body}`;
}

function overview(app, s) {
  const { repo, t, i18n } = app;
  const sum = plantSummary(repo, s.id);
  const k = (x) => sum.kinds[x] || 0;
  const inv = orderedCounts(app, H.statusCounts(repo, s.id, 'inverter'));
  const kw = (v) => i18n.num(v, { maximumFractionDigits: 0 });
  const map = html`${s.lat != null && s.lng != null ? html` <a href="#/map">${t('plant.map')}</a> · <a href="${directionsUrl(s)}" target="_blank" rel="noopener">${t('map.directions')}</a>` : ''}${app.can('editRecords') ? html` · <a href="#/map?set=${s.id}">${t(s.lat != null ? 'map.changeLocation' : 'map.setLocation')}</a>` : ''}`;
  const ratio = sum.acKw ? i18n.num(sum.dcKwp / sum.acKw, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';
  const people = sum.personnel.length
    ? html`<ul class="plain-list">${sum.personnel.map((u) => html`<li>${app.can('viewEmployees') ? html`<a href="#/employees/${u.id}">${u.name}</a>` : u.name} <span class="muted small">· ${t(`role.${u.role}`)}${u.phone ? ` · ${u.phone}` : ''}</span></li>`)}</ul>`
    : html`<p class="muted">${t('plant.noPersonnel')}</p>`;
  const photos = sum.photos.length
    ? html`<div class="thumbs">${sum.photos.slice(0, 8).map((d) => html`<button type="button" class="thumb-btn" data-action="docOpen" data-id="${d.id}" aria-label="${d.name}"><img src="${d.dataUrl}" alt="${d.name}" loading="lazy"></button>`)}</div>`
    : html`<p class="muted">${t('plant.noPhotos')}</p>`;
  const dist = faultDistribution(repo, s.id);
  const FAULT_TONE = { electrical: 'info', mechanical: 'warn', communication: 'neutral', environmental: 'ok', safety: 'danger', other: 'neutral' };
  const distCard = card({ title: t('plant.faultDist'), icon: 'alert-triangle', actions: html`<a href="#/faults?site=${s.id}">${t('common.viewAll')}</a>`, body: dist.length
    ? html`<div class="donut-wrap">${donut(dist.map((d) => ({ label: t(`wo.categories.${d.key}`), value: d.value, tone: FAULT_TONE[d.key] || 'neutral' })), { center: i18n.num(dist.reduce((a, d) => a + d.value, 0)), sub: t('plant.faults') })}
      <ul class="legend">${dist.map((d) => html`<li><span class="sw" style="background:var(--${FAULT_TONE[d.key] || 'neutral'})"></span>${t(`wo.categories.${d.key}`)} <b>${i18n.num(d.value)}</b></li>`)}</ul></div>`
    : html`<p class="muted">${t('plant.noFaults')}</p>` });
  const hist = maintenanceHistory(repo, s.id, presetRange('last12', app.clock.todayIso()).from, app.clock.todayIso());
  const histCard = card({ title: t('plant.maintHistory'), icon: 'wrench', actions: html`<a href="#/reliability?site=${s.id}">${t('plant.reliability')}</a>`, body: barChart(hist.map((h) => ({ label: h.month, short: h.month.slice(5), values: [h.preventive, h.corrective] })), { series: [{ tone: 'ok', label: t('wo.types.preventive') }, { tone: 'warn', label: t('wo.types.corrective') }], fmt: (n) => i18n.num(n), empty: t('plant.noHistory') }) });
  return html`<section class="kpi-grid" aria-label="${t('plant.figures')}">
    ${kpiTile({ label: t('plant.dc'), value: `${kw(sum.dcKwp)} kWp`, icon: 'sun' })}
    ${kpiTile({ label: t('plant.ac'), value: `${kw(sum.acKw)} kW`, icon: 'zap' })}
    ${kpiTile({ label: t('dash.blocks'), value: i18n.num(k('block')), icon: 'layers', href: `#/sites/${s.id}?tab=blocks` })}
    ${kpiTile({ label: t('dash.inverters'), value: i18n.num(k('inverter')), icon: 'cpu', href: `#/sites/${s.id}?tab=inverters` })}
    ${kpiTile({ label: t('plant.strings'), value: k('string') ? i18n.num(k('string')) : '—', icon: 'grid' })}
    ${kpiTile({ label: t('dash.modules'), value: k('module') ? i18n.num(k('module')) : '—', icon: 'grid', sub: k('module') ? t('dash.modulesSub') : t('sites.notTracked') })}
    ${kpiTile({ label: t('catalog.otherEquipment'), value: i18n.num(k('device')), icon: 'sliders', href: `#/equipment?tab=register&site=${s.id}` })}
  </section>
  ${lossCard(app, s.id)}
  ${contactsCard(app, s.id)}
  <div class="grid-2">
    ${card({ title: t('plant.details'), icon: 'map-pin', actions: plantStatusBadge(app, s.status || 'operational'), body: html`<dl class="dl">
      <dt>${t('plant.code')}</dt><dd class="mono">${s.code}</dd>
      <dt>${t('common.address')}</dt><dd>${[s.address, s.city].filter(Boolean).join(', ') || '—'}</dd>
      <dt>${t('common.coordinates')}</dt><dd><span class="mono">${s.lat ?? '—'}, ${s.lng ?? '—'}</span>${map}</dd>
      <dt>${t('common.commissioned')}</dt><dd>${i18n.date(s.commissionedAt)}</dd>
      <dt>${t('common.description')}</dt><dd>${s.description || '—'}</dd></dl>` })}
    ${card({ title: t('plant.technical'), icon: 'zap', body: html`<dl class="dl">
      <dt>${t('plant.dcac')}</dt><dd class="mono">${kw(sum.dcKwp)} kWp / ${kw(sum.acKw)} kW · ${ratio}</dd>
      <dt>${t('plant.units')}</dt><dd>${i18n.num(sum.units)}${sum.emptySlots ? html` <span class="badge badge-warn">${t('plant.emptySlots', { n: sum.emptySlots })}</span>` : ''}</dd>
      <dt>${t('plant.mounting')}</dt><dd>${s.mounting ? t(`plant.mountings.${s.mounting}`) : '—'}</dd>
      <dt>${t('plant.gridPoint')}</dt><dd>${s.gridPoint || '—'}</dd>
      <dt>${t('plant.voltageLevel')}</dt><dd>${s.voltageLevel || '—'}</dd>
      <dt>${t('plant.exportLimit')}</dt><dd class="mono">${s.exportLimitKw != null ? `${kw(s.exportLimitKw)} kW` : '—'}</dd>
      <dt>${t('plant.dso')}</dt><dd>${s.dso || '—'}</dd></dl>` })}
  </div>
  <div class="grid-2">
    ${card({ title: t('dash.statusTitle'), icon: 'zap', body: statusPanel(app, inv, t('dash.inverters')) })}
    ${card({ title: t('plant.personnel'), icon: 'user', actions: app.can('viewEmployees') ? html`<a href="#/employees">${t('plant.manageOnProfiles')}</a>` : '', body: people })}
  </div>
  <div class="grid-2">${distCard}${histCard}</div>
  ${card({ title: t('plant.photos'), icon: 'image', actions: html`<a href="#/sites/${s.id}?tab=documents">${t('plant.allDocuments')}</a>`, body: photos })}`;
}

export const actions = {
  inspect: (app, el) => newInspectionDialog(app, el.dataset.id), edit: (app, el) => plantDialog(app, el.dataset.id) };
