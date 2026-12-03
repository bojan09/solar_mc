import { html } from './html.js';
import { check } from '../core/validate.js';

export function toast(message, kind = 'ok') {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast${kind === 'err' ? ' err' : ''}`;
  el.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), kind === 'err' ? 6000 : 3500);
}

// fields: [{name, label, type: text|textarea|select|number|date|password, options:[{value,label}], value, required, placeholder, help, rules:[validate.rules.*]}]
// Resolves with {name: value} or null when cancelled.
export function formDialog(app, { title, body = '', fields = [], submitLabel, danger = false }) {
  const dlg = document.getElementById('dialog');
  const { t } = app;
  const ctrl = (f, id) => {
    const req = f.required ? 'required' : '';
    if (f.type === 'select') {
      return html`<select class="select" id="${id}" name="${f.name}" ${req}>${f.placeholder ? html`<option value="">${f.placeholder}</option>` : ''}${f.options.map((o) =>
        html`<option value="${o.value}" ${String(o.value) === String(f.value ?? '') ? 'selected' : ''}>${o.label}</option>`)}</select>`;
    }
    if (f.type === 'textarea') return html`<textarea class="input" id="${id}" name="${f.name}" rows="4" ${req}>${f.value ?? ''}</textarea>`;
    return html`<input class="input" id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${f.value ?? ''}" ${req}>`;
  };
  const fieldsHtml = fields.map((f) => {
    const id = `f-${f.name}`;
    return html`<div class="field"><label for="${id}">${f.label}${f.required ? html`<span class="req" aria-hidden="true">*</span>` : ''}</label>${ctrl(f, id)}${f.help ? html`<small class="muted">${f.help}</small>` : ''}<span class="err" id="${id}-err"></span></div>`;
  });
  dlg.innerHTML = String(html`<form novalidate><header><h2>${title}</h2></header><div class="body">${body}${fieldsHtml}</div><footer><button class="btn" type="button" data-dlg="cancel">${t('common.cancel')}</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="submit">${submitLabel || t('common.save')}</button></footer></form>`);
  return new Promise((resolve) => {
    const form = dlg.querySelector('form');
    const finish = (value) => { dlg.close(); resolve(value); };
    dlg.querySelector('[data-dlg="cancel"]').addEventListener('click', () => finish(null));
    dlg.oncancel = (e) => { e.preventDefault(); finish(null); };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const values = {};
      let firstBad = null;
      for (const f of fields) {
        const el = form.elements[f.name];
        const v = el.value.trim();
        values[f.name] = v;
        const code = f.required && !v ? 'required' : check(v, f.rules);
        const bad = !!code;
        dlg.querySelector(`#f-${f.name}-err`).textContent = bad ? t(`err.${code}`) : '';
        el.setAttribute('aria-invalid', bad ? 'true' : 'false');
        if (bad && !firstBad) firstBad = el;
      }
      if (firstBad) { firstBad.focus(); return; }
      finish(values);
    });
    dlg.showModal();
    (form.querySelector('input,select,textarea') || form.querySelector('[type="submit"]')).focus();
  });
}

export function confirmDialog(app, { title, body, confirmLabel, danger = false }) {
  return formDialog(app, { title, body: html`<p>${body}</p>`, submitLabel: confirmLabel, danger }).then((v) => v !== null);
}
