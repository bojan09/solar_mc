import { tourById, tourForRoute } from '../domain/tours.js';
import { findTarget } from './tourTargets.js';
import { html } from './html.js';
import { icon } from './icons.js';

// V3.3 tour engine: spotlight + popover. One tour at a time; Esc skips; arrow keys move. A missing target never breaks a tour:
// the step is shown centred and marked data-missing so tests can tell. Tours explain only, they never act for the person.
let state = null;
let layer = null;
let waiting = 0;

const q = (sel) => layer?.querySelector(sel);

function close(app, { record = null } = {}) {
  if (!state) return;
  const { tour, i, opener } = state;
  window.removeEventListener('resize', place); window.removeEventListener('keydown', onKey, true); window.removeEventListener('hashchange', onHash);
  document.removeEventListener('scroll', place, true);
  layer?.remove(); layer = null; state = null; waiting += 1;
  if (record === 'skip') app.run('tour.progress', { tourId: tour.id, event: 'skip', step: i });
  if (record === 'complete') app.run('tour.progress', { tourId: tour.id, event: 'complete' });
  if (opener && document.contains(opener)) opener.focus();
}
const onKey = (e) => {
  if (!state) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(state.app, { record: 'skip' }); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
};
// Leaving the screen the tour belongs to ends it without recording a skip (the person simply moved on).
const onHash = () => { if (state && state.route && (location.hash.split('?')[0] || '#/') !== state.route) close(state.app); };

function place() {
  if (!state || !layer) return;
  const pop = q('.tour-pop'), spot = q('.tour-spot');
  // The screen may re-render under the tour (progress is saved); look the target up again when it was replaced.
  if (!state.el || !document.contains(state.el)) state.el = findTarget(state.tour.steps[state.i].target);
  const el = state.el;
  if (!el) { spot.style.display = 'none'; pop.style.cssText = 'left:50%;top:50%;transform:translate(-50%,-50%)'; return; }
  const raw = el.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  // A target taller than the screen is clipped to what is visible.
  const top0 = Math.max(raw.top, 0), bot0 = Math.min(raw.bottom, vh);
  const r = { left: Math.max(raw.left, 0), right: Math.min(raw.right, vw), top: top0, bottom: bot0, width: Math.min(raw.right, vw) - Math.max(raw.left, 0), height: bot0 - top0 };
  const pad = 6;
  spot.style.display = 'block';
  Object.assign(spot.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
  const pw = Math.min(360, vw - 24);
  pop.style.transform = 'none'; pop.style.width = `${pw}px`;
  const ph = pop.offsetHeight;
  let top = r.bottom + 14;
  if (top + ph > vh - 12) top = r.top - ph - 14;
  if (top < 12) top = r.height > vh * 0.5 ? vh - ph - 12 : Math.max(12, Math.min(vh - ph - 12, r.top + 12));
  const left = Math.max(12, Math.min(vw - pw - 12, r.left));
  pop.style.left = `${left}px`; pop.style.top = `${top}px`;
}

function show() {
  const { app, tour, i } = state;
  const { t } = app;
  const step = tour.steps[i];
  const el = findTarget(step.target);
  state.el = el;
  if (el) el.scrollIntoView({ block: el.getBoundingClientRect().height > window.innerHeight * 0.6 ? 'start' : 'center', inline: 'nearest' });
  const last = i === tour.steps.length - 1;
  const base = `tour.${tour.id}.${step.id}`;
  layer.innerHTML = String(html`<div class="tour-spot" aria-hidden="true"></div>
    <div class="tour-pop" role="dialog" aria-modal="false" aria-labelledby="tour-h" aria-describedby="tour-b" data-tour="${tour.id}" data-step="${step.id}" data-index="${i}" ${el ? '' : 'data-missing="1"'}>
      <div class="tour-meta"><span>${t('tour.stepOf', { n: i + 1, total: tour.steps.length })}</span><button class="btn btn-ghost btn-icon btn-sm" type="button" data-action="tourSkip" aria-label="${t('tour.skip')}">${icon('x', 16)}</button></div>
      <h2 id="tour-h">${t(`${base}.t`)}</h2><p id="tour-b">${t(`${base}.b`)}</p>
      <div class="tour-btns"><button class="btn btn-sm" type="button" data-action="tourPrev" ${i === 0 ? 'disabled' : ''}>${t('tour.back')}</button>
        <button class="btn btn-sm btn-ghost" type="button" data-action="tourSkip">${t('tour.skip')}</button>
        <button class="btn btn-sm btn-primary" type="button" data-action="${last ? 'tourDone' : 'tourNext'}" id="tour-primary">${last ? t('tour.finish') : t('tour.next')}</button></div>
    </div>`);
  place();
  requestAnimationFrame(place);
  q('#tour-primary')?.focus({ preventScroll: true });
}

function go(d) {
  if (!state) return;
  const n = state.i + d;
  if (n < 0 || n >= state.tour.steps.length) return;
  state.i = n;
  show();
}

// Start (or restart) a tour. Navigates to the tour's screen first and waits until the page has rendered.
export function startTour(app, tourId, opener = null) {
  const tour = tourById(tourId);
  if (!tour || !tour.roles.includes(app.user.role)) return false;
  if (state) close(app);
  const run = ++waiting;
  const open = () => {
    if (run !== waiting) return;
    document.querySelectorAll('.menu-pop').forEach((m) => { m.hidden = true; });
    layer = document.createElement('div');
    layer.className = 'tour-layer'; layer.id = 'tour-layer';
    // The layer lives outside the app root, so it handles its own button clicks.
    layer.addEventListener('click', (e) => {
      const b = e.target.closest('[data-action]');
      const fn = b && tourActions[b.dataset.action];
      if (fn) { e.stopPropagation(); fn(app, b); }
    });
    document.body.appendChild(layer);
    state = { app, tour, i: 0, el: null, opener, route: tour.route };
    app.run('tour.progress', { tourId, event: 'start' });
    window.addEventListener('resize', place); window.addEventListener('keydown', onKey, true); window.addEventListener('hashchange', onHash);
    document.addEventListener('scroll', place, true);
    show();
  };
  const here = (location.hash.split('?')[0] || '#/');
  if (tour.route && here !== tour.route) {
    location.hash = tour.route;
    // Let the router render the target screen first.
    let tries = 0;
    const wait = () => { if (run !== waiting) return; if ((location.hash.split('?')[0] || '#/') === tour.route && document.querySelector('#main h1, #main .empty-state') || ++tries > 40) open(); else requestAnimationFrame(wait); };
    requestAnimationFrame(wait);
  } else open();
  return true;
}

export const tourActive = () => (state ? { id: state.tour.id, index: state.i } : null);

export const tourActions = {
  tourStart(app, el) { startTour(app, el.dataset.tour, el); },
  tourHere(app, el) {
    const t = tourForRoute(app.user.role, location.hash);
    if (t) startTour(app, t.id, el); else location.hash = '#/tours';
  },
  tourNext() { go(1); },
  tourPrev() { go(-1); },
  tourSkip(app) { close(app, { record: 'skip' }); },
  tourDone(app) { close(app, { record: 'complete' }); },
};
