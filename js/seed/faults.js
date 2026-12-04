// Fault reports and condition reports (V2.10). SYNTHETIC demo data.
// faultsFromInspections is shared by seed v14 and migration v11: every failed inspection item becomes a fault,
// resolved / wo_created per its follow-up WO; pending proposals stay New.
import { defaultInsKind } from '../domain/inspections.js';

const PROBLEM_CATEGORY = { P01: 'electrical', P02: 'electrical', P03: 'electrical', P04: 'mechanical', P05: 'electrical', P06: 'electrical', P07: 'electrical', P08: 'communication', P09: 'mechanical', P10: 'environmental', P11: 'mechanical', P12: 'safety' };

export function normaliseTemplates(templates) {
  return templates.map((t) => ({ ...t, kind: t.kind || defaultInsKind(t.targetKind), items: t.items.map((i) => ({ failSeverity: 'major', recommendation: '', ...i })) }));
}

export function faultsFromInspections({ inspections, workOrders, unitAt, siteOf, orgId, start = 0 }) {
  const wos = new Map(workOrders.map((w) => [w.id, w]));
  const faults = [];
  let n = start;
  for (const ins of inspections) {
    if (!['submitted', 'reviewed'].includes(ins.status) || (ins.faultIds && ins.faultIds.length)) continue;
    const ids = [];
    for (const item of ins.items) {
      const a = ins.answers?.[item.id];
      if (a?.result !== 'fail') continue;
      const link = (ins.followUps || []).find((f) => f.itemId === item.id);
      const wo = link && wos.get(link.woId);
      const pending = (ins.proposals || []).includes(item.id);
      const status = wo ? (['completed', 'closed'].includes(wo.status) ? 'resolved' : wo.status === 'cancelled' ? 'triaged' : 'wo_created') : pending ? 'new' : 'dismissed';
      const at = ins.submittedAt || ins.createdAt;
      const f = {
        id: `flt_${ins.id}_${item.id}`, number: `FLT-${String(++n).padStart(6, '0')}`, positionId: ins.positionId, equipmentId: unitAt(ins.positionId), siteId: ins.siteId ?? siteOf(ins.positionId),
        title: item.text, description: a.comment || '', recommendedAction: item.recommendation || '', category: PROBLEM_CATEGORY[item.failProblemCode] || 'electrical', severity: item.failSeverity || 'major',
        problemCode: item.failProblemCode || null, status, source: 'inspection', inspectionId: ins.id, itemId: item.id, conditionReportId: null,
        woId: wo && status !== 'triaged' ? wo.id : null, dismissReason: status === 'dismissed' ? 'Отфрлено при преглед на инспекцијата' : null,
        triagedBy: wo || !pending ? ins.reviewedBy || ins.submittedBy : null, triagedAt: wo || !pending ? ins.reviewedAt || at : null,
        resolvedAt: status === 'resolved' ? wo.closedAt || wo.completedAt : null, orgId, createdAt: at, createdBy: ins.submittedBy || ins.assigneeId, updatedAt: at, updatedBy: ins.submittedBy || ins.assigneeId,
      };
      faults.push(f);
      ids.push(f.id);
      if (wo) wo.faultIds = [...new Set([...(wo.faultIds || []), f.id])];
    }
    ins.faultIds = ids;
  }
  return { faults, count: n };
}

// Open demo faults and condition reports on SK01: three cracked panels on one string, an inverter fault, condition ratings.
export function addFaults({ C, ORG_ID, today }) {
  const pos = (code) => C.positions.find((p) => p.code === code);
  const kids = (id, kind) => C.positions.filter((p) => p.parentId === id && p.kind === kind).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const unitAt = (pid) => C.installations.find((i) => i.positionId === pid && !i.to)?.equipmentId || null;
  const site = C.positions.find((p) => p.kind === 'site' && p.code === 'SK01');
  const day = (d, h = 9) => new Date(Date.parse(`${today}T00:00:00Z`) - d * 86400000 + h * 3600000).toISOString();
  let n = C.orgs[0].counters.fault || 0;
  const fault = (p, f, at, by) => {
    const rec = { id: `flt_demo_${++n}`, number: `FLT-${String(n).padStart(6, '0')}`, positionId: p.id, equipmentId: unitAt(p.id), siteId: site.id, recommendedAction: '', problemCode: null, status: 'new', source: 'manual',
      inspectionId: null, itemId: null, conditionReportId: null, woId: null, dismissReason: null, triagedBy: null, triagedAt: null, resolvedAt: null, orgId: ORG_ID, createdAt: at, createdBy: by, updatedAt: at, updatedBy: by, ...f };
    C.faults.push(rec);
    C.audit.push({ id: `aud_${rec.id}`, orgId: ORG_ID, at, actorId: by, action: 'fault.report', entityType: 'fault', entityId: rec.id, siteId: site.id, positionId: p.id, before: null, after: { severity: rec.severity }, reason: null, summary: { key: 'audit.fault.report', params: { number: rec.number, title: rec.title } } });
    return rec;
  };
  const str = C.positions.find((p) => p.kind === 'string' && p.code.startsWith('SK01-A-INV01-S03'));
  if (str) {
    for (const m of kids(str.id, 'module').slice(4, 7)) fault(m, { title: `Напукнато стакло на панел ${m.code.split('-').pop()}`, description: 'Видлива пукнатина по град; можна топла точка.', category: 'mechanical', severity: 'major', problemCode: 'P09', recommendedAction: 'Термографија и замена на панелот.' }, day(2), 'usr_e1');
  }
  const inv = pos('SK01-B-INV02');
  if (inv) fault(inv, { title: 'Повремен прекин на комуникација', description: 'Логерот губи врска 2–3 пати дневно.', category: 'communication', severity: 'minor', problemCode: 'P08', status: 'triaged', triagedBy: 'usr_mc1', triagedAt: day(1), recommendedAction: 'Провери RS485 кабел и терминатор.' }, day(3), 'usr_e3');
  const str2 = C.positions.find((p) => p.kind === 'string' && p.code.startsWith('SK01-C-'));
  if (str2) fault(str2, { title: 'Ниска струја на стринг', description: 'Струјата е 30% под соседните стрингови.', category: 'electrical', severity: 'major', problemCode: 'P05' }, day(1, 11), 'usr_e2');
  C.orgs[0].counters.fault = n;
  // Condition reports on SK01 inverters.
  let c = 0;
  const invs = C.positions.filter((p) => p.kind === 'inverter' && p.code.startsWith('SK01')).slice(0, 3);
  const ratings = [4, 3, 2];
  invs.forEach((p, i) => {
    const eq = unitAt(p.id);
    if (!eq) return;
    const at = day(10 - i * 3);
    C.conditionReports.push({ id: `cr_demo_${++c}`, number: `CR-${String(c).padStart(6, '0')}`, equipmentId: eq, positionId: p.id, siteId: site.id, rating: ratings[i],
      observations: ['Чисто, без забелешки; вентилаторите тивки.', 'Прашина на филтрите; благо зголемена температура.', 'Корозија на AC стегите; оштетена заптивка на вратата.'][i],
      recommendedAction: ['', 'Чистење на филтри при следниот сервис.', 'Замена на заптивка и стеги во рок од еден месец.'][i], nextCheckDate: null, inspectionId: null, faultId: null,
      orgId: ORG_ID, createdAt: at, createdBy: 'usr_e1', updatedAt: at, updatedBy: 'usr_e1' });
  });
  C.orgs[0].counters.condition = c;
}
