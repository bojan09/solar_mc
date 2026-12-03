import { boot } from './app.js';

boot().then((app) => { window.__app = app; }).catch((err) => {
  console.error(err);
  const el = document.getElementById('app');
  el.innerHTML = '';
  const div = document.createElement('div');
  div.className = 'boot';
  div.setAttribute('role', 'alert');
  div.textContent = `Failed to start: ${err.message}`;
  el.appendChild(div);
});
