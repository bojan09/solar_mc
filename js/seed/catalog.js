// SYNTHETIC supplier and spare-parts catalog (MKD). target = on-hand qty after seeded history.
export const SUPPLIERS = [
  { key: 'sts', name: 'Солартех Дистрибуција ДООЕЛ', contact: 'Ивана Костова', email: 'sales@solartech.example', phone: '+389 2 3100 100', address: 'Бул. Кузман Јосифовски Питу 15, 1000 Скопје', notes: 'Дистрибутер на Huawei и JA Solar. Рок на испорака 2–3 недели за делови за инвертори.' },
  { key: 'elek', name: 'Електро-Склад ДОО', contact: 'Драган Ристовски', email: 'orders@elektrosklad.example', phone: '+389 47 220 330', address: 'Ул. Партизанска 44, 7000 Битола', notes: 'Кабли, осигурувачи, прекинувачи, уводници. Испорака следниот ден до локациите во Пелагонија.' },
  { key: 'europv', name: 'EuroPV Parts GmbH', contact: 'Markus Feld', email: 'service@europv.example', phone: '+49 89 4400 120', address: 'Landsberger Str. 300, 80687 München', notes: 'Резервни делови за SMA, Sungrow и DEHN. Испорака за 5–7 дена; царинската документација е вклучена.' },
  { key: 'isb', name: 'Инвертер Сервис Балкан ДООЕЛ', contact: 'Петар Ангелов', email: 'repair@isb.example', phone: '+389 70 555 210', address: 'Ул. 1732 бр. 4, 1000 Скопје', notes: 'Надворешен сервисен партнер за енергетски степени и плочки.' },
];

// [partNumber, name, category, manufacturer, unitCost, minQty, target, supplierKey, location, leadTimeDays, criticality]
export const PARTS = [
  ['HUA-FAN-01', 'Надворешен вентилатор Huawei SUN2000', 'fans', 'Huawei', 4800, 4, 6, 'sts', 'SK-A1-01', 21, 'A'],
  ['SMA-FAN-01', 'Вентилаторска единица SMA CORE2', 'fans', 'SMA', 6200, 4, 2, 'europv', 'SK-A1-02', 7, 'A'],
  ['SUN-FAN-01', 'Вентилатор Sungrow SG110CX', 'fans', 'Sungrow', 5100, 3, 5, 'europv', 'SK-A1-03', 7, 'A'],
  ['FLT-AIR-01', 'Комплет филтри за воздух за инвертор', 'filters', 'Генерички', 1200, 10, 24, 'elek', 'SK-A2-01', 3, 'B'],
  ['SPD-DC-T2', 'DC пренапонска заштита тип 2, 1000 V', 'protection', 'DEHN', 7800, 4, 3, 'europv', 'SK-A2-02', 7, 'A'],
  ['SPD-AC-T2', 'AC пренапонска заштита тип 2, 3+1', 'protection', 'DEHN', 6900, 3, 5, 'europv', 'SK-A2-03', 7, 'B'],
  ['FUSE-15A', 'PV осигурувач 15 A 1000 V gPV', 'protection', 'Mersen', 380, 30, 60, 'elek', 'SK-B1-01', 2, 'A'],
  ['FUSE-HOLDER', 'Носач за PV осигурувач 10x38', 'protection', 'Mersen', 450, 10, 18, 'elek', 'SK-B1-02', 2, 'C'],
  ['MC4-PAIR', 'Пар MC4 конектори', 'connectors', 'Stäubli', 260, 50, 120, 'elek', 'SK-B1-03', 2, 'A'],
  ['MC4-TOOL', 'Уметок за MC4 алат за кримпување', 'tools', 'Stäubli', 5400, 1, 2, 'elek', 'SK-B2-01', 5, 'C'],
  ['CBL-DC-6', 'Соларен кабел 6 mm² (m)', 'cables', 'Prysmian', 95, 200, 650, 'elek', 'SK-C1-01', 2, 'B'],
  ['CBL-DC-4', 'Соларен кабел 4 mm² (m)', 'cables', 'Prysmian', 70, 200, 150, 'elek', 'SK-C1-02', 2, 'C'],
  ['HUA-COMM', 'Huawei Smart Dongle 4G', 'communication', 'Huawei', 9800, 1, 2, 'sts', 'SK-A3-01', 21, 'B'],
  ['SMA-COMM', 'Комуникациска плочка SMA', 'communication', 'SMA', 14500, 1, 1, 'europv', 'SK-A3-02', 10, 'B'],
  ['SUN-COMM', 'Sungrow WiNet-S dongle', 'communication', 'Sungrow', 7200, 1, 3, 'europv', 'SK-A3-03', 10, 'B'],
  ['MCB-AC-160', 'AC прекинувач 160 A 3P', 'switchgear', 'Schneider Electric', 18500, 1, 2, 'elek', 'SK-B3-01', 5, 'B'],
  ['RCD-300', 'Заштитна струјна склопка 300 mA 4P', 'switchgear', 'Schneider Electric', 9600, 1, 1, 'elek', 'SK-B3-02', 5, 'C'],
  ['IGBT-SMA', 'Модул на енергетски степен SMA', 'power', 'SMA', 68000, 0, 1, 'isb', 'SK-A4-01', 14, 'A'],
  ['MOD-JA550', 'ПВ панел JA Solar JAM72S30-550/MR (резервен)', 'modules', 'JA Solar', 6800, 10, 14, 'sts', 'SK-D1-01', 21, 'B'],
  ['INV-HUA100', 'Huawei SUN2000-100KTL-M2 (резервен уред)', 'inverters', 'Huawei', 330000, 1, 1, 'sts', 'SK-D2-01', 21, 'A'],
  ['CLEAN-KIT', 'Комплет за чистење панели (четка + деминерализирана вода)', 'consumables', 'Генерички', 3500, 2, 4, 'elek', 'SK-C2-01', 3, 'C'],
  ['TORQ-KIT', 'Комплет динамометриски одвртувачи', 'tools', 'Wera', 8900, 1, 1, 'elek', 'SK-B2-02', 5, 'C'],
  ['LABEL-UV', 'Ролна UV-отпорни QR етикети (500)', 'consumables', 'Генерички', 2400, 2, 1, 'elek', 'SK-C2-02', 5, 'C'],
  ['GLAND-M25', 'Кабелски уводник M25 IP68 (10 парчиња)', 'connectors', 'Lapp', 650, 10, 22, 'elek', 'SK-B1-04', 2, 'C'],
  ['SEAL-KIT', 'Комплет заптивки за врата на инвертор', 'consumables', 'Генерички', 1500, 3, 6, 'europv', 'SK-A4-02', 7, 'C'],
];

// Model-specific spare part numbers (history and follow-up WOs).
export const FAN = { hua100: 'HUA-FAN-01', sma110: 'SMA-FAN-01', sun110: 'SUN-FAN-01' };
export const COMM = { hua100: 'HUA-COMM', sma110: 'SMA-COMM', sun110: 'SUN-COMM' };

export const partId = (pn) => `part_${pn.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
