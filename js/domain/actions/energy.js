// V5.2 lost-energy estimate settings (Owner): feed-in price and expected daily yield per month.
import { yieldTable, tariffOf } from '../energyLoss.js';

const okYield = (v) => Array.isArray(v) && v.length === 12 && v.every((x) => Number.isFinite(x) && x >= 0 && x <= 12);

export const setEnergy = {
  cap: 'configure',
  validate(ctx, { tariff, yieldTable: y } = {}) {
    if (tariff !== undefined && !(Number.isFinite(tariff) && tariff >= 0 && tariff <= 100000)) return 'invalid_field';
    if (y !== undefined && !okYield(y)) return 'invalid_field';
    return null;
  },
  apply(ctx, { tariff, yieldTable: y }) {
    const before = { tariff: tariffOf(ctx.settings), yieldTable: yieldTable(ctx.settings) };
    const after = { tariff: tariff ?? before.tariff, yieldTable: (y ?? before.yieldTable).map((x) => Math.round(x * 100) / 100) };
    return {
      noop: JSON.stringify(before) === JSON.stringify(after),
      writes: [{ collection: 'orgs', record: { ...ctx.org, settings: { ...ctx.org.settings, ...after } } }],
      entityType: 'org', entityId: ctx.org.id, before, after,
      summary: { key: 'audit.energy.set', params: { tariff: after.tariff } },
    };
  },
};
