// V5.3 plant map: every plant at its coordinates, coloured by state. Leaflet (vendored) and OpenStreetMap tiles; the
// tiles need a network, so without one (or if they fail) only the list under the map is shown.
import { html } from './html.js';
import { plantMarkers } from '../domain/plantMap.js';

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

const COLOR = { ok: '#16A34A', warn: '#D97706', down: '#DC2626', idle: '#64748B' };

// Placeholder rendered by views; the map is drawn after the page is in the DOM (initPlantMaps).
export const mapBox = (app, { height = 420, id = 'plant-map' } = {}) => html`<div class="plant-map" id="${id}" data-plant-map style="height:${height}px" role="region" aria-label="${app.t('map.title')}"><p class="muted small plant-map-msg">${app.t('map.loading')}</p></div>`;

export function stateLegend(app) {
  return html`<div class="chart-legend map-legend">${['ok', 'warn', 'down', 'idle'].map((s) => html`<span class="legend-i"><i style="background:${COLOR[s]}"></i>${app.t(`map.state.${s}`)}</span>`)}</div>`;
}

export function initPlantMaps(app, root) {
  const boxes = [...root.querySelectorAll('[data-plant-map]')];
  if (!boxes.length) return;
  const markers = plantMarkers(app.repo, app.settings(), app.clock.nowIso()).filter((m) => m.lat != null && m.lng != null);
  const msg = (box, key) => { box.innerHTML = `<p class="muted small plant-map-msg">${app.t(key)}</p>`; box.classList.add('is-empty'); };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { boxes.forEach((b) => msg(b, 'map.offline')); return; }
  if (!markers.length) { boxes.forEach((b) => msg(b, 'map.noCoords')); return; }
  loadLeaflet().then((L) => {
    for (const box of boxes) {
      if (!box.isConnected || box.dataset.ready) continue;
      box.dataset.ready = '1'; box.innerHTML = '';
      const map = L.map(box, { scrollWheelZoom: false, attributionControl: true });
      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
      let tileErrors = 0;
      tiles.on('tileerror', () => { tileErrors += 1; if (tileErrors === 4) box.insertAdjacentHTML('beforeend', `<p class="plant-map-note">${app.t('map.tilesFailed')}</p>`); });
      const pts = [];
      for (const m of markers) {
        const c = COLOR[m.state];
        const label = `${m.site.code} · ${m.site.name}`;
        const popup = `<b>${label.replace(/</g, '&lt;')}</b><br>${app.t(`map.state.${m.state}`)}${m.stoppedKwp ? `<br>${app.t('map.stopped', { kwp: app.i18n.num(m.stoppedKwp) })}` : ''}${m.openCritical ? `<br>${app.t('map.critical', { n: m.openCritical })}` : ''}<br><a href="#/sites/${m.site.id}">${app.t('map.open')}</a>`;
        L.circleMarker([m.lat, m.lng], { radius: 11, color: '#fff', weight: 2, fillColor: c, fillOpacity: 0.95 }).addTo(map).bindPopup(popup).bindTooltip(m.site.code);
        pts.push([m.lat, m.lng]);
      }
      if (pts.length === 1) map.setView(pts[0], 12); else map.fitBounds(pts, { padding: [30, 30], maxZoom: 11 });
      setTimeout(() => map.invalidateSize(), 50);
    }
  }).catch(() => boxes.forEach((b) => msg(b, 'map.failed')));
}
