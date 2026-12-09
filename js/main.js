import { boot } from './app.js';
import { isStaleError, recoverFromStaleFiles } from './core/staleRecovery.js';

boot().then((app) => { window.__app = app; }).catch((err) => {
  console.error(err);
  if (isStaleError(err) && recoverFromStaleFiles()) return;
  const el = document.getElementById('app');
  el.innerHTML = '';
  const div = document.createElement('div');
  div.className = 'boot';
  div.setAttribute('role', 'alert');
  div.textContent = `Failed to start: ${err.message}`;
  el.appendChild(div);
});

// V4.11: offline app shell (only on https or localhost; a failure just means no offline start).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('service worker not registered', e));
  });
}
