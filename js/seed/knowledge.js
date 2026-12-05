// Documentation categories (data the Owner can rename). Content articles arrive in V3.4/V3.5.
export const KB_CATEGORIES = [
  ['start', 'Започнување', 'Getting started', ['admin', 'technician', 'viewer']],
  ['assets', 'Постројки и опрема', 'Plants and equipment', ['admin', 'technician', 'viewer']],
  ['work', 'Работни налози и дефекти', 'Work orders and faults', ['admin', 'technician', 'viewer']],
  ['inspections', 'Прегледи и одржување', 'Inspections and maintenance', ['admin', 'technician']],
  ['supply', 'Магацин и набавки', 'Warehouse and purchasing', ['admin']],
  ['documents', 'Документи', 'Documents', ['admin', 'technician', 'viewer']],
  ['reports', 'Извештаи и податоци', 'Reports and data', ['admin', 'viewer']],
  ['admin', 'Администрација (сопственик)', 'Administration (Owner)', ['admin']],
  ['trouble', 'Решавање проблеми', 'Troubleshooting', ['admin', 'technician', 'viewer']],
];
export const kbCategories = (orgId, at) => KB_CATEGORIES.map(([k, mk, en, audience], i) => ({ id: `kbc_${k}`, orgId, order: i + 1, name: { mk, en }, audience, createdAt: at, updatedAt: at }));
