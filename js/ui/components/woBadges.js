import { html } from '../html.js';
import { icon } from '../icons.js';

const WO_TONE = { open: 'info', assigned: 'info', in_progress: 'warn', on_hold: 'neutral', completed: 'ok', cancelled: 'neutral' };
const WO_ICON = { open: 'circle-pause', assigned: 'user-check', in_progress: 'wrench', on_hold: 'pause', completed: 'circle-check', cancelled: 'ban' };
const PRI_TONE = { low: 'neutral', medium: 'info', high: 'warn', critical: 'danger' };

export const woStatusBadge = (app, s) => html`<span class="badge badge-${WO_TONE[s]}">${icon(WO_ICON[s], 12)}${app.t(`wo.status.${s}`)}</span>`;
export const priorityBadge = (app, p) => html`<span class="badge badge-${PRI_TONE[p]}">${icon(p === 'critical' || p === 'high' ? 'alert-triangle' : 'chevron-up', 12)}${app.t(`priority.${p}`)}</span>`;
