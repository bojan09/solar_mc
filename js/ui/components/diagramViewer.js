import { html, raw } from '../html.js';
import { icon } from '../icons.js';
import { viewMode, markable, markerInfo } from '../../domain/diagrams.js';
import { parseDxf, flatten, toSvg } from '../../core/dxf.js';
import { statusBadge, pill } from './badge.js';

// V2.5 P3 diagram viewer. State per diagram lives here (zoom, pan, selection, edit mode) so it survives re-renders.
// Pointer, wheel and keyboard handling is delegated from the document, so it works on freshly rendered markup.
const state = new Map();
const st = (id) => { if (!state.has(id)) state.set(id, { k: 1, x: 0, y: 0, sel: null, edit: false, fit: false }); return state.get(id); };
export const viewerState = st;
const MIN = 0.25, MAX = 12;
let appRef = null;

// ---- content ----
const decodeText = (dataUrl) => { const b = atob(dataUrl.slice(dataUrl.indexOf(',') + 1)); const u = Uint8Array.from(b, (c) => c.charCodeAt(0)); return new TextDecoder('utf-8').decode(u); };
const svgCache = new Map();
function dxfSvg(d) {
  if (!svgCache.has(d.id)) {
    try {
      const world = flatten(parseDxf(decodeText(d.dataUrl)));
      svgCache.set(d.id, { svg: toSvg(world, { maxEntities: 60000 }).replace(/ width="\d+" height="\d+"/, ' width="100%"'), truncated: world.length > 60000 });
    } catch { svgCache.set(d.id, { error: true }); }
  }
  return svgCache.get(d.id);
}
const blobCache = new Map();
export function pdfUrl(d) {
  if (!blobCache.has(d.id)) {
    const [head, b64] = d.dataUrl.split(',');
    blobCache.set(d.id, URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: /:(.*?);/.exec(head)?.[1] || 'application/pdf' })));
  }
  return blobCache.get(d.id);
}

const tf = (s) => `translate(${s.x}px, ${s.y}px) scale(${s.k})`;
function pins(app, d, s) {
  const today = app.clock.todayIso();
  return (d.hotspots || []).filter((h) => h.x !== null && h.x !== undefined).map((h) => {
    const info = markerInfo(app.repo, h, today);
    const bad = info.missing ? ' dv-missing' : info.openFaults?.length ? ' dv-fault' : info.openWos?.length ? ' dv-wo' : '';
    const label = h.label || info.code || app.t('dg.missing');
    return html`<button type="button" class="dv-pin${bad}${s.sel === h.id ? ' dv-sel' : ''}${h.carried ? ' dv-carried' : ''}" style="left:${h.x * 100}%;top:${h.y * 100}%" data-action="dvSelect" data-id="${d.id}" data-marker="${h.id}" aria-label="${label}" title="${label}"><span class="dv-dot"></span><span class="dv-tag">${label}</span></button>`;
  });
}

// Detail panel for the selected marker: identification and maintenance state, with the profile link.
export function markerPanel(app, d, markerId) {
  const { t, i18n } = app;
  const h = (d.hotspots || []).find((x) => x.id === markerId);
  if (!h) return html`<p class="muted">${t('dg.pickMarker')}</p>`;
  const i = markerInfo(app.repo, h, app.clock.todayIso());
  if (i.missing) return html`<p class="muted">${t('dg.missing')}</p>`;
  return html`<div class="dv-card"><h3 class="mono">${i.code}</h3><p>${i.name}${i.station ? html` ${pill(t('stn.station'), 'info')}` : ''}</p>
    <dl class="dl"><dt>${t('common.model')}</dt><dd>${i.model || '—'}</dd><dt>${t('common.serial')}</dt><dd class="mono">${i.serial || '—'}</dd>
      <dt>${t('common.status')}</dt><dd>${i.status ? statusBadge(app, i.status) : '—'}</dd>
      <dt>${t('dg.openWos')}</dt><dd>${i.openWos.length ? html`<ul class="plain-list">${i.openWos.slice(0, 5).map((w) => html`<li><a class="mono" href="#/work-orders/${w.id}">${w.number}</a> ${w.title}</li>`)}</ul>` : '0'}</dd>
      <dt>${t('dg.openFaults')}</dt><dd>${i.openFaults.length ? html`<ul class="plain-list">${i.openFaults.slice(0, 5).map((f) => html`<li><a class="mono" href="#/faults/${f.id}">${f.number}</a> ${f.title}</li>`)}</ul>` : '0'}</dd>
      <dt>${t('stn.nextMaintenance')}</dt><dd>${i.nextDue ? i18n.date(i.nextDue) : '—'}${i.overdue ? html` ${pill(t('pm.status.overdue'), 'danger')}` : ''}</dd>
      <dt>${t('dg.lastInspection')}</dt><dd>${i.lastInspection ? html`<a class="mono" href="#/inspections/${i.lastInspection.id}">${i.lastInspection.number}</a>` : '—'}</dd></dl>
    ${h.note ? html`<p class="muted small">${h.note}</p>` : ''}${h.carried ? html`<p class="muted small">${pill(t('dg.carried'), 'warn')} ${t('dg.carriedHelp')}</p>` : ''}
    <a class="btn btn-primary btn-sm" href="${i.href}">${icon('eye', 14)}${t('dg.openProfile')}</a></div>`;
}

