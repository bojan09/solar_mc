import { currentPosition, siteOf } from '../hierarchy.js';

export const setStatus = {
  cap: 'editRecords',
  validate(ctx, { equipmentId, status, reason }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    if (!eq) return 'not_found';
    if (!ctx.settings.statuses?.some((s) => s.id === status)) return 'invalid_status';
    if (eq.status === status) return 'same_status';
    if (!reason || !String(reason).trim()) return 'reason_required';
    return null;
  },
  apply(ctx, { equipmentId, status, reason }) {
    const eq = ctx.repo.get('equipment', equipmentId);
    const pos = currentPosition(ctx.repo, eq.id);
    const site = pos ? siteOf(ctx.repo, pos.id) : null;
    return {
      writes: [{ collection: 'equipment', record: { ...eq, status, updatedAt: ctx.now, updatedBy: ctx.actor.id } }],
      entityType: 'equipment', entityId: eq.id, siteId: site?.id ?? null, positionId: pos?.id ?? null,
      before: { status: eq.status }, after: { status }, reason: String(reason).trim(),
      summary: { key: 'audit.equipment.setStatus', params: { code: pos?.code ?? eq.serial, from: { t: `status.${eq.status}` }, to: { t: `status.${status}` } } },
      // M2 consumes followUp to run the configured fault rule (auto / ask / none).
      result: { followUp: status === 'not_working' ? ctx.settings.faultRule : null },
    };
  },
};
