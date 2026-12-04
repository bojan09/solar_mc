import { rules, check } from '../core/validate.js';

// Equipment catalogue (V2.5): fixed categories, configurable types with technical field schemas.
export const CATEGORIES = ['generation', 'conversion', 'protection', 'distribution', 'metering', 'monitoring', 'storage', 'other'];
export const FIELD_TYPES = ['number', 'text', 'select', 'date'];
export const UNIT_POSITION_KINDS = ['inverter', 'module', 'device'];
export const PREFIX_RE = /^[A-Z]{2,4}$/;
export const FIELD_KEY_RE = /^[a-z][A-Za-z0-9]{1,30}$/;

const f = (key, label, labelEn, type, extra = {}) => ({ key, label, labelEn, type, unit: '', options: [], required: false, scope: 'model', core: false, ...extra });
const warranty = f('warrantyYears', 'Гаранција', 'Warranty', 'number', { unit: 'год.', core: true, required: true });
const price = f('price', 'Набавна цена', 'Purchase price', 'number', { unit: 'MKD', core: true });

// Seeded types. Names are Macedonian (data language) with an English label for the English UI.
export const DEFAULT_TYPES = [
  { id: 'type_inverter', name: 'Инвертор', nameEn: 'Inverter', category: 'conversion', prefix: 'INV', positionKind: 'inverter', fields: [
    f('ratedKw', 'Номинална AC моќност', 'Rated AC power', 'number', { unit: 'kW', core: true, required: true }), f('mppts', 'MPPT влезови', 'MPPT inputs', 'number', { core: true, required: true }),
    f('maxDcV', 'Макс. DC напон', 'Max DC voltage', 'number', { unit: 'V' }), f('efficiency', 'Макс. ефикасност', 'Max efficiency', 'number', { unit: '%' }), warranty, price,
    f('firmware', 'Фирмвер', 'Firmware', 'text', { scope: 'unit' }),
  ] },
  { id: 'type_module', name: 'Фотонапонски модул', nameEn: 'PV module', category: 'generation', prefix: 'MOD', positionKind: 'module', fields: [
    f('wp', 'Номинална моќност', 'Rated power', 'number', { unit: 'Wp', core: true, required: true }),
    f('technology', 'Технологија', 'Technology', 'select', { options: ['mono PERC', 'mono TOPCon', 'poly', 'thin film'] }),
    f('efficiency', 'Ефикасност', 'Efficiency', 'number', { unit: '%' }), f('voc', 'Voc', 'Voc', 'number', { unit: 'V' }), f('isc', 'Isc', 'Isc', 'number', { unit: 'A' }), warranty, price,
    f('flashPmax', 'Flash-тест Pmax', 'Flash-test Pmax', 'number', { unit: 'W', scope: 'unit', core: true }),
  ] },
  { id: 'type_transformer', name: 'Трансформатор', nameEn: 'Transformer', category: 'conversion', prefix: 'TRF', positionKind: 'device', station: true, fields: [
    f('ratedKva', 'Номинална моќност', 'Rated power', 'number', { unit: 'kVA', required: true }), f('primaryKv', 'Примарен напон', 'Primary voltage', 'number', { unit: 'kV' }),
    f('secondaryV', 'Секундарен напон', 'Secondary voltage', 'number', { unit: 'V' }), f('vectorGroup', 'Спрега', 'Vector group', 'text'),
    f('cooling', 'Ладење', 'Cooling', 'select', { options: ['ONAN', 'ONAF', 'AN (сув)'] }), warranty, price,
    f('oilTestDue', 'Следен тест на масло', 'Next oil test', 'date', { scope: 'unit' }),
  ] },
  { id: 'type_combiner', name: 'Разводна кутија', nameEn: 'Combiner box', category: 'distribution', prefix: 'CMB', positionKind: 'device', fields: [
    f('inputs', 'Влезови', 'Inputs', 'number', { required: true }), f('maxDcV', 'Макс. DC напон', 'Max DC voltage', 'number', { unit: 'V' }), f('fuseA', 'Осигурувачи', 'Fuse rating', 'number', { unit: 'A' }), warranty, price,
  ] },
  { id: 'type_switchgear', name: 'Склопна опрема', nameEn: 'Switchgear', category: 'protection', prefix: 'SWG', positionKind: 'device', fields: [
    f('ratedKv', 'Номинален напон', 'Rated voltage', 'number', { unit: 'kV' }), f('ratedA', 'Номинална струја', 'Rated current', 'number', { unit: 'A' }), warranty, price,
  ] },
  { id: 'type_meter', name: 'Броило за енергија', nameEn: 'Energy meter', category: 'metering', prefix: 'MTR', positionKind: 'device', fields: [
    f('accuracyClass', 'Класа на точност', 'Accuracy class', 'text', { required: true }), f('ctRatio', 'Однос на СТ', 'CT ratio', 'text'), warranty, price,
    f('meterId', 'Број на броило (ОДС)', 'Meter ID (DSO)', 'text', { scope: 'unit' }), f('calibrationDue', 'Следна калибрација', 'Next calibration', 'date', { scope: 'unit' }),
  ] },
  { id: 'type_datalogger', name: 'Податочен логер', nameEn: 'Data logger', category: 'monitoring', prefix: 'LOG', positionKind: 'device', fields: [
    f('protocol', 'Протокол', 'Protocol', 'text'), f('maxDevices', 'Макс. уреди', 'Max devices', 'number'), warranty, price,
    f('ip', 'IP адреса', 'IP address', 'text', { scope: 'unit' }), f('simIccid', 'SIM ICCID', 'SIM ICCID', 'text', { scope: 'unit' }),
  ] },
  { id: 'type_weather', name: 'Метеоролошка станица', nameEn: 'Weather station', category: 'monitoring', prefix: 'WST', positionKind: 'device', fields: [
    f('sensors', 'Сензори', 'Sensors', 'text'), warranty, price, f('calibrationDue', 'Следна калибрација', 'Next calibration', 'date', { scope: 'unit' }),
  ] },
  { id: 'type_battery', name: 'Батериски систем', nameEn: 'Battery system', category: 'storage', prefix: 'BAT', positionKind: 'device', fields: [
    f('capacityKwh', 'Капацитет', 'Capacity', 'number', { unit: 'kWh', required: true }), f('chemistry', 'Хемија', 'Chemistry', 'select', { options: ['LFP', 'NMC'] }), warranty, price,
  ] },
];