export function diagramViewer(app, d, { focus = null } = {}) {
  appRef = app;
  const { t } = app;
  const mode = viewMode(d);
  const s = st(d.id);
  if (focus && (d.hotspots || []).some((h) => h.id === focus)) s.sel = focus;
  const canEdit = app.can('uploadDocs') && markable(d);
  if (mode === 'pdf') return html`<div class="dv dv-pdf" data-doc="${d.id}"><object class="dv-pdfobj" data="${pdfUrl(d)}" type="application/pdf" aria-label="${d.title}"><p class="muted">${t('dg.pdfFallback')}</p></object><p class="muted small">${t('dg.pdfNote')}</p></div>`;
  let content;
  if (mode === 'image') content = html`<img class="dv-media" src="${d.dataUrl}" alt="${d.title}" draggable="false">`;
  else {
    const x = dxfSvg(d);
    content = x.error ? html`<p class="muted dv-err">${t('dg.dxfFailed')}</p>` : html`${raw(x.svg)}`;
  }
  setTimeout(() => initFit(d.id), 0);
  return html`<div class="dv" data-doc="${d.id}">
    <div class="dv-bar" role="toolbar" aria-label="${t('dg.tools')}">
      <button class="btn btn-sm btn-icon" type="button" data-action="dvZoom" data-id="${d.id}" data-dir="in" aria-label="${t('dg.zoomIn')}">${icon('plus', 16)}</button>
      <button class="btn btn-sm btn-icon" type="button" data-action="dvZoom" data-id="${d.id}" data-dir="out" aria-label="${t('dg.zoomOut')}">${icon('minus', 16)}</button>
      <button class="btn btn-sm" type="button" data-action="dvZoom" data-id="${d.id}" data-dir="fit">${t('dg.fit')}</button>
      <button class="btn btn-sm" type="button" data-action="dvZoom" data-id="${d.id}" data-dir="reset">100%</button>
      ${canEdit ? html`<button class="btn btn-sm ${s.edit ? 'btn-primary' : ''}" type="button" data-action="dvEdit" data-id="${d.id}" aria-pressed="${s.edit ? 'true' : 'false'}">${icon('pencil', 14)}${t('dg.markEquipment')}</button>` : ''}
      <span class="muted small dv-hint">${s.edit ? t('dg.editHint') : t('dg.viewHint')}</span></div>
    <div class="dv-stage${s.edit ? ' dv-editing' : ''}" tabindex="0" role="group" aria-label="${t('dg.stage', { name: d.title })}"><div class="dv-layer" style="transform:${tf(s)}">${content}${pins(app, d, s)}</div></div>
  </div>`;
}

// ---- interaction (delegated) ----
const apply = (dv) => { const l = dv.querySelector('.dv-layer'); if (l) l.style.transform = tf(st(dv.dataset.doc)); };
function fit(dv) {
  const stage = dv.querySelector('.dv-stage'), layer = dv.querySelector('.dv-layer');
  if (!stage || !layer) return;
  const w = layer.offsetWidth, h = layer.offsetHeight;
  if (!w || !h) return;
  const k = Math.min(1, stage.clientWidth / w, stage.clientHeight / h);
  Object.assign(st(dv.dataset.doc), { k, x: (stage.clientWidth - w * k) / 2, y: (stage.clientHeight - h * k) / 2, fit: true });
  apply(dv);
}
function initFit(id) {
  const dv = document.querySelector(`.dv[data-doc="${id}"]`);
  if (!dv || st(id).fit) return;
  const img = dv.querySelector('img');
  if (img && !img.complete) img.addEventListener('load', () => fit(dv), { once: true }); else fit(dv);
}
function zoomAt(dv, factor, cx, cy) {
  const s = st(dv.dataset.doc);
  const k = Math.min(MAX, Math.max(MIN, s.k * factor));
  const r = k / s.k;
  s.x = cx - (cx - s.x) * r; s.y = cy - (cy - s.y) * r; s.k = k;
  apply(dv);
}
export const viewerActions = {
  dvZoom(app, el) {
    const dv = el.closest('.dv');
    const stage = dv.querySelector('.dv-stage');
    const dir = el.dataset.dir;
    if (dir === 'fit') fit(dv);
    else if (dir === 'reset') { Object.assign(st(dv.dataset.doc), { k: 1, x: 0, y: 0 }); apply(dv); }
    else zoomAt(dv, dir === 'in' ? 1.25 : 0.8, stage.clientWidth / 2, stage.clientHeight / 2);
  },
  dvEdit(app, el) { const s = st(el.dataset.id); s.edit = !s.edit; app.renderMain(); },
  dvSelect(app, el) {
    if (drag.moved) return;
    st(el.dataset.id).sel = el.dataset.marker;
    app.renderMain();
  },
};

