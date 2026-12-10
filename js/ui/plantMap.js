// V5.3 plant map: every plant at its coordinates as a coloured pin with its code, coloured by state. Leaflet (vendored)
// with OpenStreetMap tiles; tiles need a network, so without one (or if they fail) the list under the map still works.
// Controls: show all plants, my location (on the phone), directions from each plant's popup.
// Location editing (Owner, map page): tap the map or drag the pin, paste coordinates or a map link, or search an address.
import { html } from './html.js';
import { plantMarkers } from '../domain/plantMap.js';
import { directionsUrl, inMacedonia } from '../domain/geo.js';

let loading = null;
function loadLeaflet() {
  if (globalThis.L?.map) return Promise.resolve(globalThis.L);
  loading ??= new Promise((ok, fail) => {
    if (!document.querySelector('link[data-leaflet]')) {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'js/vendor/leaflet/leaflet.css'; css.dataset.leaflet = '1';
      document.head.appendChild(css);
    }
    const sc = document.createElement('script');
    sc.src = 'js/vendor/leaflet/leaflet.js';
    sc.onload = () => (globalThis.L?.map ? ok(globalThis.L) : fail(new Error('leaflet missing')));
    sc.onerror = () => { loading = null; fail(new Error('leaflet not loaded')); };
    document.head.appendChild(sc);
  });
  return loading;
}

