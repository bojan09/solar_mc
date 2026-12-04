import { html } from '../html.js';
import { icon } from '../icons.js';

const WO_TONE = { open: 'info', assigned: 'info', accepted: 'info', in_progress: 'warn', waiting_parts: 'neutral', waiting_approval: 'neutral', paused: 'neutral', completed: 'ok', closed: 'ok', cancelled: 'neutral', on_hold: 'neutral' };
const WO_ICON = { open: 'circle-pause', assigned: 'user-check', accepted: 'check', in_progress: 'wrench', waiting_parts: 'package', waiting_approval: 'shield-check', paused: 'pause', completed: 'circle-check', closed: 'clipboard-check', cancelled: 'ban', on_hold: 'pause' };
const PRI_TONE = { low: 'neutral', medium: 'info', high: 'warn', critical: 'danger' };

export const woStatusBadge = (app, s) => html`<span class="badge badge-${WO_TONE[s]}">${icon(WO_ICON[s], 12)}${app.t(`wo.status.${s}`)}</span>`;
export const priorityBadge = (app, p) => html`<span class="badge badge-${PRI_TONE[p]}">${icon(p === 'critical' || p === 'high' ? 'alert-triangle' : 'chevron-up', 12)}${app.t(`priority.${p}`)}</span>`;
