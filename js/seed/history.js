import { estimateLoss, priorityFor, SLA_DAYS } from '../domain/priority.js';
import { PERMIT_ITEMS } from '../domain/workorders.js';
import { SUPPLIERS, PARTS, partId, FAN, COMM } from './catalog.js';
import { addMaintenance } from './maintenance.js';
import { addInspections } from './inspections.js';
import { addPurchasing } from './purchasing.js';

const DAY = 86400000, HOUR = 3600000;
const START = Date.parse('2025-06-01T00:00:00Z');
const MONTHS = 18;
const iso = (ms) => new Date(ms).toISOString();
const day = (ms) => iso(ms).slice(0, 10);
const addYears = (ms, n) => { const d = new Date(ms); d.setUTCFullYear(d.getUTCFullYear() + n); return day(d.getTime()); };

// Scenario library. parts: [partNumber | 'FAN' | 'COMM', qty].
const INV = [
  { w: 25, key: 'fan', title: 'Бучава од вентилатор и висока температура на ладилникот', p: 'P11', c: 'C01', r: 'R01', parts: [['FAN', 1]], h: [1, 3], findings: 'Истрошен лежај на вентилаторот; намален проток на воздух и покачена температура на ладилникот.', note: 'Заменет вентилатор, исчистен воздушниот канал и инверторот работеше 30 минути под полно оптоварување; температурите се во граници.' },
  { w: 15, key: 'filter', title: 'Намалена моќност поради прегревање', p: 'P04', c: 'C02', r: 'R05', parts: [['FLT-AIR-01', 1]], h: [1, 2], findings: 'Филтерот за воздух е многу затнат со прашина и полен.', note: 'Заменет комплетот филтри и исчистени ребрата на ладилникот; по рестарт намалувањето на моќноста исчезна, потврдено преку мониторингот.' },
  { w: 10, key: 'iso', title: 'Грешка во изолацијата на DC страна', p: 'P03', c: 'C04', r: 'R03', parts: [['CBL-DC-6', 8], ['MC4-PAIR', 2]], h: [3, 6], findings: 'Оштетување од глодари на DC стринг-кабелот; отпорот на изолација е под границата.', note: 'Отстранет оштетениот дел, поставен нов кабел 6 mm² и пар MC4 конектори; измерен отпор на изолација над 1 MΩ.' },
  { w: 14, key: 'igbt', title: 'Инверторот е исклучен, грешка во енергетскиот степен', p: 'P01', c: 'C12', r: 'R08', parts: [], h: [2, 4], findings: 'Код за грешка во енергетскиот степен; уредот не се вклучува по рестарт.', note: 'Дијагностициран дефект на IGBT, отворен RMA кај производителот и вграден заменски уред; проверките при пуштање во работа се успешни.' },
  { w: 10, key: 'fw', title: 'Нема комуникација со мониторингот', p: 'P08', c: 'C10', r: 'R07', parts: [], h: [0.5, 1.5], findings: 'Комуникацијата прекина по грешка во фирмверот.', note: 'Ажуриран фирмверот на тековната верзија и повторно регистриран во мониторингот; комуникацијата е стабилна 24 часа.' },
  { w: 8, key: 'grid', title: 'Исклучување поради мрежна грешка', p: 'P07', c: 'C11', r: 'R04', parts: [], h: [0.5, 1], findings: 'Регистрирано исклучување поради пренапон во мрежата за време на вечерниот врв.', note: 'Проверени параметрите на мрежата, рестартиран инверторот и потврдено нормално повторно приклучување; настанот е пријавен кај операторот на дистрибутивниот систем.' },
  { w: 10, key: 'spd', title: 'Активиран индикатор на пренапонската заштита по невреме', p: 'P12', c: 'C08', r: 'R01', parts: [['SPD-DC-T2', 1]], h: [1, 2], findings: 'Индикаторот на DC пренапонската заштита е црвен по грмотевичното невреме.', note: 'Заменет патронот на DC пренапонската заштита и проверен континуитетот на заземјувањето; индикаторот повторно е зелен.' },
  { w: 10, key: 'dongle', title: 'Комуникацискиот модул е исклучен', p: 'P08', c: 'C14', r: 'R01', parts: [['COMM', 1]], h: [1, 2], findings: 'Комуникацискиот модул не реагира; нема активност на LED.', note: 'Заменет комуникацискиот модул и конфигурирани APN и ID на централата; податоците повторно се видливи на порталот.' },
];
const STRING = [
  { key: 'mc4', title: 'Ниска струја на стринг', p: 'P05', c: 'C03', r: 'R06', parts: [['MC4-PAIR', 1]], h: [1, 3], findings: 'Изгорен MC4 конектор на стрингот; висок контактен отпор.', note: 'Заменет парот конектори, повторно кримпувани со калибриран алат; струјата на стрингот е повторно во очекуваната вредност.' },
  { key: 'fuse', title: 'Стринг без струја', p: 'P06', c: 'C09', r: 'R01', parts: [['FUSE-15A', 2]], h: [1, 2], findings: 'Прегорени осигурувачи на стрингот на двата пола.', note: 'Заменети двата осигурувачи по проверка на Voc и поларитетот; стрингот произведува нормално.' },
];
const MODULE = { key: 'hot', title: 'Топла точка на модул', p: 'P10', c: 'C06', r: 'R05', parts: [], h: [1, 2], findings: 'Локална нечистотија (птичји измет) предизвикува топла точка.', note: 'Исчистена површината на модулот со деминерализирана вода; термалната снимка потоа не покажува аномалија.' };
const VEG = { key: 'veg', title: 'Засенчување од вегетација на редовите', p: 'P05', c: 'C07', r: 'R09', parts: [], h: [4, 10], findings: 'Трева и плевел го засенчуваат долниот ред модули.', note: 'Искосено меѓу редовите и покрај оградата; долните редови се целосно без сенка, струите на стринговите се израмнети.', external: { vendor: 'Зелена Линија ДООЕЛ', description: 'Изведувач за косење', min: 12000, max: 24000, p: 0.5 } };
const COMMENTS = ['На локација, почнувам дијагностика.', 'Делот е земен од магацинот во Скопје.', 'Производството е вратено, следење 24 часа.', 'Фотографиите се додадени во записот.'];

