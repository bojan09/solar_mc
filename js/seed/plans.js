import { dateStatus } from '../domain/pm.js';

// V2.8: plan fields added to existing templates/occurrences (shared with migration v12).
// Open occurrences already overdue are marked as notified so an upgrade does not flood alerts.
export function normalisePlans({ templates, occurrences, today, at }) {
  const tpls = templates.map((t) => ({ planType: 'preventive', typeId: null, modelId: null, priority: null, inspectionTemplateId: null, ...t }));
  const occs = occurrences.map((o) => {
    const open = ['upcoming', 'due', 'overdue', 'wo_created'].includes(o.status);
    return { inspectionId: null, ...o, overdueNotifiedAt: o.overdueNotifiedAt ?? (open && o.dueDate < today ? at : null) };
  });
  return { templates: tpls, occurrences: occs };
}

const DAY = 86400000;
const plus = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const SITE_TECH = { SK01: 'usr_e1', SR01: 'usr_e2', ST01: 'usr_e3' };

// SYNTHETIC plans per equipment type, one corrective campaign and two inspection plans (seed v15).
// Anchors sit after the lead window, so every first occurrence is upcoming and the evaluator stays a no-op.
export const TYPE_PLANS = [
  { key: 'trf_annual', name: 'Годишен сервис на трансформатор', targetKind: 'device', typeId: 'type_transformer', interval: { n: 1, unit: 'year' }, estHours: 4, requiresPermit: true, offset: 40,
    tasks: ['Проверка на нивото и бојата на маслото', 'Проверка на силикагелот во дишникот', 'Термална снимка на приклучоците', 'Проверка на заземјувањето и ќелијата', 'Проверка на заштитните релеи (Бухолц, температура)'] },
  { key: 'mtr_annual', name: 'Годишна проверка на броило', targetKind: 'device', typeId: 'type_meter', interval: { n: 1, unit: 'year' }, estHours: 1, requiresPermit: false, offset: 55,
    tasks: ['Споредба на отчитувањето со SCADA', 'Проверка на пломбите', 'Проверка на струјните мерни трансформатори', 'Проверка на комуникацијата со ОДС'] },
  { key: 'log_semi', name: 'Полугодишна проверка на логер', targetKind: 'device', typeId: 'type_datalogger', interval: { n: 6, unit: 'month' }, estHours: 1, requiresPermit: false, offset: 20,
    tasks: ['Преглед на дневникот на грешки', 'Ажурирање на фирмверот', 'Проверка на резервното напојување (UPS)', 'Проверка на комуникацијата со сите инвертори'] },
  { key: 'wst_quarterly', name: 'Квартално одржување на метео станица', targetKind: 'device', typeId: 'type_weather', interval: { n: 3, unit: 'month' }, estHours: 1, requiresPermit: false, offset: 14,
    tasks: ['Чистење на пиранометрите', 'Проверка на нивелирањето на сензорите', 'Споредба на зрачењето со референтната ќелија'] },
  { key: 'string_iv', name: 'Годишна IV-крива на стринг', targetKind: 'string', interval: { n: 1, unit: 'year' }, estHours: 0.5, requiresPermit: true, offset: 120, sites: ['SK01'], limit: 24,
    tasks: ['Мерење на Voc и Isc', 'Снимање на IV-крива', 'Споредба со референтната крива и евидентирање на отстапувањата'] },
  { key: 'spd_replace', name: 'Замена на пренапонски заштити (SPD) по грмотевици', planType: 'corrective', targetKind: 'site', interval: null, estHours: 6, requiresPermit: true, priority: 'high', offset: 45, sites: ['SK01'],
    tasks: ['Исклучување и обезбедување на разводните кутии', 'Замена на SPD-картриџите во сите разводни кутии', 'Проверка на индикаторите и заземјувањето', 'Пуштање во работа и евидентирање'] },
  { key: 'ins_inv_q', name: 'Квартална инспекција на инвертори (план)', planType: 'inspection', targetKind: 'inverter', inspectionTemplateId: 'ist_inv_q', interval: { n: 3, unit: 'month' }, estHours: 1, requiresPermit: false, offset: 10, sites: ['SK01'], tasks: [] },
  { key: 'ins_site_annual', name: 'Годишна инспекција на централа (план)', planType: 'inspection', targetKind: 'site', inspectionTemplateId: 'ist_site_annual', interval: { n: 1, unit: 'year' }, estHours: 6, requiresPermit: false, offset: 90, tasks: [] },
];

export function addPlans({ C, ORG_ID, today, settings }) {
  const at = `${today}T07:00:00Z`;
  const meta = { orgId: ORG_ID, createdAt: '2026-11-20T08:00:00Z', createdBy: 'usr_admin', updatedAt: '2026-11-20T08:00:00Z', updatedBy: 'usr_admin' };
  const byId = new Map(C.positions.map((p) => [p.id, p]));
  const siteOf = (p) => { while (p && p.parentId) p = byId.get(p.parentId); return p; };
  const norm = normalisePlans({ templates: C.pmTemplates, occurrences: C.pmOccurrences, today, at });
  C.pmTemplates = norm.templates;
  C.pmOccurrences = norm.occurrences;
  let n = 0;
  for (const { key, offset, sites, limit, ...t } of TYPE_PLANS) {
    const tpl = { id: `pmt_${key}`, planType: 'preventive', typeId: null, modelId: null, priority: null, inspectionTemplateId: null, ...t, active: true, ...meta };
    C.pmTemplates.push(tpl);
    const targets = C.positions.filter((p) => p.kind === tpl.targetKind && !p.decommissioned && (!tpl.typeId || p.typeId === tpl.typeId) && (!sites || sites.includes(siteOf(p).code)))
      .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })).slice(0, limit || Infinity);
    targets.forEach((pos, i) => {
      const site = siteOf(pos);
      const anchor = plus(today, Math.max(offset + Math.floor(i / 4), settings.pmLeadDays + 2));
      const sched = { id: `pms_${key}_${++n}`, templateId: tpl.id, positionId: pos.id, siteId: site.id, anchorDate: anchor, assigneeId: SITE_TECH[site.code] || (tpl.planType === 'inspection' ? 'usr_e1' : null), active: true, ...meta };
      C.pmSchedules.push(sched);
      C.pmOccurrences.push({ id: `pmo_${key}_${n}`, orgId: ORG_ID, scheduleId: sched.id, templateId: tpl.id, positionId: pos.id, siteId: site.id, dueDate: anchor,
        status: dateStatus(anchor, today, settings.pmLeadDays), workOrderId: null, inspectionId: null, doneAt: null, skipReason: null, overdueNotifiedAt: null, ...meta });
    });
  }
}
