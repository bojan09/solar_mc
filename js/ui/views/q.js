import { html } from '../html.js';
import { resolveQr } from '../../domain/qr.js';
import { hrefFor, notFound } from './common.js';

// QR landing route. In production this sits behind authentication; the id is immutable.
export const title = (app) => app.t('scan.opening');

export function render(app, { id }) {
  const r = resolveQr(app.repo, id);
  if (!r) return notFound(app);
  const href = r.type === 'position' ? hrefFor(r.record) : `#/units/${r.record.id}`;
  queueMicrotask(() => location.replace(href));
  return html`<div class="empty-state" role="status">${app.t('scan.opening')}</div>`;
}
