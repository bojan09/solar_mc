// V5.2 offline field mode. The app shell is cached by the service worker and the data lives on the device, so field work
// continues without a signal. Changes a person makes while offline go into an outbox kept on this device; when the
// connection returns they are "synchronised". In the prototype the data is already saved locally, so synchronising
// only clears the outbox; in production each entry is the request the server receives (backend plan, step 5).
import { html } from './html.js';
import { icon } from './icons.js';
import { tParams } from './views/common.js';

const KEY = 'solarops.outbox';
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const save = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(-500))); } catch { /* storage full or blocked */ } };
let outbox = load();
let justSynced = 0;
let appRef = null;

export const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;
export const pending = () => outbox;
export const pendingFor = (entityId) => outbox.some((x) => x.entityId === entityId || x.woId === entityId);

function pill() {
  let el = document.getElementById('net-pill');
  if (!el) { el = document.createElement('div'); el.id = 'net-pill'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
  return el;
}

function paint() {
  if (!appRef || typeof document === 'undefined') return;
  const { t, i18n } = appRef;
  const el = pill();
  const off = !isOnline();
  const n = outbox.length;
  document.documentElement.classList.toggle('is-offline', off);
  // Offline with nothing waiting: the top-bar chip already says so (V4.11); the pill is for waiting changes and sync.
  if (!n && !justSynced) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.className = `net-pill ${off ? 'is-off' : justSynced ? 'is-synced' : 'is-pending'}`;
  const label = off ? t('net.offline') : justSynced ? t('net.synced', { n: justSynced }) : t('net.pending', { n });
  const sub = off ? (n ? t('net.pending', { n }) : t('net.offlineSub')) : '';
  el.innerHTML = String(html`<button type="button" class="net-btn" data-net="toggle" aria-expanded="false">${icon(off ? 'ban' : justSynced ? 'circle-check' : 'clock', 16)}<span><b>${label}</b>${sub ? html`<small>${sub}</small>` : ''}</span></button>
    <div class="net-pop" hidden><h3>${t('net.listTitle')}</h3>${n ? html`<ul>${outbox.slice(-20).reverse().map((x) => html`<li><span class="muted small">${i18n.dateTime(x.at)}</span>${x.text}</li>`)}</ul>` : html`<p class="muted small">${t('net.nothing')}</p>`}
    <p class="muted small">${t('net.note')}</p></div>`);
}

function sync() {
  if (!isOnline() || !outbox.length) { paint(); return; }
  const n = outbox.length;
  outbox = []; save(outbox);
  justSynced = n;
  paint();
  appRef?.toast(appRef.t('net.synced', { n }));
  if (location.hash.startsWith('#/work-orders/')) appRef?.renderMain?.();
  setTimeout(() => { justSynced = 0; paint(); }, 4000);
}

export function startOffline(app) {
  if (typeof window === 'undefined') return;
  appRef = app;
  app.bus.on('change', ({ action, audit, sandbox }) => {
    if (sandbox || !audit || audit.actorId === 'system' || isOnline()) return;
    const text = (() => { try { return app.t(audit.summary?.key || 'net.change', tParams(app, audit.summary?.params)); } catch { return action; } })();
    outbox.push({ id: audit.id, action, at: audit.at, entityId: audit.entityId, woId: audit.entityType === 'workOrder' ? audit.entityId : null, text });
    save(outbox);
    paint();
  });
  window.addEventListener('online', () => { paint(); setTimeout(sync, 800); });
  window.addEventListener('offline', () => { justSynced = 0; paint(); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-net="toggle"]');
    const pop = document.querySelector('#net-pill .net-pop');
    if (b && pop) { pop.hidden = !pop.hidden; b.setAttribute('aria-expanded', String(!pop.hidden)); return; }
    if (pop && !pop.hidden && !e.target.closest('#net-pill')) pop.hidden = true;
  });
  paint();
  if (isOnline() && outbox.length) setTimeout(sync, 1500); // reopened online with changes made offline earlier
}
