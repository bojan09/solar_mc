import { dueAt, dateStatus, taskList } from '../domain/pm.js';

// SYNTHETIC preventive-maintenance programme, rolled out per site in 2025–2026.
// Intervals and tasks are generic industry practice until vendor manuals arrive (docs/gaps.md #7).
export const PM_TEMPLATES = [
  {
    key: 'inv_annual', name: 'Годишен сервис на инвертор', targetKind: 'inverter', interval: { n: 12, unit: 'month' }, estHours: 2, requiresPermit: true,
    tasks: ['Проверка на кућиштето, заптивките на вратата и кабелските уводници', 'Чистење или замена на влезните филтри за воздух', 'Проверка на вентилаторите за бучава и слободно вртење',
      'Дотегнување на AC и DC приклучоците според спецификацијата', 'Термална снимка на приклучоците под оптоварување', 'Преглед на дневникот на настани; ажурирање на фирмверот по потреба'],
    note: 'Годишниот сервис е завршен: филтрите се исчистени, вентилаторите проверени, приклучоците дотегнати и снимена термална слика; нема дефекти.',
  },
  {
    key: 'site_walk', name: 'Квартален обиколен преглед на централата', targetKind: 'site', interval: { n: 3, unit: 'month' }, estHours: 4, requiresPermit: false,
    tasks: ['Ограда, порти и предупредувачки знаци се исправни', 'Редови панели: кршење, нечистотија, засенчување', 'Носечка конструкција и видливи приклучоци на заземјувањето',
      'Визуелна проверка на разводните кутии и стринг-осигурувачите', 'Одводнување и вегетација покрај редовите', 'Камерите и осветлувањето на локацијата работат'],
    note: 'Обиколниот преглед е завршен низ сите редови; нема дефекти што бараат корективна работа. Забелешките се внесени во листата.',
  },
  {
    key: 'clean', name: 'Чистење на модули', targetKind: 'site', interval: { n: 6, unit: 'month' }, estHours: 2, requiresPermit: true,
    tasks: ['Проверка на методологијата и осигурувањето на изведувачот', 'Чистење на модулите со деминерализирана вода', 'Проверка на исчистените редови за остатоци',
      'Евидентирање на струите на стринговите пред и по чистењето'],
    note: 'Чистењето е завршено од изведувачот низ сите редови; проверките не покажуваат остатоци, а струите на стринговите се подобрени.',
  },
];

// [template, site, first due date, days between consecutive positions]
const PROGRAMME = [
  ['site_walk', 'SR01', '2025-06-05', 0], ['site_walk', 'ST01', '2025-06-02', 0], ['site_walk', 'SK01', '2025-06-09', 0],
  ['site_walk', 'BT01', '2025-06-16', 0], ['site_walk', 'KV01', '2025-06-24', 0],
  ['clean', 'SK01', '2025-07-07', 0], ['clean', 'BT01', '2025-07-14', 0], ['clean', 'ST01', '2025-07-21', 0], ['clean', 'KV01', '2025-07-23', 0], ['clean', 'SR01', '2025-07-28', 0],
  ['inv_annual', 'SR01', '2025-12-01', 1], ['inv_annual', 'ST01', '2026-03-09', 1], ['inv_annual', 'SK01', '2026-04-06', 1],
  ['inv_annual', 'BT01', '2026-05-04', 1], ['inv_annual', 'KV01', '2026-06-15', 2],
];
// Default technician per site (decision 1); BT01 and KV01 schedules stay unassigned to show both cases.
const SITE_TECH = { SK01: 'usr_e1', SR01: 'usr_e2', ST01: 'usr_e3' };
const CLEANER = 'Чист Панел ДООЕЛ';
const SKIP_REASON = 'Пристапот до локацијата е блокиран по обилни дождови; одложено за следниот циклус.';
const DAY = 86400000, HOUR = 3600000;
const ms = (d) => Date.parse(`${d}T00:00:00Z`);
const addDaysIso = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);

// Historic occurrences are done (a few skipped, some late). Recently overdue site-level work is still open,
// so the demo always shows overdue PM. Everything in the due window has an open WO.
function outcome(rng, due, today, siteLevel) {
  const age = (ms(today) - ms(due)) / DAY;
  if (age > 14) return rng.chance(0.03) ? 'skipped' : 'done';
  if (age > 0) return !siteLevel && rng.chance(0.6) ? 'done' : 'open';
  return 'open';
}