export function addHistory(S) {
  const { rng, newId, C, ORG_ID, today, settings } = S;
  const todayMs = Date.parse(`${today}T08:00:00Z`);
  const pos = new Map(C.positions.map((p) => [p.id, p]));
  const eqById = new Map(C.equipment.map((e) => [e.id, e]));
  const models = new Map(C.models.map((m) => [m.id, m]));
  const openIns = new Map(C.installations.filter((i) => !i.to).map((i) => [i.positionId, i]));
  const current = (pid) => { const i = openIns.get(pid); return i ? eqById.get(i.equipmentId) : null; };
  const siteOf = (p) => { let x = p; while (x.parentId) x = pos.get(x.parentId); return x; };
  const children = (pid) => C.positions.filter((p) => p.parentId === pid);
  const users = C.users.filter((u) => u.active);
  const techs = users.filter((u) => u.role === 'technician' && /^usr_e\d/.test(u.id));
  const meta = (at, by) => ({ orgId: ORG_ID, createdAt: at, createdBy: by, updatedAt: at, updatedBy: by });
  const audit = (at, actorId, action, wo, key, params = {}, extra = {}) => C.audit.push({
    id: newId('aud'), orgId: ORG_ID, at, actorId, action, entityType: 'workOrder', entityId: wo.id, siteId: wo.siteId,
    positionId: wo.positionId, before: null, after: null, reason: null, summary: { key, params: { number: wo.number, ...params } }, ...extra,
  });

  C.failureCodes = S.failureCodes;
  C.suppliers = SUPPLIERS.map((s) => {
    const { key, ...rest } = s;
    return { id: `sup_${key}`, ...rest, ...meta('2025-01-10T08:00:00Z', 'usr_admin') };
  });
  C.parts = PARTS.map(([pn, name, category, manufacturer, unitCost, minQty, target, sup, location, leadTimeDays, criticality]) => ({
    id: partId(pn), partNumber: pn, name, category, manufacturer, unitCost, minQty, target, supplierId: `sup_${sup}`,
    location, leadTimeDays, criticality, description: '', ...meta('2025-01-10T08:00:00Z', 'usr_admin'),
  }));
  const partByPn = new Map(C.parts.map((p) => [p.partNumber, p]));
  const issued = new Map();
  C.stockMovements = [];
  C.costLines = [];
  C.workOrders = [];
  C.warrantyClaims = [];
  C.approvals = [];

  const kwpOf = (p) => {
    if (p.kind === 'inverter') return p.dcKWp;
    if (p.kind === 'string') return (p.moduleCount * 550) / 1000;
    if (p.kind === 'module') return 0.55;
    return children(p.id).reduce((s, c) => s + kwpOf(c), 0);
  };
  const pickW = (list) => {
    const total = list.reduce((s, x) => s + x.w, 0);
    let r = rng.next() * total;
    for (const x of list) { r -= x.w; if (r < 0) return x; }
    return list[list.length - 1];
  };
  const at = (m, from = 0, to = 29) => START + (m * 30 + rng.int(from, to)) * DAY + rng.int(7, 15) * HOUR;

  // 1. Specs (when/where/what), then sort chronologically so numbers follow time.
  const specs = [];
  const modelKey = (e) => e.modelId.replace('mdl_', '');
  const RATE = { hua100: 0.025, sma110: 0.03, sun110: 0.035 };
  for (const inv of C.positions.filter((p) => p.kind === 'inverter')) {
    const mk = modelKey(current(inv.id));
    for (let m = 0; m < MONTHS; m++) if (rng.next() < RATE[mk]) specs.push({ t: at(m), pos: inv, sc: pickW(INV) });
  }
  const strings = C.positions.filter((p) => p.kind === 'string');
  const modules = C.positions.filter((p) => p.kind === 'module');
  for (let m = 0; m < MONTHS; m++) {
    if (rng.chance(0.8)) specs.push({ t: at(m), pos: rng.pick(strings), sc: rng.pick(STRING) });
    if (rng.chance(0.25)) specs.push({ t: at(m), pos: rng.pick(modules), sc: MODULE });
  }
  for (const site of C.positions.filter((p) => p.kind === 'site')) {
    const blocks = children(site.id);
    for (let q = 0; q < 6; q++) if (rng.chance(0.85)) specs.push({ t: START + (q * 91 + rng.int(0, 60)) * DAY + 8 * HOUR, pos: rng.pick(blocks), sc: VEG });
  }
  specs.sort((a, b) => a.t - b.t);

  let n = 0;
  let replaced = 0;
  const addCost = (wo, f, by, atIso) => C.costLines.push({ id: newId('cost'), workOrderId: wo.id, purchaseOrderId: null, warrantyClaimId: null, note: '', date: atIso.slice(0, 10), ...f, ...meta(atIso, by) });
  const issuePart = (wo, pn, qty, atMs, by) => {
    const p = partByPn.get(pn);
    issued.set(pn, (issued.get(pn) || 0) + qty);
    C.stockMovements.push({ id: newId('mv'), partId: p.id, kind: 'issue', qty: -qty, unitCost: p.unitCost, workOrderId: wo.id, purchaseOrderId: null, reason: wo.number, at: iso(atMs), ...meta(iso(atMs), by) });
    addCost(wo, { kind: 'part', partId: p.id, quantity: qty, unitCost: p.unitCost, amount: qty * p.unitCost, note: p.name }, by, iso(atMs));
  };
  const addLabour = (wo, userId, hours, atMs) => addCost(wo, { kind: 'labour', userId, hours, quantity: hours, unitCost: settings.labourRate, amount: Math.round(hours * settings.labourRate) }, userId, iso(atMs));
  const permitAll = () => Object.fromEntries(PERMIT_ITEMS.map((k) => [k, true]));
  const newWo = (p, sc, tReport, reporter, extra) => {
    n++;
    const loss = estimateLoss({ kwp: kwpOf(p), date: iso(tReport), tariff: settings.tariff });
    const priority = priorityFor(loss.value, settings.priorityThresholds);
    const eq = current(p.id);
    return {
      id: newId('wo'), orgId: ORG_ID, number: `WO-${String(n).padStart(6, '0')}`, type: 'corrective',
      positionId: p.id, equipmentId: eq?.id ?? null, siteId: siteOf(p).id, title: sc.title, description: sc.findings,
      priority, suggestedPriority: priority, priorityOverrideReason: null, status: 'open', assigneeId: null,
      reportedAt: iso(tReport), reportedBy: reporter.id, assignedAt: null, startedAt: null, completedAt: null,
      dueDate: day(tReport + SLA_DAYS[priority] * DAY), problemCode: sc.p, causeCode: null, remedyCode: null,
      findings: '', completionNote: '', permit: {}, waitReason: null, cancelReason: null, estLostKWh: loss.kwh, estLostValue: loss.value,
      pmOccurrenceId: null, inspectionId: null, comments: [], ...meta(iso(tReport), reporter.id), ...extra,
    };
  };

  function replaceUnit(p, old, tMs, disposition, by) {
    const m = models.get(old.modelId);
    const ins = openIns.get(p.id);
    Object.assign(ins, { to: iso(tMs), endReason: 'replaced', updatedAt: iso(tMs), updatedBy: by });
    const unit = {
      id: newId('eq'), modelId: m.id, serial: `${m.serialPrefix}${rng.int(100000000, 999999999)}`, status: 'operational', lifecycle: 'installed',
      purchaseDate: day(tMs), purchaseCost: m.price, warrantyEnd: addYears(tMs, m.warrantyYears), replacesId: old.id, replacedById: null, ...meta(iso(tMs), by),
    };
    Object.assign(old, { lifecycle: disposition, status: 'out_of_service', replacedById: unit.id, updatedAt: iso(tMs), updatedBy: by });
    C.equipment.push(unit);
    eqById.set(unit.id, unit);
    const ni = { id: newId('ins'), equipmentId: unit.id, positionId: p.id, from: iso(tMs), to: null, reason: 'replacement', endReason: null, ...meta(iso(tMs), by) };
    C.installations.push(ni);
    openIns.set(p.id, ni);
    C.audit.push({ id: newId('aud'), orgId: ORG_ID, at: iso(tMs), actorId: 'usr_admin', action: 'equipment.replace', entityType: 'position', entityId: p.id, siteId: siteOf(p).id, positionId: p.id, before: { equipmentId: old.id, serial: old.serial }, after: { equipmentId: unit.id, serial: unit.serial }, reason: 'Дефект на енергетскиот степен', summary: { key: 'audit.equipment.replace', params: { code: p.code, old: old.serial, new: unit.serial } } });
    return unit;
  }

  // 2. Completed history.
  const CLAIM_STEPS = [['draft', 0], ['submitted', 1], ['approved', 7], ['shipped', 9], ['credited', 40]];
  const CLAIM_STOP = ['credited', 'shipped', 'submitted'];
  for (const s of specs) {
    const reporter = rng.pick(users);
    const tech = rng.pick(techs);
    const tAssign = s.t + rng.int(1, 24) * HOUR;
    const tStart = tAssign + rng.int(2, 48) * HOUR;
    const tDone = tStart + rng.int(1, 72) * HOUR;
    if (tDone > todayMs - DAY) continue;
    const sc = s.sc;
    const wo = newWo(s.pos, sc, s.t, reporter, {});
    let remedy = sc.r, note = sc.note;
    const eq = current(s.pos.id);
    const ext = [];
    let replacePlan = false;
    if (sc.key === 'igbt') {
      if (replaced < 3 && eq && eq.warrantyEnd >= day(tDone)) replacePlan = true;
      else { remedy = 'R03'; note = 'Енергетскиот степен е поправен од надворешниот сервисен партнер; уредот е тестиран под оптоварување и вратен во работа.'; ext.push({ vendor: 'Инвертер Сервис Балкан ДООЕЛ', description: 'Поправка на енергетски степен', amount: rng.int(38, 52) * 1000 }); }
    }
    if (sc.external && rng.chance(sc.external.p)) ext.push({ vendor: sc.external.vendor, description: sc.external.description, amount: rng.int(sc.external.min / 1000, sc.external.max / 1000) * 1000 });
    Object.assign(wo, {
      status: 'completed', assigneeId: tech.id, assignedAt: iso(tAssign), startedAt: iso(tStart), completedAt: iso(tDone),
      causeCode: sc.c, remedyCode: remedy, findings: sc.findings, completionNote: note, permit: permitAll(),
      comments: rng.chance(0.5) ? [{ id: newId('cmt'), at: iso(tStart + HOUR), userId: tech.id, text: rng.pick(COMMENTS) }] : [],
      updatedAt: iso(tDone), updatedBy: tech.id,
    });
    C.workOrders.push(wo);
    const hours = Math.round(rng.float(sc.h[0], sc.h[1]) * 2) / 2 || 0.5;
    if (hours >= 3) {
      const helper = rng.pick(techs.filter((u) => u.id !== tech.id));
      addLabour(wo, tech.id, Math.ceil(hours / 2 * 2) / 2, tDone);
      addLabour(wo, helper.id, Math.floor(hours / 2 * 2) / 2 || 0.5, tDone);
    } else addLabour(wo, tech.id, hours, tDone);
    const mk = eq ? modelKey(eq) : null;
    for (const [pn0, qty] of sc.parts) {
      const pn = pn0 === 'FAN' ? FAN[mk] : pn0 === 'COMM' ? COMM[mk] : pn0;
      if (pn) issuePart(wo, pn, qty, tDone - HOUR, tech.id);
    }
    for (const x of ext) addCost(wo, { kind: 'external', quantity: 1, unitCost: x.amount, amount: x.amount, vendor: x.vendor, note: x.description }, tech.id, iso(tDone));
    audit(iso(s.t), reporter.id, 'wo.create', wo, 'audit.wo.create', { title: wo.title });
    audit(iso(tDone), tech.id, 'wo.transition', wo, 'audit.wo.completed', {}, { before: { status: 'in_progress' }, after: { status: 'completed' } });
    if (replacePlan) {
      const m = models.get(eq.modelId);
      const unit = replaceUnit(s.pos, eq, tDone, 'rma', 'usr_admin');
      addCost(wo, { kind: 'replacement', equipmentId: unit.id, quantity: 1, unitCost: m.price, amount: m.price, note: `${m.manufacturer} ${m.model} ${unit.serial}` }, 'usr_admin', iso(tDone));
      const stop = CLAIM_STOP[replaced];
      const history = [];
      for (const [st, d] of CLAIM_STEPS) {
        const tt = tDone + d * DAY;
        if (tt > todayMs) break;
        history.push({ at: iso(tt), status: st, by: 'usr_admin' });
        if (st === stop) break;
      }
      const last = history[history.length - 1];
      const claim = {
        id: newId('wc'), workOrderId: wo.id, equipmentId: eq.id, manufacturer: m.manufacturer, status: last.status,
        rmaNumber: history.some((h) => h.status === 'approved') ? `RMA-${rng.int(100000, 999999)}` : '',
        creditedAmount: last.status === 'credited' ? m.price : 0, note: '', history, ...meta(iso(tDone), 'usr_admin'),
      };
      C.warrantyClaims.push(claim);
      if (claim.status === 'credited') {
        C.costLines.push({ id: newId('cost'), workOrderId: wo.id, purchaseOrderId: null, warrantyClaimId: claim.id, kind: 'warranty_credit', quantity: 1, unitCost: -m.price, amount: -m.price, date: last.at.slice(0, 10), note: `RMA ${claim.rmaNumber}`, ...meta(last.at, 'usr_admin') });
      }
      replaced++;
    }
  }

  // 3. A module removed after hail (empty position awaiting an approved replacement).
  const hailPos = modules[rng.int(0, modules.length - 1)];
  const hailUnit = current(hailPos.id);
  const tHail = todayMs - 14 * DAY;
  const hailReporter = techs[0];
  const hailWo = newWo(hailPos, { title: 'Скршено стакло на модул по град', findings: 'Предното стакло на еден модул е скршено; стрингот е изолиран.', p: 'P09' }, tHail, hailReporter, {});
  Object.assign(hailWo, {
    status: 'completed', assigneeId: hailReporter.id, assignedAt: iso(tHail + HOUR), startedAt: iso(tHail + 2 * HOUR), completedAt: iso(tHail + 5 * HOUR),
    causeCode: 'C14', remedyCode: 'R02', findings: 'Предното стакло на еден модул е скршено по град; во редот не се пронајдени други оштетувања.',
    completionNote: 'Отстранет оштетениот модул и стрингот безбедно премостен; заменски модул е побаран преку одобрување.', permit: permitAll(),
  });
  C.workOrders.push(hailWo);
  addLabour(hailWo, hailReporter.id, 2, tHail + 5 * HOUR);
  audit(iso(tHail), hailReporter.id, 'wo.create', hailWo, 'audit.wo.create', { title: hailWo.title });
  audit(iso(tHail + 5 * HOUR), hailReporter.id, 'wo.transition', hailWo, 'audit.wo.completed');
  const hi = openIns.get(hailPos.id);
  Object.assign(hi, { to: iso(tHail + 4 * HOUR), endReason: 'removed' });
  openIns.delete(hailPos.id);
  Object.assign(hailUnit, { lifecycle: 'scrapped', status: 'out_of_service' });

  // 4. Active WOs for every non-operational inverter.
  const CYCLE = ['open', 'assigned', 'in_progress', 'accepted', 'assigned', 'in_progress', 'waiting_parts'];
  const ACTIVE_SC = { not_working: [INV[3], INV[1]], in_maintenance: [INV[0], INV[4], INV[6]] };
  const troubled = C.positions.filter((p) => p.kind === 'inverter' && ['not_working', 'in_maintenance'].includes(current(p.id)?.status))
    .sort((a, b) => a.code.localeCompare(b.code));
  const activeByPos = new Map();
  troubled.forEach((p, i) => {
    const eq = current(p.id);
    const sc = rng.pick(ACTIVE_SC[eq.status]);
    const tReport = todayMs - rng.int(1, 20) * DAY - rng.int(0, 6) * HOUR;
    const reporter = rng.pick(users);
    const status = CYCLE[i % CYCLE.length];
    const wo = newWo(p, sc, tReport, reporter, { description: sc.findings });
    if (status !== 'open') {
      const tech = rng.pick(techs);
      Object.assign(wo, { status, assigneeId: tech.id, assignedAt: iso(tReport + 3 * HOUR) });
      if (status !== 'assigned') wo.acceptedAt = iso(tReport + 5 * HOUR);
      if (status === 'in_progress' || status === 'waiting_parts') {
        Object.assign(wo, { startedAt: iso(tReport + 20 * HOUR), permit: permitAll(), causeCode: sc.c });
        addLabour(wo, tech.id, 1.5, tReport + 22 * HOUR);
      }
      if (status === 'waiting_parts') wo.waitReason = 'Се чека резервен дел од добавувачот';
    }
    C.workOrders.push(wo);
    activeByPos.set(p.id, wo);
    audit(iso(tReport), reporter.id, 'wo.create', wo, 'audit.wo.create', { title: wo.title });
  });

  // 5. Pending approvals.
  const nw = troubled.find((p) => current(p.id).status === 'not_working');
  if (nw) {
    const m = models.get(current(nw.id).modelId);
    const wo = activeByPos.get(nw.id);
    C.approvals.push({
      id: newId('apr'), type: 'replace_equipment', status: 'pending', note: 'Дефектот на енергетскиот степен е потврден на лице место; резервен уред е достапен.',
      payload: { positionId: nw.id, modelId: m.id, serial: `${m.serialPrefix}${rng.int(100000000, 999999999)}`, disposition: 'rma', reason: 'Дефект на енергетскиот степен', woId: wo.id, cost: m.price },
      requestedBy: wo.reportedBy === 'usr_admin' ? techs[1].id : wo.reportedBy, requestedAt: iso(todayMs - DAY), decidedBy: null, decidedAt: null, decisionNote: null,
      siteId: siteOf(nw).id, positionId: nw.id, ...meta(iso(todayMs - DAY), techs[1].id),
    });
  }
  C.approvals.push({
    id: newId('apr'), type: 'create_equipment', status: 'pending', note: 'Замена за модулот отстранет по град.',
    payload: { positionId: hailPos.id, modelId: 'mdl_ja550', serial: `JA2105${rng.int(100000000, 999999999)}`, reason: 'Замена на модулот отстранет поради оштетување од град', cost: 6800 },
    requestedBy: hailReporter.id, requestedAt: iso(tHail + 6 * HOUR), decidedBy: null, decidedAt: null, decisionNote: null,
    siteId: siteOf(hailPos).id, positionId: hailPos.id, ...meta(iso(tHail + 6 * HOUR), hailReporter.id),
  });

  // 6. Preventive maintenance programme and inspections share the helpers above.
  const unitAt = (posId, atIso) => {
    const i = C.installations.find((x) => x.positionId === posId && x.from <= atIso && (!x.to || x.to > atIso));
    return i ? eqById.get(i.equipmentId) : null;
  };
  const partFor = (pn, eq) => (pn === 'FAN' ? (eq ? FAN[modelKey(eq)] : null) : pn === 'COMM' ? (eq ? COMM[modelKey(eq)] : null) : pn);
  const H = { meta, audit, addLabour, addCost, issuePart, permitAll, siteOf, techs, users, unitAt, partFor, kwpOf, pos, todayMs, START };
  addMaintenance(S, H);
  addInspections(S, H);

  // 7. Purchase history, then opening stock = target + issued − received, so the ledger ends at the catalog target.
  const { received, count: poCount } = addPurchasing(S, partByPn);
  for (const p of C.parts) {
    C.stockMovements.unshift({ id: newId('mv'), partId: p.id, kind: 'receive', qty: p.target + (issued.get(p.partNumber) || 0) - (received.get(p.id) || 0), unitCost: p.unitCost, workOrderId: null, purchaseOrderId: null, reason: 'Почетна залиха', at: '2025-05-20T08:00:00Z', ...meta('2025-05-20T08:00:00Z', 'usr_admin') });
  }
  for (const p of C.parts) delete p.target;
  renumber(C);
  return { woCount: C.workOrders.length, poCount };
}

// WO numbers follow time across corrective, preventive and follow-up work; audit params and stock references follow.
function renumber(C) {
  const num = new Map();
  [...C.workOrders].sort((a, b) => a.reportedAt.localeCompare(b.reportedAt) || a.id.localeCompare(b.id))
    .forEach((w, i) => { w.number = `WO-${String(i + 1).padStart(6, '0')}`; num.set(w.id, w.number); });
  for (const a of C.audit) if (a.entityType === 'workOrder' && num.has(a.entityId) && a.summary?.params) a.summary.params.number = num.get(a.entityId);
  for (const m of C.stockMovements) if (m.workOrderId && num.has(m.workOrderId)) m.reason = num.get(m.workOrderId);
  C.workOrders.sort((a, b) => a.number.localeCompare(b.number));
}
