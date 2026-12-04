// Warehouses (V2.12). SYNTHETIC: a central warehouse in Skopje plus stores at two plants.
export const centralWarehouseRecord = (orgId) => ({
  id: 'wh_main', orgId, code: 'WH-MAIN', name: 'Централен магацин Скопје', kind: 'central', siteId: null,
  address: 'Бул. Кузман Јосифовски Питу 15, 1000 Скопје', active: true, createdBy: 'usr_admin', updatedBy: 'usr_admin',
});

// Compatibility by brand: Huawei / SMA / Sungrow parts fit that brand's inverter model; panel parts fit the panel model.
const BRAND_MODEL = [[/HUA/, 'mdl_hua100'], [/SMA/, 'mdl_sma110'], [/^SUN-/, 'mdl_sun110'], [/JA550/, 'mdl_ja550']];

export function addWarehouses({ C, ORG_ID, today }) {
  const at = '2025-05-20T08:00:00Z';
  const site = (code) => C.positions.find((p) => p.kind === 'site' && p.code === code);
  C.warehouses = [
    { ...centralWarehouseRecord(ORG_ID), createdAt: at, updatedAt: at },
    { id: 'wh_sk01', orgId: ORG_ID, code: 'WH-SK01', name: 'Магацин – Скопје Илинден', kind: 'site', siteId: site('SK01').id, address: 'Индустриска зона Илинден бб', active: true, createdAt: at, createdBy: 'usr_admin', updatedAt: at, updatedBy: 'usr_admin' },
    { id: 'wh_bt01', orgId: ORG_ID, code: 'WH-BT01', name: 'Магацин – Битола Жабени', kind: 'site', siteId: site('BT01').id, address: 'Жабени бб, Битола', active: true, createdAt: at, createdBy: 'usr_admin', updatedAt: at, updatedBy: 'usr_admin' },
  ];
  const wos = new Map(C.workOrders.map((w) => [w.id, w]));
  for (const m of C.stockMovements) {
    const wo = m.workOrderId ? wos.get(m.workOrderId) : null;
    Object.assign(m, { warehouseId: 'wh_main', transferId: null, equipmentId: wo?.equipmentId ?? null, positionId: wo?.positionId ?? null, siteId: wo?.siteId ?? null });
  }
  for (const p of C.parts) {
    const hit = BRAND_MODEL.find(([re]) => re.test(p.partNumber));
    p.compatibleModelIds = hit ? [hit[1]] : [];
  }
  // Demo transfer: two Huawei fans moved to the SK01 store last week.
  const fan = C.parts.find((p) => p.partNumber === 'HUA-FAN-01');
  const onHand = C.stockMovements.filter((m) => m.partId === fan.id).reduce((s, m) => s + m.qty, 0);
  if (fan && onHand >= 2) {
    const when = new Date(Date.parse(`${today}T09:00:00Z`) - 6 * 86400000).toISOString();
    const base = { partId: fan.id, unitCost: fan.unitCost, workOrderId: null, purchaseOrderId: null, transferId: 'trf_seed_1', equipmentId: null, positionId: null, siteId: null, reason: 'Резерва на локација', at: when, orgId: ORG_ID, createdAt: when, createdBy: 'usr_wh1', updatedAt: when, updatedBy: 'usr_wh1' };
    C.stockMovements.push({ ...base, id: 'mv_trf_seed_out', kind: 'transfer_out', qty: -2, warehouseId: 'wh_main' }, { ...base, id: 'mv_trf_seed_in', kind: 'transfer_in', qty: 2, warehouseId: 'wh_sk01' });
  }
}
