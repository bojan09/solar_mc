// V5.3 Contacts: people and organisations outside the company that a plant depends on (distribution operator dispatch,
// insurer, landowner, security, cleaning contractor, inverter service partner, fire brigade…). A contact can serve all
// plants (no plants chosen) or some. Emergency contacts are listed first everywhere, with a call button.
export const CONTACT_KINDS = ['dso', 'emergency', 'insurer', 'landowner', 'security', 'cleaning', 'service', 'supplier', 'authority', 'other'];
export const PHONE = /^\+?[0-9][0-9 ()/-]{2,19}$/; // 3+ digits: emergency numbers (192–194) are short
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const servesSite = (c, siteId) => !c.siteIds?.length || c.siteIds.includes(siteId);
export const byPriority = (a, b) => (b.emergency ? 1 : 0) - (a.emergency ? 1 : 0) || CONTACT_KINDS.indexOf(a.kind) - CONTACT_KINDS.indexOf(b.kind) || a.name.localeCompare(b.name);
// For one plant: emergency first, then contacts of this plant, then those for all plants.
export const forSite = (repo, siteId) => repo.where('contacts', (c) => !c.archived && servesSite(c, siteId))
  .sort((a, b) => (b.emergency ? 1 : 0) - (a.emergency ? 1 : 0) || (b.siteIds?.length ? 1 : 0) - (a.siteIds?.length ? 1 : 0) || byPriority(a, b));
export const telHref = (phone) => `tel:${String(phone || '').replace(/[^0-9+]/g, '')}`;

// Demo contacts (fictitious names and numbers, clearly for the demo).
export function demoContacts(positions, orgId, nowIso) {
  const sites = positions.filter((p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code));
  const id = (k) => `ct_demo_${k}`;
  const base = (k, x) => ({ id: id(k), orgId, archived: false, createdAt: nowIso, createdBy: 'system', updatedAt: nowIso, email: '', phone2: '', notes: '', siteIds: [], emergency: false, ...x });
  const out = [
    base('dso', { kind: 'dso', name: 'Диспечерски центар (ОДС)', organisation: '', phone: '+389 2 000 0101', emergency: true, notes: 'Исклучувања, дефекти на мрежата, договор за изведба на работи под напон. Демо број.' }),
    base('fire', { kind: 'emergency', name: 'Противпожарна служба', organisation: '', phone: '193', emergency: true }),
    base('ambulance', { kind: 'emergency', name: 'Брза помош', organisation: '', phone: '194', emergency: true }),
    base('insurer', { kind: 'insurer', name: 'Пријава на штета', organisation: 'Осигурителна компанија (демо)', phone: '+389 2 000 0202', email: 'steti@osiguruvanje.example', notes: 'Полиса за имот и прекин на работа. Демо податоци.' }),
    base('service', { kind: 'service', name: 'Сервис за инвертори', organisation: 'Овластен сервисер (демо)', phone: '+389 70 000 303', email: 'servis@inverter.example' }),
    base('cleaning', { kind: 'cleaning', name: 'Миење на панели', organisation: 'Изведувач за чистење (демо)', phone: '+389 71 000 404' }),
  ];
  sites.forEach((s, i) => {
    out.push(base(`land_${s.code}`, { kind: 'landowner', name: `Сопственик на земјиштето – ${s.name}`, organisation: '', phone: `+389 75 000 5${String(i).padStart(2, '0')}`, siteIds: [s.id], notes: 'Пристап до парцелата, клучеви. Демо податоци.' }));
    out.push(base(`sec_${s.code}`, { kind: 'security', name: `Обезбедување – ${s.name}`, organisation: 'Агенција за обезбедување (демо)', phone: `+389 76 000 6${String(i).padStart(2, '0')}`, siteIds: [s.id], emergency: i === 0 }));
  });
  return out;
}
