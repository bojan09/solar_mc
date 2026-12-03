import { makeRng } from '../core/prng.js';
import { DEFAULT_TYPES } from '../domain/catalog.js';

// SYNTHETIC plant-level equipment (V2.5): transformer, revenue meter, data logger; weather station at SK01/BT01.
// Uses its own RNG so the inverter/module history generated earlier is unchanged.
const DEVICE_MODELS = [
  { id: 'mdl_trf_10', typeId: 'type_transformer', manufacturer: 'ABB', model: 'Маслен трансформатор 2500 kVA 10/0,4 kV', warrantyYears: 5, price: 2950000, specs: { ratedKva: 2500, primaryKv: 10, secondaryV: 400, vectorGroup: 'Dyn11', cooling: 'ONAN' } },
  { id: 'mdl_trf_35', typeId: 'type_transformer', manufacturer: 'ABB', model: 'Маслен трансформатор 5000 kVA 35/0,8 kV', warrantyYears: 5, price: 5200000, specs: { ratedKva: 5000, primaryKv: 35, secondaryV: 800, vectorGroup: 'Dyn11', cooling: 'ONAN' } },
  { id: 'mdl_mtr_e650', typeId: 'type_meter', manufacturer: 'Landis+Gyr', model: 'E650', warrantyYears: 3, price: 68000, specs: { accuracyClass: '0,5S', ctRatio: '100/5 A' } },
  { id: 'mdl_log_sl3000', typeId: 'type_datalogger', manufacturer: 'Huawei', model: 'SmartLogger3000A', warrantyYears: 5, price: 62000, specs: { protocol: 'Modbus TCP / RTU', maxDevices: 80 } },
  { id: 'mdl_wst_ws501', typeId: 'type_weather', manufacturer: 'Lufft', model: 'WS501-UMB', warrantyYears: 2, price: 145000, specs: { sensors: 'глобално зрачење, температура, ветер, влажност, притисок' } },
];
const SITE_DEVICES = (code, volt) => [
  ['TR1', 'Трансформатор 1', 'type_transformer', volt.includes('35') ? 'mdl_trf_35' : 'mdl_trf_10'],
  ['MTR1', 'Мерно место', 'type_meter', 'mdl_mtr_e650'],
  ['LOG1', 'Податочен логер', 'type_datalogger', 'mdl_log_sl3000'],
  ...(['SK01', 'BT01'].includes(code) ? [['WS1', 'Метеоролошка станица', 'type_weather', 'mdl_wst_ws501']] : []),
];

export function addDevices({ C, ORG_ID, seed }) {
  const rng = makeRng(seed + 101);
  const stamp = (at) => ({ orgId: ORG_ID, createdAt: at, createdBy: 'usr_admin', updatedAt: at, updatedBy: 'usr_admin' });
  C.equipmentTypes = DEFAULT_TYPES.map((t) => ({ ...structuredClone(t), ...stamp('2020-01-01T08:00:00Z') }));
  // Existing inverter/module models join their types; extra datasheet values go into specs.
  for (const m of C.models) {
    m.typeId = m.type === 'module' ? 'type_module' : 'type_inverter';
    m.specs = m.type === 'module' ? { technology: 'mono PERC', efficiency: 21.3, voc: 49.9, isc: 14 } : { maxDcV: 1100, efficiency: m.manufacturer === 'Huawei' ? 98.8 : 98.6 };
  }
  for (const m of DEVICE_MODELS) C.models.push({ type: 'device', serialPrefix: '', ...structuredClone(m), ...stamp('2020-01-01T08:00:00Z') });
  let n = 0;
  for (const site of C.positions.filter((p) => p.kind === 'site')) {
    const at = `${site.commissionedAt}T10:00:00Z`;
    for (const [suffix, name, typeId, modelId] of SITE_DEVICES(site.code, site.voltageLevel || '')) {
      const pos = { id: `pos_dev_${site.code.toLowerCase()}_${suffix.toLowerCase()}`, kind: 'device', typeId, parentId: site.id, code: `${site.code}-${suffix}`, name, decommissioned: false, notes: '', ...stamp(at) };
      C.positions.push(pos);
      const m = C.models.find((x) => x.id === modelId);
      const specs = {};
      if (typeId === 'type_meter') Object.assign(specs, { meterId: `ОДС-${rng.int(1000000, 9999999)}`, calibrationDue: `${2027 + rng.int(0, 1)}-0${rng.int(3, 9)}-15` });
      if (typeId === 'type_datalogger') Object.assign(specs, { ip: `10.20.${++n}.10`, simIccid: `8938901${rng.int(100000000, 999999999)}${rng.int(1000, 9999)}` });
      if (typeId === 'type_weather') specs.calibrationDue = `2027-0${rng.int(2, 6)}-01`;
      if (typeId === 'type_transformer') specs.oilTestDue = `2027-0${rng.int(4, 9)}-01`;
      const eq = {
        id: `eq_dev_${site.code.toLowerCase()}_${suffix.toLowerCase()}`, modelId, serial: `${m.manufacturer.slice(0, 2).toUpperCase()}${rng.int(10000000, 99999999)}`, status: 'operational', lifecycle: 'installed',
        purchaseDate: site.commissionedAt, purchaseCost: m.price, warrantyEnd: `${Number(site.commissionedAt.slice(0, 4)) + m.warrantyYears}${site.commissionedAt.slice(4)}`,
        replacesId: null, replacedById: null, specs, ...stamp(at),
      };
      C.equipment.push(eq);
      C.installations.push({ id: `ins_dev_${site.code.toLowerCase()}_${suffix.toLowerCase()}`, equipmentId: eq.id, positionId: pos.id, from: at, to: null, reason: 'initial', endReason: null, ...stamp(at) });
    }
  }
}