export const typeName = (type, lang) => (lang === 'en' && type?.nameEn ? type.nameEn : type?.name || '');
export const fieldLabel = (field, lang) => (lang === 'en' && field.labelEn ? field.labelEn : field.label);
export const specOf = (rec, field) => (field.core ? rec?.[field.key] : rec?.specs?.[field.key]);

// Values for one scope ('model' or 'unit') against a type schema → error code or null.
export function validateSpecs(type, scope, values = {}) {
  for (const fd of type.fields.filter((x) => x.scope === scope)) {
    const v = values[fd.key];
    if (fd.required && (v === undefined || v === null || String(v).trim() === '')) return 'spec_required';
    if (v === undefined || v === null || String(v).trim() === '') continue;
    if (fd.type === 'number' && check(v, [rules.number()])) return 'invalid_number';
    if (fd.type === 'date' && check(v, [rules.date()])) return 'invalid_date';
    if (fd.type === 'select' && fd.options.length && !fd.options.includes(v)) return 'invalid_field';
  }
  return null;
}

// Splits submitted values into core (top-level) and specs, normalising types; unknown keys are dropped.
export function splitSpecs(type, scope, values = {}) {
  const core = {}, specs = {};
  for (const fd of type.fields.filter((x) => x.scope === scope)) {
    if (!(fd.key in values)) continue;
    let v = values[fd.key];
    if (v === '' || v === undefined) v = null;
    else if (fd.type === 'number') v = Number(v);
    else if (typeof v === 'string') v = v.trim();
    (fd.core ? core : specs)[fd.key] = v;
  }
  return { core, specs };
}

// Next permanent asset ID for a prefix. Mutates ctx.org counters (write ctx.org afterwards), like WO numbering.
export function nextAssetCode(ctx, prefix) {
  const counters = { ...(ctx.org.counters || {}) };
  const asset = { ...(counters.asset || {}) };
  asset[prefix] = (asset[prefix] || 0) + 1;
  ctx.org = { ...ctx.org, counters: { ...counters, asset } };
  return `${prefix}-${String(asset[prefix]).padStart(6, '0')}`;
}

// Can a model be installed into a position? Kind must match; device positions also fix the device type.
export function fitsPosition(repo, model, pos) {
  const type = repo.get('equipmentTypes', model?.typeId);
  if (!type || !pos) return false;
  if (type.positionKind !== pos.kind) return false;
  return pos.kind !== 'device' || pos.typeId === type.id;
}

// Asset IDs for units that have none yet, oldest first (seed and migration v5). Returns the updated counters.
export function assignAssetCodes(units, modelsById, typesById, counters = {}) {
  const asset = { ...(counters.asset || {}) };
  for (const u of [...units].filter((x) => !x.assetCode).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id))) {
    const prefix = typesById.get(modelsById.get(u.modelId)?.typeId)?.prefix || 'EQ';
    asset[prefix] = (asset[prefix] || 0) + 1;
    u.assetCode = `${prefix}-${String(asset[prefix]).padStart(6, '0')}`;
  }
  return { ...counters, asset };
}
