// SYNTHETIC supplier and spare-parts catalog (MKD). target = on-hand qty after seeded history.
export const SUPPLIERS = [
  { key: 'sts', name: 'SolarTech Distribution DOOEL', contact: 'Ivana Kostova', email: 'sales@solartech.example', phone: '+389 2 3100 100', address: 'Bul. Kuzman Josifovski Pitu 15, 1000 Skopje', notes: 'Huawei and JA Solar distributor. 2–3 weeks lead time on inverter parts.' },
  { key: 'elek', name: 'Elektro-Sklad DOO', contact: 'Dragan Ristovski', email: 'orders@elektrosklad.example', phone: '+389 47 220 330', address: 'Ul. Partizanska 44, 7000 Bitola', notes: 'Cables, fuses, breakers, glands. Next-day delivery to Pelagonia sites.' },
  { key: 'europv', name: 'EuroPV Parts GmbH', contact: 'Markus Feld', email: 'service@europv.example', phone: '+49 89 4400 120', address: 'Landsberger Str. 300, 80687 München', notes: 'SMA, Sungrow and DEHN spare parts. Ships in 5–7 days; customs paperwork included.' },
  { key: 'isb', name: 'Inverter Service Balkan DOOEL', contact: 'Petar Angelov', email: 'repair@isb.example', phone: '+389 70 555 210', address: 'Ul. 1732 br. 4, 1000 Skopje', notes: 'External repair partner for power stages and boards.' },
];

// [partNumber, name, category, manufacturer, unitCost, minQty, target, supplierKey, location, leadTimeDays, criticality]
export const PARTS = [
  ['HUA-FAN-01', 'Huawei SUN2000 external fan', 'fans', 'Huawei', 4800, 4, 6, 'sts', 'SK-A1-01', 21, 'A'],
  ['SMA-FAN-01', 'SMA CORE2 fan unit', 'fans', 'SMA', 6200, 4, 2, 'europv', 'SK-A1-02', 7, 'A'],
  ['SUN-FAN-01', 'Sungrow SG110CX fan', 'fans', 'Sungrow', 5100, 3, 5, 'europv', 'SK-A1-03', 7, 'A'],
  ['FLT-AIR-01', 'Inverter air filter set', 'filters', 'Generic', 1200, 10, 24, 'elek', 'SK-A2-01', 3, 'B'],
  ['SPD-DC-T2', 'DC surge protector Type 2, 1000 V', 'protection', 'DEHN', 7800, 4, 3, 'europv', 'SK-A2-02', 7, 'A'],
  ['SPD-AC-T2', 'AC surge protector Type 2, 3+1', 'protection', 'DEHN', 6900, 3, 5, 'europv', 'SK-A2-03', 7, 'B'],
  ['FUSE-15A', 'PV fuse 15 A 1000 V gPV', 'protection', 'Mersen', 380, 30, 60, 'elek', 'SK-B1-01', 2, 'A'],
  ['FUSE-HOLDER', 'PV fuse holder 10x38', 'protection', 'Mersen', 450, 10, 18, 'elek', 'SK-B1-02', 2, 'C'],
  ['MC4-PAIR', 'MC4 connector pair', 'connectors', 'Stäubli', 260, 50, 120, 'elek', 'SK-B1-03', 2, 'A'],
  ['MC4-TOOL', 'MC4 crimp tool insert', 'tools', 'Stäubli', 5400, 1, 2, 'elek', 'SK-B2-01', 5, 'C'],
  ['CBL-DC-6', 'Solar cable 6 mm² (m)', 'cables', 'Prysmian', 95, 200, 650, 'elek', 'SK-C1-01', 2, 'B'],
  ['CBL-DC-4', 'Solar cable 4 mm² (m)', 'cables', 'Prysmian', 70, 200, 150, 'elek', 'SK-C1-02', 2, 'C'],
  ['HUA-COMM', 'Huawei Smart Dongle 4G', 'communication', 'Huawei', 9800, 1, 2, 'sts', 'SK-A3-01', 21, 'B'],
  ['SMA-COMM', 'SMA communication board', 'communication', 'SMA', 14500, 1, 1, 'europv', 'SK-A3-02', 10, 'B'],
  ['SUN-COMM', 'Sungrow WiNet-S dongle', 'communication', 'Sungrow', 7200, 1, 3, 'europv', 'SK-A3-03', 10, 'B'],
  ['MCB-AC-160', 'AC breaker 160 A 3P', 'switchgear', 'Schneider Electric', 18500, 1, 2, 'elek', 'SK-B3-01', 5, 'B'],
  ['RCD-300', 'RCD 300 mA 4P', 'switchgear', 'Schneider Electric', 9600, 1, 1, 'elek', 'SK-B3-02', 5, 'C'],
  ['IGBT-SMA', 'SMA power stage module', 'power', 'SMA', 68000, 0, 1, 'isb', 'SK-A4-01', 14, 'A'],
  ['MOD-JA550', 'JA Solar JAM72S30-550/MR module (spare)', 'modules', 'JA Solar', 6800, 10, 14, 'sts', 'SK-D1-01', 21, 'B'],
  ['INV-HUA100', 'Huawei SUN2000-100KTL-M2 (spare unit)', 'inverters', 'Huawei', 330000, 1, 1, 'sts', 'SK-D2-01', 21, 'A'],
  ['CLEAN-KIT', 'Module cleaning kit (brush + DI water)', 'consumables', 'Generic', 3500, 2, 4, 'elek', 'SK-C2-01', 3, 'C'],
  ['TORQ-KIT', 'Torque screwdriver set', 'tools', 'Wera', 8900, 1, 1, 'elek', 'SK-B2-02', 5, 'C'],
  ['LABEL-UV', 'UV-resistant QR label roll (500)', 'consumables', 'Generic', 2400, 2, 1, 'elek', 'SK-C2-02', 5, 'C'],
  ['GLAND-M25', 'Cable gland M25 IP68 (10 pcs)', 'connectors', 'Lapp', 650, 10, 22, 'elek', 'SK-B1-04', 2, 'C'],
  ['SEAL-KIT', 'Inverter door seal kit', 'consumables', 'Generic', 1500, 3, 6, 'europv', 'SK-A4-02', 7, 'C'],
];

export const partId = (pn) => `part_${pn.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
