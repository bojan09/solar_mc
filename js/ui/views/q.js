import { html } from '../html.js';
import { resolveQr } from '../../domain/qr.js';
import { isStation } from '../../domain/stations.js';
import { myActiveWoAt } from '../../domain/workbench.js';
import { hrefFor, notFound } from './common.js';

// QR landing route. In production this sits behind authentication; the id is immutable.
export const title = (app) => app.t('scan.opening');

export function render(app, { id }) {
  const r = resolveQr(app.repo, id);
  if (!r) return notFound(app);
  const wo = myActiveWoAt(app.repo, app.user?.id, r);
  const href = wo ? `#/work-orders/${wo.id}` : r.type === 'position' ? (isStation(app.repo, r.record) ? `#/stations/${r.record.id}` : hrefFor(r.record)) : `#/units/${r.record.id}`;
  queueMicrotask(() => location.replace(href));
  return html`<div class="empty-state" role="status">${app.t('scan.opening')}</div>`;
}
