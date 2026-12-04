// Failure taxonomy (ISO 14224 / EN 13306 vocabulary). Labels in both UI languages.
export const FAILURE_CODES = [
  ['problem', 'P01', 'Inverter offline', 'Инверторот е исклучен'],
  ['problem', 'P02', 'Inverter derating', 'Намалена моќност на инверторот'],
  ['problem', 'P03', 'Isolation fault', 'Грешка во изолацијата'],
  ['problem', 'P04', 'Overtemperature', 'Прегревање'],
  ['problem', 'P05', 'String low current', 'Ниска струја на стринг'],
  ['problem', 'P06', 'String zero current', 'Нулта струја на стринг'],
  ['problem', 'P07', 'Grid fault trip', 'Исклучување поради мрежна грешка'],
  ['problem', 'P08', 'Communication loss', 'Прекин на комуникација'],
  ['problem', 'P09', 'Physical damage', 'Физичко оштетување'],
  ['problem', 'P10', 'Hot spot / thermal anomaly', 'Топла точка / термичка аномалија'],
  ['problem', 'P11', 'Fan noise', 'Бучава од вентилатор'],
  ['problem', 'P12', 'SPD indicator tripped', 'Активиран индикатор на пренапонска заштита'],
  ['cause', 'C01', 'Fan failure', 'Дефект на вентилатор'],
  ['cause', 'C02', 'Clogged filter', 'Затнат филтер'],
  ['cause', 'C03', 'Connector burn (MC4)', 'Изгорен конектор (MC4)'],
  ['cause', 'C04', 'Cable damage (rodents)', 'Оштетен кабел (глодари)'],
  ['cause', 'C05', 'PID', 'PID деградација'],
  ['cause', 'C06', 'Soiling', 'Нечистотија'],
  ['cause', 'C07', 'Shading / vegetation', 'Засенчување / вегетација'],
  ['cause', 'C08', 'SPD end of life', 'Истрошена пренапонска заштита'],
  ['cause', 'C09', 'Fuse blown', 'Прегорен осигурувач'],
  ['cause', 'C10', 'Firmware bug', 'Грешка во фирмверот'],
  ['cause', 'C11', 'Grid disturbance', 'Пречки во мрежата'],
  ['cause', 'C12', 'IGBT / power stage failure', 'Дефект на IGBT / енергетски степен'],
  ['cause', 'C13', 'Water ingress', 'Продор на вода'],
  ['cause', 'C14', 'Unknown', 'Непознато'],
  ['remedy', 'R01', 'Replace component', 'Замена на компонента'],
  ['remedy', 'R02', 'Replace unit', 'Замена на уредот'],
  ['remedy', 'R03', 'Repair', 'Поправка'],
  ['remedy', 'R04', 'Reset / restart', 'Ресетирање / рестарт'],
  ['remedy', 'R05', 'Clean', 'Чистење'],
  ['remedy', 'R06', 'Retorque / reterminate', 'Затегнување / повторно поврзување'],
  ['remedy', 'R07', 'Firmware update', 'Ажурирање на фирмверот'],
  ['remedy', 'R08', 'Warranty RMA', 'Гаранциско враќање (RMA)'],
  ['remedy', 'R09', 'Vegetation control', 'Контрола на вегетација'],
  ['remedy', 'R10', 'No fault found', 'Не е пронајден дефект'],
];

export const WARRANTY_REMEDIES = ['R02', 'R08'];

// Fault category per problem code (V2.9).
export const PROBLEM_CATEGORY = {
  P01: 'electrical', P02: 'electrical', P03: 'electrical', P04: 'mechanical', P05: 'electrical', P06: 'electrical',
  P07: 'electrical', P08: 'communication', P09: 'mechanical', P10: 'environmental', P11: 'mechanical', P12: 'safety',
};
export const failureCodeRecords = (orgId) => FAILURE_CODES.map(([kind, code, en, mk]) => ({ id: code, orgId, kind, code, label: { en, mk }, ...(kind === 'problem' ? { category: PROBLEM_CATEGORY[code] || 'electrical' } : {}) }));

export function codeLabel(repo, id, lang) {
  const c = id && repo.get('failureCodes', id);
  return c ? `${c.code} · ${c.label[lang] || c.label.en}` : '—';
}
