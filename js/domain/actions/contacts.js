// V5.3 contacts: Owner keeps them; everyone who can view sees them (technicians call from the field).
import { CONTACT_KINDS, PHONE, EMAIL } from '../contacts.js';

const str = (v, n) => String(v ?? '').trim().slice(0, n);
export const save = {
  cap: 'editRecords',
  validate(ctx, { id, kind, name, phone, phone2, email, siteIds } = {}) {
    if (id && !ctx.repo.get('contacts', id)) return 'not_found';
    if (!CONTACT_KINDS.includes(kind)) return 'invalid_field';
    if (!str(name, 120)) return 'name_required';
    if (!PHONE.test(str(phone, 20)) && !(email && EMAIL.test(email))) return 'contact_needs_phone';
    if (phone && !PHONE.test(str(phone, 20))) return 'invalid_phone';
    if (phone2 && !PHONE.test(str(phone2, 20))) return 'invalid_phone';
    if (email && !EMAIL.test(str(email, 120))) return 'invalid_email';
    if (siteIds !== undefined && (!Array.isArray(siteIds) || siteIds.some((s) => ctx.repo.get('positions', s)?.kind !== 'site'))) return 'not_found';
    return null;
  },
  apply(ctx, p) {
    const before = p.id ? ctx.repo.get('contacts', p.id) : null;
    const rec = {
      ...(before || {}), id: before?.id || ctx.newId('ct'), orgId: ctx.actor.orgId, kind: p.kind, name: str(p.name, 120), organisation: str(p.organisation, 120),
      phone: str(p.phone, 20), phone2: str(p.phone2, 20), email: str(p.email, 120), notes: str(p.notes, 500), siteIds: p.siteIds ?? before?.siteIds ?? [], emergency: !!p.emergency,
      archived: false, createdAt: before?.createdAt || ctx.now, createdBy: before?.createdBy || ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id,
    };
    return { writes: [{ collection: 'contacts', record: rec }], entityType: 'contact', entityId: rec.id, before: before ? { name: before.name, phone: before.phone } : null, after: { name: rec.name, phone: rec.phone },
      summary: { key: before ? 'audit.contact.update' : 'audit.contact.create', params: { name: rec.name } }, result: { id: rec.id } };
  },
};
export const remove = {
  cap: 'editRecords',
  validate(ctx, { id } = {}) { return ctx.repo.get('contacts', id) ? null : 'not_found'; },
  apply(ctx, { id }) {
    const c = ctx.repo.get('contacts', id);
    return { writes: [{ collection: 'contacts', record: { ...c, archived: true, updatedAt: ctx.now, updatedBy: ctx.actor.id } }], entityType: 'contact', entityId: id, summary: { key: 'audit.contact.remove', params: { name: c.name } } };
  },
};
