import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { statusBadge, pill } from '../components/badge.js';
import { diagramViewer, markerPanel, viewerActions, onAddAt, viewerState } from '../components/diagramViewer.js';
import { isDiagram, viewMode, markable, markerInfo, resolveTarget } from '../../domain/diagrams.js';

// Document-page section for diagrams: viewer, selected equipment and the table of marked equipment.
export function diagramSection(app, d, query = {}) {
  const { t, i18n } = app;
  if (!isDiagram(d) || !viewMode(d)) return null;
  const canEdit = app.can('uploadDocs');
  onAddAt(app, (docId, x, y) => addMarker(app, docId, x, y));
  const s = viewerState(d.id);
  const viewer = card({ title: t('dg.viewer'), icon: 'map', body: diagramViewer(app, d, { focus: query.marker || null }) });
  const today = app.clock.todayIso();
  const rows = (d.hotspots || []).map((h) => ({ h, i: markerInfo(app.repo, h, today) }));
  const table = rows.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('dg.marker')}</th><th>${t('dg.target')}</th><th>${t('common.status')}</th><th class="num">${t('dg.openWos')}</th><th class="num">${t('dg.openFaults')}</th><th></th></tr></thead><tbody>
      ${rows.map(({ h, i }) => html`<tr class="${s.sel === h.id ? 'row-current' : ''}"><td>${h.label || '—'}${h.carried ? html` ${pill(t('dg.carried'), 'warn')}` : ''}</td>
        <td>${i.missing ? html`<span class="muted">${t('dg.missing')}</span>` : html`<a class="mono" href="${i.href}">${i.code}</a> <span class="muted small">${i.name}</span>`}</td>
        <td>${i.status ? statusBadge(app, i.status) : '—'}</td><td class="num">${i.missing ? '—' : i18n.num(i.openWos.length)}</td><td class="num">${i.missing ? '—' : i18n.num(i.openFaults.length)}</td>
        <td class="nowrap">${h.x !== null ? html`<button class="btn btn-sm btn-ghost" type="button" data-action="dvSelect" data-id="${d.id}" data-marker="${h.id}">${t('dg.show')}</button>` : ''}
          ${canEdit ? html`<button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="dvEditMarker" data-id="${d.id}" data-marker="${h.id}" aria-label="${t('common.edit')}">${icon('pencil', 14)}</button><button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="dvRemoveMarker" data-id="${d.id}" data-marker="${h.id}" aria-label="${t('docs.remove')}">${icon('trash', 14)}</button>` : ''}</td></tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('dg.noMarkers')}</div>`;
  const addRef = canEdit && !markable(d) ? html`<button class="btn btn-sm" type="button" data-action="dvAddRef" data-id="${d.id}">${icon('plus', 14)}${t('dg.addRef')}</button>` : '';
  const marked = card({ title: `${t('dg.markedEquipment')} (${rows.length})`, icon: 'layers', actions: addRef, flush: true, body: table });
  const side = markable(d) ? card({ title: t('dg.selected'), icon: 'cpu', body: markerPanel(app, d, s.sel) }) : '';
  return { viewer, marked, side };
}

async function targetDialog(app, title, current = null) {
  const { t, repo } = app;
  const v = await app.form({ title, body: html`<p class="muted small">${t('dg.targetHelp')}</p>`, fields: [
    { name: 'code', label: t('docs.linkCode'), required: true, value: current ? (current.targetType === 'equipment' ? repo.get('equipment', current.targetId)?.assetCode : repo.get('positions', current.targetId)?.code) || '' : '' },
    { name: 'label', label: t('dg.label'), value: current?.label || '' }, { name: 'note', label: t('common.notes'), value: current?.note || '' }] });
  if (!v) return null;
  const target = resolveTarget(repo, v.code);
  if (!target) { app.toast(t('docs.linkNotFound'), 'err'); return null; }
  return { ...target, label: v.label, note: v.note };
}

async function addMarker(app, docId, x, y) {
  const v = await targetDialog(app, app.t('dg.addMarker'));
  if (!v) return;
  const r = app.run('doc.hotspotAdd', { docId, x, y, ...v });
  if (r.ok) { viewerState(docId).sel = r.result.id; app.toast(app.t('dg.added')); }
}

export const diagramActions = {
  ...viewerActions,
  async dvAddRef(app, el) {
    const v = await targetDialog(app, app.t('dg.addRef'));
    if (v && app.run('doc.hotspotAdd', { docId: el.dataset.id, ...v }).ok) app.toast(app.t('dg.added'));
  },
  async dvEditMarker(app, el) {
    const d = app.repo.get('documents', el.dataset.id);
    const m = d?.hotspots.find((x) => x.id === el.dataset.marker);
    if (!m) return;
    const v = await targetDialog(app, app.t('dg.editMarker'), m);
    if (v && app.run('doc.hotspotUpdate', { docId: d.id, markerId: m.id, changes: v }).ok) app.toast(app.t('dg.saved'));
  },
  async dvRemoveMarker(app, el) {
    if (!(await app.confirm({ title: app.t('dg.removeMarker'), body: app.t('dg.removeBody'), confirmLabel: app.t('docs.remove') }))) return;
    if (app.run('doc.hotspotRemove', { docId: el.dataset.id, markerId: el.dataset.marker }).ok) app.toast(app.t('dg.removed'));
  },
};

// Diagrams that mark a position or unit, for profile documentation tabs.
import { diagramsMarking } from '../../domain/diagrams.js';
export function diagramsOf(app, targetType, targetId) {
  const { t } = app;
  const list = diagramsMarking(app.repo, targetType, targetId, app.user);
  return card({ title: t('dg.onDiagrams'), icon: 'map', body: list.length
    ? html`<ul class="plain-list">${list.map(({ doc, markers }) => html`<li><a href="#/documents/${doc.id}">${doc.title}</a> ${doc.revision ? html`<span class="muted small">${t('docs.rev', { rev: doc.revision })}</span>` : ''}
      ${markers.map((m) => html` <a class="btn btn-sm btn-ghost" href="#/documents/${doc.id}?marker=${m.id}">${icon('map-pin', 14)}${t('dg.openMarker')}</a>`)}</li>`)}</ul>`
    : html`<p class="muted">${t('dg.noDiagrams')}</p>` });
}
