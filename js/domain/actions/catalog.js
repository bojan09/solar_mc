import { CATEGORIES, FIELD_TYPES, PREFIX_RE, FIELD_KEY_RE, validateSpecs, splitSpecs } from '../catalog.js';
import { rules, check } from '../../core/validate.js';

const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const stamp = (ctx, rec) => ({ ...rec, updatedAt: ctx.now, updatedBy: ctx.actor.id });
const tAudit = (t, key, params = {}) => ({ entityType: 'equipmentType', entityId: t.id, summary: { key, params: { type: t.name, ...params } } });
const mAudit = (m, key, params = {}) => ({ entityType: 'model', entityId: m.id, summary: { key, params: { model: `${m.manufacturer} ${m.model}`, ...params } } });
const unitsOfType = (repo, typeId) => { const ids = new Set(repo.where('models', (m) => m.typeId === typeId).map((m) => m.id)); return repo.where('equipment', (e) => ids.has(e.modelId)).length; };

export const typeCreate = {
  cap: 'manageCatalog',
  validate(ctx, { name, category, prefix }) {
    if (check(name, [rules.required(), rules.minLen(2)])) return 'name_required';
    if (!CATEGORIES.includes(category)) return 'invalid_field';
    const px = String(prefix || '').trim().toUpperCase();
    if (!PREFIX_RE.test(px)) return 'invalid_prefix';
    return ctx.repo.all('equipmentTypes').some((t) => t.prefix === px) ? 'prefix_taken' : null;
  },
  apply(ctx, { name, nameEn, category, prefix }) {
    // New types are always device types: inverter and module slots are part of the fixed DC tree.
    const t = { id: ctx.newId('type'), name: String(name).trim(), nameEn: String(nameEn || '').trim(), category, prefix: String(prefix).trim().toUpperCase(), positionKind: 'device',
      fields: [{ key: 'warrantyYears', label: 'Гаранција', labelEn: 'Warranty', type: 'number', unit: 'год.', options: [], required: true, scope: 'model', core: true }], ...meta(ctx) };
    return { writes: [{ collection: 'equipmentTypes', record: t }], ...tAudit(t, 'audit.catalog.typeCreate', { prefix: t.prefix }), result: { id: t.id } };
  },
};

export const typeUpdate = {
  cap: 'manageCatalog',
  validate(ctx, { typeId, changes = {} }) {
    if (!ctx.repo.get('equipmentTypes', typeId)) return 'not_found';
    for (const k of Object.keys(changes)) if (!['name', 'nameEn', 'category'].includes(k)) return 'invalid_field';
    if ('name' in changes && check(changes.name, [rules.required(), rules.minLen(2)])) return 'name_required';
    return 'category' in changes && !CATEGORIES.includes(changes.category) ? 'invalid_field' : null;
  },
  apply(ctx, { typeId, changes }) {
    const t = ctx.repo.get('equipmentTypes', typeId);
    const after = Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, String(v).trim()]).filter(([k, v]) => t[k] !== v));
    return { noop: !Object.keys(after).length, writes: [{ collection: 'equipmentTypes', record: stamp(ctx, { ...t, ...after }) }], after, ...tAudit(t, 'audit.catalog.typeUpdate', { fields: Object.keys(after).join(', ') }) };
  },
};

export const addField = {
  cap: 'manageCatalog',
  validate(ctx, { typeId, field = {} }) {
    const t = ctx.repo.get('equipmentTypes', typeId);
    if (!t) return 'not_found';
    if (!FIELD_KEY_RE.test(String(field.key || ''))) return 'invalid_field_key';
    if (t.fields.some((x) => x.key === field.key)) return 'field_exists';
    if (check(field.label, [rules.required()])) return 'name_required';
    if (!FIELD_TYPES.includes(field.type)) return 'invalid_field';
    if (!['model', 'unit'].includes(field.scope)) return 'invalid_field';
    return field.type === 'select' && !(field.options || []).filter((o) => String(o).trim()).length ? 'options_required' : null;
  },
  apply(ctx, { typeId, field }) {
    const t = ctx.repo.get('equipmentTypes', typeId);
    const fd = { key: field.key, label: String(field.label).trim(), labelEn: String(field.labelEn || '').trim(), type: field.type, unit: String(field.unit || '').trim(),
      options: (field.options || []).map((o) => String(o).trim()).filter(Boolean), required: !!field.required, scope: field.scope, core: false };
    return { writes: [{ collection: 'equipmentTypes', record: stamp(ctx, { ...t, fields: [...t.fields, fd] }) }], after: fd, ...tAudit(t, 'audit.catalog.addField', { field: fd.label }) };
  },
};

