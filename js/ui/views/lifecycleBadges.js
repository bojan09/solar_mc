import { html } from '../html.js';
import { icon } from '../icons.js';

const TONE = { active: 'ok', expiring: 'warn', expired: 'neutral', unknown: 'neutral' };
export const warrantyBadge = (app, s) => html`<span class="badge badge-${TONE[s]}">${icon('shield-check', 12)}${app.t(`life.warranty.${s}`)}</span>`;
