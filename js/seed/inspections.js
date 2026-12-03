import { estimateLoss, priorityFor, SLA_DAYS } from '../domain/priority.js';

// SYNTHETIC inspection programme. Checklists follow the visual-inspection scope of IEC 62446-2 and the string
// tests of IEC 62446-1; the wording is ours, not quoted from the standards.
export const INSPECTION_TEMPLATES = [
  {
    key: 'inv_q', name: 'Квартална инспекција на инвертор', targetKind: 'inverter', items: [
      ['Кућиштето, заптивките на вратата и кабелските уводници се неоштетени', 'IEC 62446-2', 'P09'],
      ['Вентилаторите се вртат слободно, без невообичаена бучава', '', 'P11'],
      ['Филтрите за воздух се чисти', '', 'P04'],
      ['Нема обезбојување или траги од горење на AC/DC приклучоците', 'IEC 62446-2', 'P10'],
      ['Индикаторите на пренапонската заштита се зелени', '', 'P12'],
      ['Дневникот на настани нема повторувачки мрежни исклучувања', '', 'P07'],
      ['Комуникацијата со мониторингот е активна', '', 'P08'],
    ],
  },
  {
    key: 'site_annual', name: 'Годишна визуелна инспекција на централа (IEC 62446-2)', targetKind: 'site', items: [
      ['Стаклото, рамките и задната страна на модулите се неоштетени', 'IEC 62446-2', 'P09'],
      ['Нема видливи топли точки, потемнување или „полжавести траги“', 'IEC 62446-2', 'P10'],
      ['Носечката конструкција е без корозија; спојниците се цврсти', 'IEC 62446-2', 'P09'],
      ['DC каблите се прицврстени и UV-заштитени, без абење', 'IEC 62446-2', 'P03'],
      ['Конекторите се целосно споени, без траги од горење', 'IEC 62446-2', 'P05'],
      ['Разводните кутии се затворени; осигурувачите и пренапонската заштита се исправни', 'IEC 62446-2', 'P12'],
      ['Приклучоците на заземјувањето и изедначувањето на потенцијалот се исправни', 'IEC 62446-2', 'P03'],
      ['Предупредувачките етикети и знаци постојат и се читливи', 'IEC 62446-2', 'P09'],
      ['Вегетацијата не ги засенчува модулите', '', 'P05'],
      ['Оградата, пристапните патишта и одводнувањето се во добра состојба', '', 'P09'],
    ],
  },
  {
    key: 'string', name: 'Проверка на стринг (IEC 62446-1)', targetKind: 'string', items: [
      ['Напонот на отворено коло е во рамки од ±5 % од очекуваниот', 'IEC 62446-1', 'P05'],
      ['Работната струја е во рамки од ±5 % од соседните стрингови', 'IEC 62446-1', 'P05'],
      ['Поларитетот е правилен', 'IEC 62446-1', 'P06'],
      ['Отпорот на изолација е над 1 MΩ', 'IEC 62446-1', 'P03'],
      ['Конекторите и осигурувачите се без оштетување од топлина', '', 'P06'],
    ],
  },
];

