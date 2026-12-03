import { html } from '../html.js';
import { icon } from '../icons.js';

const TONE = { draft: 'neutral', ordered: 'info', partially_received: 'warn', received: 'ok', cancelled: 'neutral' };
const ICON = { draft: 'pencil', ordered: 'truck', partially_received: 'package', received: 'circle-check', cancelled: 'ban' };

export const poStatusBadge = (app, s) => html`<span class="badge badge-${TONE[s]}">${icon(ICON[s], 12)}${app.t(`po.status.${s}`)}</span>`;
export const lowBadge = (app) => html`<span class="badge badge-warn">${icon('alert-triangle', 12)}${app.t('inv.low')}</span>`;