export function addMaintenance(S, H) {
  const { rng, newId, C, ORG_ID, today, settings } = S;
  const iso = (t) => new Date(t).toISOString();
  const lead = settings.pmLeadDays;
  C.pmTemplates = PM_TEMPLATES.map(({ key, note, ...t }) => ({ id: `pmt_${key}`, ...t, active: true, ...H.meta('2025-05-20T08:00:00Z', 'usr_admin') }));
  const tplByKey = Object.fromEntries(PM_TEMPLATES.map((t) => [t.key, { ...t, id: `pmt_${t.key}` }]));
  C.pmSchedules = [];
  C.pmOccurrences = [];
  const sites = new Map(C.positions.filter((p) => p.kind === 'site').map((s) => [s.code, s]));

  for (const [key, code, first, step] of PROGRAMME) {
    const tpl = tplByKey[key];
    const site = sites.get(code);
    const targets = tpl.targetKind === 'site' ? [site]
      : C.positions.filter((p) => p.kind === tpl.targetKind && H.siteOf(p).id === site.id).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
    targets.forEach((pos, i) => {
      const anchor = addDaysIso(first, i * step);
      const sched = { id: newId('pms'), templateId: tpl.id, positionId: pos.id, siteId: site.id, anchorDate: anchor, assigneeId: SITE_TECH[code] || null, active: true, ...H.meta(iso(ms(anchor) - 14 * DAY), 'usr_admin') };
      C.pmSchedules.push(sched);
      for (let k = 0; ; k++) {
        const due = dueAt(anchor, tpl.interval, k);
        const occ = { id: newId('pmo'), orgId: ORG_ID, scheduleId: sched.id, templateId: tpl.id, positionId: pos.id, siteId: site.id, dueDate: due, status: 'upcoming', workOrderId: null, doneAt: null, skipReason: null, ...H.meta(sched.createdAt, 'system') };
        if (dateStatus(due, today, lead) === 'upcoming') { C.pmOccurrences.push(occ); break; }
        const out = outcome(rng, due, today, tpl.targetKind === 'site');
        const wo = buildPmWo(S, H, tpl, pos, site, occ, sched, out);
        occ.workOrderId = wo.id;
        occ.createdAt = wo.reportedAt;
        occ.updatedAt = wo.updatedAt;
        if (out === 'open') { occ.status = 'wo_created'; C.pmOccurrences.push(occ); break; }
        occ.status = out === 'done' ? 'done' : 'skipped';
        occ.doneAt = out === 'done' ? wo.completedAt : null;
        occ.skipReason = out === 'skipped' ? SKIP_REASON : null;
        C.pmOccurrences.push(occ);
      }
    });
  }

  function buildPmWo(S2, H2, tpl, pos, site, occ, sched, out) {
    const reportMs = ms(occ.dueDate) - lead * DAY + 6 * HOUR;
    const unit = H2.unitAt(pos.id, iso(reportMs));
    const tech = sched.assigneeId ? C.users.find((u) => u.id === sched.assigneeId) : rng.pick(H2.techs);
    const wo = {
      id: newId('wo'), orgId: ORG_ID, number: 'WO-TMP', type: 'preventive', positionId: pos.id, equipmentId: unit?.id ?? null, siteId: site.id,
      title: tpl.name, description: '', priority: 'low', suggestedPriority: 'low', priorityOverrideReason: null, status: 'open', assigneeId: sched.assigneeId,
      reportedAt: iso(reportMs), reportedBy: 'system', assignedAt: sched.assigneeId ? iso(reportMs) : null, startedAt: null, completedAt: null,
      dueDate: occ.dueDate, problemCode: null, causeCode: null, remedyCode: null, findings: '', completionNote: '', permit: {}, waitReason: null, cancelReason: null,
      estLostKWh: 0, estLostValue: 0, pmOccurrenceId: occ.id, inspectionId: null, comments: [], tasks: taskList(tpl), permitRequired: tpl.requiresPermit,
      ...H2.meta(iso(reportMs), 'system'),
    };
    C.workOrders.push(wo);
    H2.audit(iso(reportMs), 'system', 'wo.create', wo, 'audit.pm.wo', { template: tpl.name });
    if (out === 'skipped') {
      const t = reportMs + 3 * DAY;
      Object.assign(wo, { status: 'cancelled', cancelReason: SKIP_REASON, updatedAt: iso(t), updatedBy: 'usr_admin' });
      H2.audit(iso(t), 'usr_admin', 'wo.transition', wo, 'audit.wo.cancelled', {}, { reason: SKIP_REASON });
      return wo;
    }
    if (out === 'open') {
      if (!wo.assigneeId && ms(occ.dueDate) < H2.todayMs) Object.assign(wo, { status: 'assigned', assigneeId: tech.id, assignedAt: iso(reportMs + 4 * HOUR) });
      else if (wo.assigneeId) wo.status = 'assigned';
      return wo;
    }
    const late = rng.chance(0.08);
    let doneMs = ms(occ.dueDate) + (late ? rng.int(9, 20) : rng.int(-5, 4)) * DAY + rng.int(9, 15) * HOUR;
    doneMs = Math.max(Math.min(doneMs, H2.todayMs - 6 * HOUR), reportMs + 26 * HOUR);
    const hours = Math.max(0.5, Math.round(rng.float(tpl.estHours * 0.75, tpl.estHours * 1.3) * 2) / 2);
    const tAssign = reportMs + rng.int(2, 8) * HOUR;
    Object.assign(wo, {
      status: 'completed', assigneeId: tech.id, assignedAt: wo.assignedAt || iso(tAssign), startedAt: iso(Math.max(tAssign + HOUR, doneMs - (hours + 1) * HOUR)),
      completedAt: iso(doneMs), completionNote: tpl.note, tasks: wo.tasks.map((x) => ({ ...x, done: true })),
      permit: tpl.requiresPermit ? H2.permitAll() : {}, updatedAt: iso(doneMs), updatedBy: tech.id,
    });
    H2.addLabour(wo, tech.id, hours, doneMs);
    if (tpl.key === 'inv_annual' && unit?.modelId === 'mdl_sun110') H2.issuePart(wo, 'FLT-AIR-01', 1, doneMs - HOUR, tech.id);
    if (tpl.key === 'clean') {
      const amount = Math.round(H2.kwpOf(pos) * 9 / 1000) * 1000;
      H2.addCost(wo, { kind: 'external', quantity: 1, unitCost: amount, amount, vendor: CLEANER, note: 'Изведувач за чистење модули' }, tech.id, iso(doneMs));
    }
    H2.audit(iso(doneMs), tech.id, 'wo.transition', wo, 'audit.wo.completed', {}, { before: { status: 'in_progress' }, after: { status: 'completed' } });
    return wo;
  }
}