// Comment entered on a failed item and the follow-up WO that fixed it, per problem code.
const FOLLOWUP = {
  P03: { comment: 'Оштетена изолација на DC кабелот на влезот во каналот.', c: 'C04', r: 'R03', parts: [['CBL-DC-6', 4]], findings: 'Оштетена изолација на DC кабелот на влезот во кабелскиот канал.', note: 'Поправен оштетениот дел од изолацијата и повторно измерен отпорот на изолација; резултатот е над 1 MΩ.' },
  P04: { comment: 'Филтрите се многу затнати.', c: 'C02', r: 'R05', parts: [], findings: 'Филтрите за воздух се затнати со прашина.', note: 'Исчистени филтрите и ладилникот; инверторот работи без намалување на моќноста при полно оптоварување.' },
  P05: { comment: 'Конекторот има траги од загревање; струјата е околу 8 % пониска.', c: 'C03', r: 'R06', parts: [['MC4-PAIR', 1]], findings: 'Лабав MC4 конектор со траги од загревање.', note: 'Заменет парот MC4 конектори и повторно кримпувани со калибриран алат; струјата на стрингот е во граници.' },
  P06: { comment: 'Прегорен осигурувач на негативниот пол.', c: 'C09', r: 'R01', parts: [['FUSE-15A', 1]], findings: 'Прегорен осигурувач на стрингот.', note: 'Заменет осигурувачот по проверка на поларитетот и Voc; стрингот повторно произведува нормално.' },
  P07: { comment: 'Три мрежни исклучувања во последниот месец.', c: 'C11', r: 'R04', parts: [], findings: 'Повторувачки мрежни исклучувања за време на вечерните врвови.', note: 'Проверени мрежните поставки според барањата на операторот, рестартиран инверторот и настаните пријавени кај операторот.' },
  P08: { comment: 'Прекини во мониторингот од по неколку часа.', c: 'C10', r: 'R07', parts: [], findings: 'Прекините на мониторингот се предизвикани од грешка во фирмверот.', note: 'Ажуриран комуникацискиот фирмвер и потврдено стабилно праќање податоци во текот на 24 часа.' },
  P09: { comment: 'Пронајдено механичко оштетување; направена фотографија.', c: 'C14', r: 'R03', parts: [], findings: 'Механичко оштетување пронајдено при инспекцијата.', note: 'Поправена оштетената компонента и проверена околината; не се пронајдени други дефекти.' },
  P10: { comment: 'Топла точка видлива на термалната снимка.', c: 'C06', r: 'R05', parts: [], findings: 'Локална нечистотија предизвикува топла точка.', note: 'Исчистен засегнатиот модул со деминерализирана вода; термалната снимка потоа не покажува аномалија.' },
  P11: { comment: 'Лежајот на вентилаторот бучи при стартување.', c: 'C01', r: 'R01', parts: [['FAN', 1]], findings: 'Бучен лежај на вентилаторот.', note: 'Заменет вентилаторот и проверен протокот на воздух; температурите на ладилникот се во граници при полно оптоварување.' },
  P12: { comment: 'Индикаторот на пренапонската заштита е црвен.', c: 'C08', r: 'R01', parts: [['SPD-DC-T2', 1]], findings: 'Црвен индикатор на пренапонската заштита.', note: 'Заменет патронот на пренапонската заштита и проверен континуитетот на заземјувањето; индикаторот е повторно зелен.' },
};
const REVIEW_OK = 'Сите ставки се проверени; не е потребна акција.';
const REVIEW_FU = 'Креирани се следствени налози за неисправните ставки.';
const DAY = 86400000, HOUR = 3600000;
const FORCE_FAIL = new Set([3, 11, 17, 26]);

