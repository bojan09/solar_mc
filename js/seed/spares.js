// SYNTHETIC spare units in stock (V2.7) and one retired unit, so the register shows every lifecycle state.
const SPARES = [
  ['eq_spare_inv_1', 'mdl_hua100', 'HV21SPARE00001', '2025-09-28'],
  ['eq_spare_inv_2', 'mdl_sun110', 'A2290SPARE0002', '2026-03-10'],
  ['eq_spare_mod_1', 'mdl_ja550', 'JA2105SPARE001', '2025-09-28'],
  ['eq_spare_mod_2', 'mdl_ja550', 'JA2105SPARE002', '2025-09-28'],
  ['eq_spare_mod_3', 'mdl_ja550', 'JA2105SPARE003', '2025-09-28'],
  ['eq_spare_mod_4', 'mdl_ja550', 'JA2105SPARE004', '2025-09-28'],
];

export function addSpares({ C, ORG_ID }) {
  const meta = (at) => ({ orgId: ORG_ID, createdAt: at, createdBy: 'usr_wh1', updatedAt: at, updatedBy: 'usr_wh1' });
  const addYears = (d, n) => `${Number(d.slice(0, 4)) + n}${d.slice(4)}`;
  for (const [id, modelId, serial, date] of SPARES) {
    const m = C.models.find((x) => x.id === modelId);
    const at = `${date}T12:00:00Z`;
    C.equipment.push({ id, modelId, serial, status: 'operational', lifecycle: 'registered', purchaseDate: date, purchaseCost: m.price, warrantyEnd: addYears(date, m.warrantyYears),
      commissionedAt: null, replacesId: null, replacedById: null, specs: {}, ...(m.type === 'module' ? { flashPmax: 551.2 } : {}), ...meta(at) });
    C.audit.push({ id: `aud_${id}`, orgId: ORG_ID, at, actorId: 'usr_wh1', action: 'equipment.register', entityType: 'equipment', entityId: id, siteId: null, positionId: null, before: null, after: { lifecycle: 'registered' }, reason: null, summary: { key: 'audit.equipment.register', params: { asset: serial } } });
  }
  const m = C.models.find((x) => x.id === 'mdl_sma110');
  C.equipment.push({ id: 'eq_retired_1', modelId: m.id, serial: '3010RETIRED001', status: 'out_of_service', lifecycle: 'retired', purchaseDate: '2019-05-01', purchaseCost: m.price, warrantyEnd: '2024-05-01',
    commissionedAt: '2019-05-20', retiredAt: '2025-08-12T09:00:00Z', replacesId: null, replacedById: null, specs: {}, ...meta('2019-05-01T08:00:00Z') });
  C.audit.push({ id: 'aud_eq_retired_1', orgId: ORG_ID, at: '2025-08-12T09:00:00Z', actorId: 'usr_mm1', action: 'equipment.retire', entityType: 'equipment', entityId: 'eq_retired_1', siteId: null, positionId: null, before: { lifecycle: 'rma' }, after: { lifecycle: 'retired' }, reason: 'Неекономична поправка по истек на гаранцијата', summary: { key: 'audit.equipment.retire', params: { asset: '3010RETIRED001' } } });
}