// Values already stored stay on the records (history); the field is only hidden.
export const removeField = {
  cap: 'manageCatalog',
  validate(ctx, { typeId, key }) {
    const t = ctx.repo.get('equipmentTypes', typeId);
    const fd = t?.fields.find((x) => x.key === key);
    if (!fd) return 'not_found';
    return fd.core ? 'field_core' : null;
  },
  apply(ctx, { typeId, key }) {
    const t = ctx.repo.get('equipmentTypes', typeId);
    const fd = t.fields.find((x) => x.key === key);
    return { writes: [{ collection: 'equipmentTypes', record: stamp(ctx, { ...t, fields: t.fields.filter((x) => x.key !== key) }) }], before: fd, ...tAudit(t, 'audit.catalog.removeField', { field: fd.label }) };
  },
};

function modelErr(ctx, type, f, selfId) {
  if ('manufacturer' in f && check(f.manufacturer, [rules.required()])) return 'manufacturer_required';
  if ('model' in f && check(f.model, [rules.required()])) return 'model_required';
  const man = String(f.manufacturer ?? '').trim().toLowerCase(), mod = String(f.model ?? '').trim().toLowerCase();
  if (man && mod && ctx.repo.all('models').some((m) => m.id !== selfId && m.manufacturer.toLowerCase() === man && m.model.toLowerCase() === mod)) return 'model_taken';
  return null;
}

export const modelCreate = {
  cap: 'manageCatalog',
  validate(ctx, { typeId, manufacturer, model, values = {} }) {
    const type = ctx.repo.get('equipmentTypes', typeId);
    if (!type) return 'not_found';
    return modelErr(ctx, type, { manufacturer, model }, null) || validateSpecs(type, 'model', values);
  },
  apply(ctx, { typeId, manufacturer, model, values = {} }) {
    const type = ctx.repo.get('equipmentTypes', typeId);
    const { core, specs } = splitSpecs(type, 'model', values);
    const m = { id: ctx.newId('mdl'), typeId, type: type.positionKind, manufacturer: String(manufacturer).trim(), model: String(model).trim(), serialPrefix: '', ...core, specs, ...meta(ctx) };
    return { writes: [{ collection: 'models', record: m }], ...mAudit(m, 'audit.catalog.modelCreate', { type: type.name }), result: { id: m.id } };
  },
};

export const modelUpdate = {
  cap: 'manageCatalog',
  validate(ctx, { modelId, changes = {} }) {
    const m = ctx.repo.get('models', modelId);
    if (!m) return 'not_found';
    for (const k of Object.keys(changes)) if (!['manufacturer', 'model', 'values'].includes(k)) return 'invalid_field';
    const type = ctx.repo.get('equipmentTypes', m.typeId);
    const merged = { manufacturer: changes.manufacturer ?? m.manufacturer, model: changes.model ?? m.model };
    if (modelErr(ctx, type, merged, m.id)) return modelErr(ctx, type, merged, m.id);
    if (!changes.values) return null;
    const current = Object.fromEntries(type.fields.filter((x) => x.scope === 'model').map((x) => [x.key, x.core ? m[x.key] : m.specs?.[x.key]]));
    return validateSpecs(type, 'model', { ...current, ...changes.values });
  },
  apply(ctx, { modelId, changes }) {
    const m = ctx.repo.get('models', modelId);
    const type = ctx.repo.get('equipmentTypes', m.typeId);
    const next = { ...m };
    if ('manufacturer' in changes) next.manufacturer = String(changes.manufacturer).trim();
    if ('model' in changes) next.model = String(changes.model).trim();
    if (changes.values) { const { core, specs } = splitSpecs(type, 'model', changes.values); Object.assign(next, core); next.specs = { ...(m.specs || {}), ...specs }; }
    const changed = Object.keys(next).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(m[k]));
    return { noop: !changed.length, writes: [{ collection: 'models', record: stamp(ctx, next) }], after: Object.fromEntries(changed.map((k) => [k, next[k]])), ...mAudit(m, 'audit.catalog.modelUpdate', { fields: changed.join(', ') }) };
  },
};

export { unitsOfType };