export const COLOR = { ok: '#16A34A', warn: '#D97706', down: '#DC2626', idle: '#64748B' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// The plant whose location is being set on the map page (kept across re-renders of the page).
export const editing = { siteId: null, lat: null, lng: null, address: '', source: '' };
export const startEditing = (site) => Object.assign(editing, { siteId: site.id, lat: site.lat ?? null, lng: site.lng ?? null, address: '', source: '' });
export const stopEditing = () => Object.assign(editing, { siteId: null, lat: null, lng: null, address: '', source: '' });
let onPick = null; // set by the map page: called when the pending position changes on the map

export const mapBox = (app, { height = 420, id = 'plant-map' } = {}) => html`<div class="plant-map" id="${id}" data-plant-map style="height:${height}px" role="region" aria-label="${app.t('map.title')}"><p class="muted small plant-map-msg">${app.t('map.loading')}</p></div>`;

export function stateLegend(app) {
  return html`<div class="chart-legend map-legend">${['ok', 'warn', 'down', 'idle'].map((s) => html`<span class="legend-i"><i style="background:${COLOR[s]}"></i>${app.t(`map.state.${s}`)}</span>`)}</div>`;
}

// A teardrop pin in the state colour, with the plant code under it.
function pinIcon(L, m, { active = false } = {}) {
  const c = COLOR[m.state];
  const svg = `<svg viewBox="0 0 32 42" width="30" height="40" aria-hidden="true"><path d="M16 1C7.7 1 1 7.6 1 15.8 1 27 16 41 16 41s15-14 15-25.2C31 7.6 24.3 1 16 1z" fill="${c}" stroke="#fff" stroke-width="2"/><circle cx="16" cy="15.5" r="5.5" fill="#fff"/></svg>`;
  return L.divIcon({ className: `pm-pin${active ? ' is-active' : ''}`, html: `${svg}<span class="pm-label">${esc(m.site.code)}</span>`, iconSize: [30, 56], iconAnchor: [15, 40], popupAnchor: [0, -38] });
}
const pendingIcon = (L) => L.divIcon({ className: 'pm-pin pm-pending', html: '<svg viewBox="0 0 32 42" width="34" height="45" aria-hidden="true"><path d="M16 1C7.7 1 1 7.6 1 15.8 1 27 16 41 16 41s15-14 15-25.2C31 7.6 24.3 1 16 1z" fill="#0369A1" stroke="#fff" stroke-width="2"/><circle cx="16" cy="15.5" r="5.5" fill="#fff"/></svg>', iconSize: [34, 45], iconAnchor: [17, 44] });

// Small Leaflet button controls (show all, my location).
function addButtons(L, map, buttons) {
  const C = L.Control.extend({ options: { position: 'topright' }, onAdd() {
    const box = L.DomUtil.create('div', 'leaflet-bar pm-ctrl');
    for (const b of buttons) {
      const a = L.DomUtil.create('a', '', box);
      a.href = '#'; a.role = 'button'; a.title = b.title; a.setAttribute('aria-label', b.title); a.innerHTML = b.icon;
      L.DomEvent.on(a, 'click', (e) => { L.DomEvent.preventDefault(e); L.DomEvent.stopPropagation(e); b.run(); });
    }
    L.DomEvent.disableClickPropagation(box);
    return box;
  } });
  map.addControl(new C());
}
const ICON_ALL = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6"/></svg>';
const ICON_ME = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';

export function initPlantMaps(app, root) {
  const boxes = [...root.querySelectorAll('[data-plant-map]')];
  if (!boxes.length) return;
  const all = plantMarkers(app.repo, app.settings(), app.clock.nowIso());
  const markers = all.filter((m) => m.lat != null && m.lng != null);
  const msg = (box, key) => { box.innerHTML = `<p class="muted small plant-map-msg">${app.t(key)}</p>`; box.classList.add('is-empty'); };
  const isEditMap = (box) => box.id === 'plant-map' && editing.siteId;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { boxes.forEach((b) => msg(b, 'map.offline')); return; }
  if (!markers.length && !boxes.some(isEditMap)) { boxes.forEach((b) => msg(b, 'map.noCoords')); return; }
  loadLeaflet().then((L) => {
    for (const box of boxes) {
      if (!box.isConnected || box.dataset.ready) continue;
      box.dataset.ready = '1'; box.innerHTML = '';
      const edit = isEditMap(box);
      const map = L.map(box, { scrollWheelZoom: false, tap: true });
      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
      let tileErrors = 0;
      tiles.on('tileerror', () => { tileErrors += 1; if (tileErrors === 4) box.insertAdjacentHTML('beforeend', `<p class="plant-map-note">${esc(app.t('map.tilesFailed'))}</p>`); });
      const pts = [];
      for (const m of markers) {
        if (edit && m.site.id === editing.siteId) continue; // shown as the pending pin instead
        const popup = `<div class="pm-pop"><b>${esc(`${m.site.code} · ${m.site.name}`)}</b><br><span class="pm-state" style="color:${COLOR[m.state]}">● ${esc(app.t(`map.state.${m.state}`))}</span>`
          + `${m.stoppedKwp ? `<br>${esc(app.t('map.stopped', { kwp: app.i18n.num(m.stoppedKwp) }))}` : ''}${m.openCritical ? `<br>${esc(app.t('map.critical', { n: m.openCritical }))}` : ''}`
          + `<div class="pm-pop-actions"><a class="pm-btn" href="#/sites/${m.site.id}">${esc(app.t('map.open'))}</a><a class="pm-btn" href="${directionsUrl(m)}" target="_blank" rel="noopener">${esc(app.t('map.directions'))}</a></div></div>`;
        L.marker([m.lat, m.lng], { icon: pinIcon(L, m), title: `${m.site.code} · ${m.site.name}`, keyboard: true }).addTo(map).bindPopup(popup);
        pts.push([m.lat, m.lng]);
      }
      const fitAll = () => { if (pts.length === 1) map.setView(pts[0], 13); else if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 12 }); };
      let me = null;
      const locate = () => {
        if (!navigator.geolocation) { app.toast(app.t('map.noGps'), 'err'); return; }
        navigator.geolocation.getCurrentPosition((p) => {
          const ll = [p.coords.latitude, p.coords.longitude];
          if (me) me.setLatLng(ll); else me = L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#2563EB', fillOpacity: 1 }).addTo(map).bindTooltip(app.t('map.you'));
          if (edit && onPick) onPick({ lat: ll[0], lng: ll[1] }, 'gps'); else map.setView(ll, Math.max(map.getZoom(), 12));
        }, () => app.toast(app.t('map.gpsDenied'), 'err'), { enableHighAccuracy: true, timeout: 15000 });
      };
      addButtons(L, map, [{ title: app.t('map.showAll'), icon: ICON_ALL, run: fitAll }, { title: app.t(edit ? 'map.useMyLocation' : 'map.myLocation'), icon: ICON_ME, run: locate }]);
      if (edit) {
        const has = editing.lat != null && editing.lng != null;
        const pend = L.marker(has ? [editing.lat, editing.lng] : [41.6, 21.7], { icon: pendingIcon(L), draggable: true, opacity: has ? 1 : 0.4, title: app.t('map.dragMe') }).addTo(map);
        const set = (ll, source) => { pend.setLatLng([ll.lat, ll.lng]); pend.setOpacity(1); if (onPick) onPick({ lat: ll.lat, lng: ll.lng }, source); };
        pend.on('dragend', () => set(pend.getLatLng(), 'map'));
        map.on('click', (e) => set(e.latlng, 'map'));
        box.classList.add('is-editing');
        box._setPending = (ll, zoom = true) => { pend.setLatLng([ll.lat, ll.lng]); pend.setOpacity(1); if (zoom) map.setView([ll.lat, ll.lng], Math.max(map.getZoom(), 15)); };
        if (has) map.setView([editing.lat, editing.lng], 15); else if (pts.length) fitAll(); else map.setView([41.6, 21.7], 8);
      } else fitAll();
      setTimeout(() => map.invalidateSize(), 50);
    }
  }).catch(() => boxes.forEach((b) => msg(b, 'map.failed')));
}

export const setPickHandler = (fn) => { onPick = fn; };
export const outsideMk = (ll) => !inMacedonia(ll);