const drag = { mode: null, id: null, dv: null, sx: 0, sy: 0, ox: 0, oy: 0, moved: false, pin: null, pointers: new Map(), pinch: 0 };
const stageOf = (e) => (e.target.closest ? e.target.closest('.dv-stage') : null);
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => {
    const stage = stageOf(e);
    if (!stage) return;
    const dv = stage.closest('.dv');
    const s = st(dv.dataset.doc);
    drag.pointers.set(e.pointerId, [e.clientX, e.clientY]);
    drag.moved = false;
    if (drag.pointers.size === 2) { const [a, b] = [...drag.pointers.values()]; drag.pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); drag.mode = 'pinch'; drag.dv = dv; return; }
    const pin = e.target.closest('.dv-pin');
    Object.assign(drag, { dv, id: dv.dataset.doc, sx: e.clientX, sy: e.clientY, ox: s.x, oy: s.y, pin: pin && s.edit ? pin : null, mode: pin && s.edit ? 'pin' : 'pan' });
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag.mode || !drag.dv) return;
    if (drag.pointers.has(e.pointerId)) drag.pointers.set(e.pointerId, [e.clientX, e.clientY]);
    const s = st(drag.dv.dataset.doc);
    if (drag.mode === 'pinch' && drag.pointers.size >= 2) {
      const [a, b] = [...drag.pointers.values()];
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const r = drag.dv.querySelector('.dv-stage').getBoundingClientRect();
      if (drag.pinch) zoomAt(drag.dv, dist / drag.pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      drag.pinch = dist; drag.moved = true;
      return;
    }
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    drag.dv.querySelector('.dv-stage').setPointerCapture?.(e.pointerId); // captured only once it is a drag, so plain clicks still reach markers
    if (drag.mode === 'pan') { s.x = drag.ox + dx; s.y = drag.oy + dy; apply(drag.dv); }
    else if (drag.mode === 'pin' && drag.pin) {
      const lr = drag.dv.querySelector('.dv-layer').getBoundingClientRect();
      drag.pin.style.left = `${Math.min(100, Math.max(0, ((e.clientX - lr.left) / lr.width) * 100))}%`;
      drag.pin.style.top = `${Math.min(100, Math.max(0, ((e.clientY - lr.top) / lr.height) * 100))}%`;
    }
  });
  const end = (e) => {
    drag.pointers.delete(e.pointerId);
    if (!drag.mode || !drag.dv) return;
    if (drag.mode === 'pinch') { if (drag.pointers.size < 2) { drag.mode = null; drag.pinch = 0; } return; }
    const { dv, mode, pin, moved } = drag;
    drag.mode = null;
    const id = dv.dataset.doc, s = st(id);
    const app = appRef;
    if (!app || e.type === 'pointercancel') return;
    const lr = dv.querySelector('.dv-layer').getBoundingClientRect();
    const fx = (e.clientX - lr.left) / lr.width, fy = (e.clientY - lr.top) / lr.height;
    if (mode === 'pin' && pin && moved) {
      app.run('doc.hotspotUpdate', { docId: id, markerId: pin.dataset.marker, changes: { x: fx, y: fy } });
      setTimeout(() => { drag.moved = false; }, 0);
    } else if (mode === 'pan' && !moved && s.edit && !e.target.closest('.dv-pin') && fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1) appRef.dvAddAt?.(id, fx, fy);
    else if (moved) setTimeout(() => { drag.moved = false; }, 0);
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener('wheel', (e) => {
    const stage = stageOf(e);
    if (!stage) return;
    e.preventDefault();
    const dv = stage.closest('.dv');
    const r = stage.getBoundingClientRect();
    zoomAt(dv, e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  document.addEventListener('keydown', (e) => {
    const stage = e.target.closest?.('.dv-stage');
    if (!stage) return;
    const dv = stage.closest('.dv');
    const s = st(dv.dataset.doc);
    const step = 40;
    const map = { ArrowLeft: () => { s.x += step; }, ArrowRight: () => { s.x -= step; }, ArrowUp: () => { s.y += step; }, ArrowDown: () => { s.y -= step; } };
    if (map[e.key]) { e.preventDefault(); map[e.key](); apply(dv); }
    else if (e.key === '+' || e.key === '=') zoomAt(dv, 1.25, stage.clientWidth / 2, stage.clientHeight / 2);
    else if (e.key === '-') zoomAt(dv, 0.8, stage.clientWidth / 2, stage.clientHeight / 2);
    else if (e.key === '0') fit(dv);
  });
}
// Lets the document page register what happens when an empty spot is clicked in edit mode.
export const onAddAt = (app, fn) => { app.dvAddAt = fn; };