export function addInspections(S, H) {
  const { rng, newId, C, ORG_ID, settings } = S;
  const iso = (t) => new Date(t).toISOString();
  const day = (t) => iso(t).slice(0, 10);
  C.inspectionTemplates = INSPECTION_TEMPLATES.map((t) => ({
    id: `ist_${t.key}`, name: t.name, targetKind: t.targetKind, active: true,
    items: t.items.map(([text, ref, code], i) => ({ id: `iti_${t.key}_${i + 1}`, text, ref, failProblemCode: code })),
    ...H.meta('2025-05-20T08:00:00Z', 'usr_admin'),
  }));
  const tpl = Object.fromEntries(C.inspectionTemplates.map((t) => [t.id.slice(4), t]));
  const inverters = C.positions.filter((p) => p.kind === 'inverter');
  const strings = C.positions.filter((p) => p.kind === 'string');
  const sites = C.positions.filter((p) => p.kind === 'site');
  const bySite = (code, list) => list.filter((p) => H.siteOf(p).code === code);

  // 1. Plan everything first (history + current), number chronologically, then generate.
  const plan = [];
  for (let i = 0; i < 16; i++) plan.push({ kind: 'history', t: tpl.inv_q, pos: rng.pick(inverters), at: H.START + (i * 33 + rng.int(0, 20)) * DAY });
  sites.forEach((s, i) => plan.push({ kind: 'history', t: tpl.site_annual, pos: s, at: Date.parse('2026-03-02T00:00:00Z') + (i * 34 + rng.int(0, 5)) * DAY }));
  for (let i = 0; i < 9; i++) plan.push({ kind: 'history', t: tpl.string, pos: rng.pick(strings), at: H.START + (i * 55 + rng.int(0, 30)) * DAY });
  plan.forEach((x, i) => { x.force = FORCE_FAIL.has(i); x.created = x.at - rng.int(5, 10) * DAY; });
  const T = H.todayMs;
  plan.push(
    { kind: 'assigned', t: tpl.inv_q, pos: rng.pick(bySite('SK01', inverters)), who: 'usr_e1', created: T - 2 * DAY, due: T + 3 * DAY },
    { kind: 'assigned', t: tpl.string, pos: rng.pick(bySite('SK01', strings)), who: 'usr_e2', created: T - 6 * DAY, due: T - DAY },
    { kind: 'in_progress', t: tpl.site_annual, pos: sites.find((s) => s.code === 'BT01'), who: 'usr_e3', created: T - 4 * DAY, due: T + 5 * DAY },
    { kind: 'submitted', t: tpl.inv_q, pos: rng.pick(bySite('BT01', inverters)), who: 'usr_e1', created: T - 5 * DAY, due: T - DAY },
  );
  plan.sort((a, b) => a.created - b.created);
  C.inspections = [];

  const insAudit = (at, actorId, action, ins, key, params = {}) => C.audit.push({
    id: newId('aud'), orgId: ORG_ID, at, actorId, action, entityType: 'inspection', entityId: ins.id, siteId: ins.siteId, positionId: ins.positionId,
    before: null, after: null, reason: null, summary: { key, params: { number: ins.number, ...params } },
  });
  const answer = (it, result, at, by) => ({ result, comment: result === 'fail' ? FOLLOWUP[it.failProblemCode].comment : '', at: iso(at), by });

  plan.forEach((x, idx) => {
    const ins = {
      id: newId('isp'), number: `INS-${String(idx + 1).padStart(4, '0')}`, templateId: x.t.id, templateName: x.t.name, positionId: x.pos.id,
      siteId: H.siteOf(x.pos).id, assigneeId: x.who || rng.pick(H.techs).id, dueDate: day(x.due ?? x.at + 2 * DAY), status: 'assigned',
      items: x.t.items.map((i) => ({ ...i })), answers: {}, proposals: [], dismissed: [], followUps: [], startedAt: null, submittedAt: null, submittedBy: null,
      reviewedAt: null, reviewedBy: null, reviewNote: '', ...H.meta(iso(x.created), 'usr_admin'),
    };
    C.inspections.push(ins);
    insAudit(iso(x.created), 'usr_admin', 'inspection.create', ins, 'audit.ins.create', { template: x.t.name });
    if (x.kind === 'assigned') return;
    const tStart = x.kind === 'history' ? x.at + rng.int(8, 13) * HOUR : T - DAY - 3 * HOUR;
    ins.startedAt = iso(tStart);
    ins.status = 'in_progress';
    if (x.kind === 'in_progress') {
      for (const it of ins.items.slice(0, 5)) ins.answers[it.id] = answer(it, 'pass', tStart + HOUR, ins.assigneeId);
      return;
    }
    const failIds = new Set();
    if (x.kind === 'submitted') ['iti_inv_q_2', 'iti_inv_q_5'].forEach((id) => failIds.add(id));
    if (x.force) failIds.add(rng.pick(ins.items).id);
    for (const it of ins.items) {
      const fail = failIds.has(it.id) || (x.kind === 'history' && rng.chance(0.02));
      const result = fail ? 'fail' : rng.chance(0.03) ? 'na' : 'pass';
      ins.answers[it.id] = answer(it, result, tStart + HOUR, ins.assigneeId);
    }
    const tSubmit = tStart + rng.int(1, 3) * HOUR;
    Object.assign(ins, { status: 'submitted', submittedAt: iso(tSubmit), submittedBy: ins.assigneeId });
    const failed = ins.items.filter((it) => ins.answers[it.id].result === 'fail');
    insAudit(iso(tSubmit), ins.assigneeId, 'inspection.submit', ins, 'audit.ins.submit', { failed: failed.length });
    if (x.kind === 'submitted') { ins.proposals = failed.map((it) => it.id); return; }
    const tReview = tSubmit + rng.int(1, 3) * DAY;
    for (const it of failed) ins.followUps.push({ itemId: it.id, woId: followUpWo(ins, it, tReview).id });
    Object.assign(ins, { status: 'reviewed', reviewedAt: iso(tReview), reviewedBy: 'usr_admin', reviewNote: failed.length ? REVIEW_FU : REVIEW_OK });
    insAudit(iso(tReview), 'usr_admin', 'inspection.review', ins, 'audit.ins.review');
  });

  function followUpWo(ins, item, tMs) {
    const fu = FOLLOWUP[item.failProblemCode];
    const pos = H.pos.get(ins.positionId);
    const loss = estimateLoss({ kwp: H.kwpOf(pos), date: iso(tMs), tariff: settings.tariff });
    const priority = priorityFor(loss.value, settings.priorityThresholds);
    const tech = rng.pick(H.techs);
    const tDone = Math.min(tMs + rng.int(1, 6) * DAY + rng.int(2, 8) * HOUR, H.todayMs - 6 * HOUR);
    const eq = H.unitAt(pos.id, iso(tMs));
    const wo = {
      id: newId('wo'), orgId: ORG_ID, number: 'WO-TMP', type: 'inspection_followup', positionId: pos.id, equipmentId: eq?.id ?? null, siteId: ins.siteId,
      title: item.text, description: ins.answers[item.id].comment, priority, suggestedPriority: priority, priorityOverrideReason: null, status: 'completed',
      assigneeId: tech.id, reportedAt: iso(tMs), reportedBy: 'usr_admin', assignedAt: iso(tMs + 2 * HOUR), startedAt: iso(tDone - 3 * HOUR), completedAt: iso(tDone),
      dueDate: day(tMs + SLA_DAYS[priority] * DAY), problemCode: item.failProblemCode, causeCode: fu.c, remedyCode: fu.r, findings: fu.findings, completionNote: fu.note,
      permit: H.permitAll(), holdReason: null, cancelReason: null, estLostKWh: loss.kwh, estLostValue: loss.value, pmOccurrenceId: null, inspectionId: ins.id,
      comments: [], tasks: [], permitRequired: null, ...H.meta(iso(tMs), 'usr_admin'), updatedAt: iso(tDone), updatedBy: tech.id,
    };
    C.workOrders.push(wo);
    H.addLabour(wo, tech.id, rng.pick([1, 1.5, 2]), tDone);
    for (const [pn0, q] of fu.parts) { const pn = H.partFor(pn0, eq); if (pn) H.issuePart(wo, pn, q, tDone - HOUR, tech.id); }
    H.audit(iso(tMs), 'usr_admin', 'wo.create', wo, 'audit.ins.followUp', { ins: ins.number });
    H.audit(iso(tDone), tech.id, 'wo.transition', wo, 'audit.wo.completed', {}, { before: { status: 'in_progress' }, after: { status: 'completed' } });
    return wo;
  }
}
