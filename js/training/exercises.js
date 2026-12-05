import * as H from '../domain/hierarchy.js';
import { PERMIT_ITEMS, costLinesOf, MIN_NOTE } from '../domain/workorders.js';

// V3.10 practical exercises. Each runs in the training sandbox (an in-memory copy of synthetic data) and is judged from what the
// person really did there: the audit log of the sandbox and the records it left. `setup` prepares the scenario through the same
// actions the app uses. `checks` are evaluated after every change; the exercise passes when all are true.
const T = (mk, en) => ({ mk, en });
const did = (ctx, action, pred = () => true) => ctx.repo.all('audit').some((a) => a.actorId === ctx.user.id && a.action === action && a.at >= ctx.startedAt && pred(a));
const created = (ctx, kind) => ctx.repo.all('positions').some((p) => p.kind === kind && p.createdBy === ctx.user.id && p.createdAt >= ctx.startedAt);
const wo = (ctx) => ctx.repo.get('workOrders', ctx.data.woId);
const DONE = ['completed', 'closed'];
const norm = (s) => String(s ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
const firstInverter = (repo) => repo.all('positions').find((p) => p.kind === 'inverter' && H.currentEquipment(repo, p.id));
const admin = (repo) => repo.all('users').find((u) => u.role === 'admin' && u.active);
const otherTech = (repo, user) => repo.all('users').find((u) => u.role === 'technician' && u.active && u.id !== user.id);

export const EXERCISES = [
  { id: 'tech-complete-wo', roles: ['technician'], minutes: 12,
    title: T('Завршете работен налог', 'Complete a work order'),
    intro: T('На вас ви е доделен налог за бучава на вентилаторот на инвертер. Минете го целиот тек: од прифаќање до завршување.', 'A work order about fan noise on an inverter is assigned to you. Take it through the whole flow, from accepting to completing.'),
    steps: [
      { mk: 'Отворете **Моја работа** и најдете го налогот „Вежба: бучава на вентилатор“.', en: 'Open **My work** and find the order "Training: fan noise".', href: '#/my' },
      { mk: 'Притиснете **Прифати**.', en: 'Press **Accept**.' },
      { mk: 'Штиклирајте ги сите точки од **Дозвола за работа**.', en: 'Tick every item of the **Permit to work**.' },
      { mk: 'Притиснете **Започни**, па внесете труд (на пр. 2 часа).', en: 'Press **Start work**, then record labour (for example 2 hours).' },
      { mk: 'Изберете код на проблем, причина и поправка и впишете наоди.', en: 'Choose a problem, cause and remedy code and write the findings.' },
      { mk: 'Притиснете **Заврши** со белешка од најмалку 40 знаци.', en: 'Press **Complete** with a note of at least 40 characters.' },
    ],
    setup(ctx) {
      const pos = firstInverter(ctx.repo);
      const r = ctx.as(admin(ctx.repo), 'wo.create', { positionId: pos.id, title: 'Вежба: бучава на вентилатор / Training: fan noise', description: 'The inverter fan is louder than usual since this morning.', type: 'corrective', assigneeId: ctx.user.id });
      return { woId: r.result.id, href: `#/work-orders/${r.result.id}` };
    },
    checks: [
      { id: 'accepted', label: T('Налогот е прифатен', 'Order accepted'), test: (c) => ['accepted', 'in_progress', ...DONE].includes(wo(c)?.status) },
      { id: 'permit', label: T('Дозволата за работа е пополнета', 'Permit to work completed'), test: (c) => PERMIT_ITEMS.every((k) => wo(c)?.permit?.[k]) },
      { id: 'labour', label: T('Евидентиран е труд', 'Labour recorded'), test: (c) => costLinesOf(c.repo, c.data.woId).some((l) => l.kind === 'labour') },
      { id: 'codes', label: T('Кодови и наоди', 'Codes and findings'), test: (c) => !!(wo(c)?.problemCode && wo(c)?.causeCode && wo(c)?.remedyCode && String(wo(c)?.findings || '').trim()) },
      { id: 'completed', label: T('Налогот е завршен со белешка', 'Order completed with a note'), test: (c) => DONE.includes(wo(c)?.status) && String(wo(c)?.completionNote || '').trim().length >= MIN_NOTE },
    ] },
  { id: 'tech-fault', roles: ['technician'], minutes: 6,
    title: T('Пријавете дефект', 'Report a fault'),
    intro: T('Додека сте на терен забележувате дека еден инвертер покажува грешка. Пријавете го.', 'In the field you notice an inverter showing an error. Report it.'),
    steps: [
      { mk: 'Притиснете **Пријави дефект**.', en: 'Press **Report fault**.', href: '#/faults/new' },
      { mk: 'Изберете инвертер, категорија и сериозност.', en: 'Choose an inverter, a category and a severity.' },
      { mk: 'Напишете наслов и опис (најмалку 10 знаци) и испратете.', en: 'Write a title and a description (at least 10 characters) and submit.' },
    ],
    setup: () => ({ href: '#/faults/new' }),
    checks: [
      { id: 'reported', label: T('Дефектот е пријавен', 'Fault reported'), test: (c) => did(c, 'fault.report') },
      { id: 'described', label: T('Описот има најмалку 10 знаци', 'Description has at least 10 characters'), test: (c) => c.repo.all('faults').some((f) => f.createdBy === c.user.id && f.createdAt >= c.startedAt && String(f.description || '').trim().length >= 10) },
    ] },
  { id: 'tech-create-wo', roles: ['technician'], minutes: 6,
    title: T('Создадете работен налог', 'Create a work order'),
    intro: T('Забележавате дека на еден инвертер му треба чистење на филтрите. Создадете работен налог со јасен опис.', 'You notice an inverter needs its filters cleaned. Create a work order with a clear description.'),
    steps: [
      { mk: 'Отворете **Работни налози** и притиснете **Нов работен налог**.', en: 'Open **Work orders** and press **New work order**.', href: '#/work-orders/new' },
      { mk: 'Изберете позиција (инвертер).', en: 'Choose a position (an inverter).' },
      { mk: 'Напишете јасен наслов и опис, па создадете.', en: 'Write a clear title and description, then create.' },
    ],
    setup: () => ({ href: '#/work-orders/new' }),
    checks: [
      { id: 'created', label: T('Налогот е создаден', 'Order created'), test: (c) => did(c, 'wo.create') },
      { id: 'clear', label: T('Наслов од најмалку 8 знаци и опис', 'Title of at least 8 characters and a description'), test: (c) => c.repo.all('workOrders').some((w) => w.reportedBy === c.user.id && w.reportedAt >= c.startedAt && String(w.title).trim().length >= 8 && String(w.description || '').trim().length >= 10) },
    ] },
  { id: 'tech-inspection', roles: ['technician'], minutes: 10,
    title: T('Извршете инспекција', 'Run an inspection'),
    intro: T('Доделена ви е инспекција на инвертер. Одговорете на сите ставки и поднесете.', 'An inverter inspection is assigned to you. Answer every item and submit.'),
    steps: [
      { mk: 'Отворете **Инспекции** и изберете ја доделената инспекција.', en: 'Open **Inspections** and choose the assigned inspection.', href: '#/inspections' },
      { mk: 'За секоја ставка изберете Во ред, Неисправно или Н/П. Неисправна ставка бара коментар.', en: 'For each item choose OK, Fail or N/A. A failed item needs a comment.' },
      { mk: 'Притиснете **Поднеси инспекција**.', en: 'Press **Submit inspection**.' },
    ],
    setup(ctx) {
      const tpl = ctx.repo.all('inspectionTemplates').find((t) => t.targetKind === 'inverter' && t.active !== false);
      const r = ctx.as(admin(ctx.repo), 'inspection.create', { templateId: tpl.id, positionId: firstInverter(ctx.repo).id, assigneeId: ctx.user.id, dueDate: ctx.today });
      return { insId: r.result.id, href: `#/inspections/${r.result.id}` };
    },
    checks: [
      { id: 'answered', label: T('Сите ставки се одговорени', 'Every item answered'), test: (c) => { const i = c.repo.get('inspections', c.data.insId); return !!i && i.items.length > 0 && i.items.every((it) => i.answers?.[it.id]?.result); } },
      { id: 'submitted', label: T('Инспекцијата е поднесена', 'Inspection submitted'), test: (c) => ['submitted', 'reviewed'].includes(c.repo.get('inspections', c.data.insId)?.status) },
    ] },
  { id: 'viewer-find', roles: ['viewer'], minutes: 8,
    title: T('Најдете информации', 'Find information'),
    intro: T('Како набљудувач само читате. Најдете две информации во апликацијата и внесете ги одговорите.', 'As a viewer you only read. Find two pieces of information in the app and enter the answers.'),
    steps: [
      { mk: 'Користете го пребарувањето горе за да ја најдете единицата со дадениот ID.', en: 'Use the search at the top to find the unit with the given asset ID.' },
      { mk: 'На страницата на единицата прочитајте го серискиот број и во која централа е инсталирана.', en: 'On the unit page read the serial number and the plant it is installed in.' },
      { mk: 'Внесете ги двата одговори подолу.', en: 'Enter both answers below.' },
    ],
    setup(ctx) {
      const e = ctx.repo.all('equipment').find((x) => x.assetCode && H.currentPosition(ctx.repo, x.id) && H.siteOf(ctx.repo, H.currentPosition(ctx.repo, x.id).id));
      const pos = H.currentPosition(ctx.repo, e.id);
      return { assetCode: e.assetCode, serial: e.serial, plant: H.siteOf(ctx.repo, pos.id).code, href: `#/search?q=${encodeURIComponent(e.assetCode)}` };
    },
    context: (ctx) => ({ mk: `ID на единицата: ${ctx.data.assetCode}`, en: `Asset ID: ${ctx.data.assetCode}` }),
    answers: [
      { id: 'serial', label: T('Сериски број', 'Serial number'), expected: (c) => c.data.serial },
      { id: 'plant', label: T('Код на централата', 'Plant code'), expected: (c) => c.data.plant },
    ],
    checks: [
      { id: 'serial', label: T('Точен сериски број', 'Correct serial number'), test: (c) => norm(c.answers.serial) === norm(c.data.serial) },
      { id: 'plant', label: T('Точна централа', 'Correct plant'), test: (c) => norm(c.answers.plant) === norm(c.data.plant) },
    ] },
  { id: 'owner-verify', roles: ['admin'], minutes: 6,
    title: T('Верификувајте завршен налог', 'Verify a completed order'),
    intro: T('Техничар завршил работен налог. Прегледајте го и верификувајте го.', 'A technician has completed a work order. Review it and verify it.'),
    steps: [
      { mk: 'Отворете **Работни налози** и филтрирајте **За верификација**.', en: 'Open **Work orders** and use the **To verify** filter.', href: '#/work-orders' },
      { mk: 'Отворете го налогот и прочитајте ги наодите, трудот и белешката.', en: 'Open the order and read the findings, labour and note.' },
      { mk: 'Притиснете **Верификувај и затвори**.', en: 'Press **Verify & close**.' },
    ],
    setup(ctx) {
      const tech = otherTech(ctx.repo, ctx.user), a = admin(ctx.repo);
      const r = ctx.as(a, 'wo.create', { positionId: firstInverter(ctx.repo).id, title: 'Вежба: верификација / Training: verification', description: 'Fan replaced during training scenario.', type: 'corrective', assigneeId: tech.id });
      const id = r.result.id;
      ctx.as(tech, 'wo.accept', { woId: id });
      for (const item of PERMIT_ITEMS) ctx.as(tech, 'wo.permit', { woId: id, item, done: true });
      ctx.as(tech, 'wo.transition', { woId: id, to: 'in_progress' });
      ctx.as(tech, 'wo.update', { woId: id, changes: { problemCode: 'P11', causeCode: 'C01', remedyCode: 'R01', findings: 'Fan bearing worn, fan replaced.' } });
      ctx.as(tech, 'wo.addLabour', { woId: id, userId: tech.id, hours: 2 });
      ctx.as(tech, 'wo.transition', { woId: id, to: 'completed', completionNote: 'Replaced worn fan and ran a 30 minute test, all values normal.' });
      return { woId: id, href: `#/work-orders/${id}` };
    },
    checks: [{ id: 'verified', label: T('Налогот е верификуван и затворен', 'Order verified and closed'), test: (c) => wo(c)?.status === 'closed' && did(c, 'wo.verify') }] },
  { id: 'owner-plant', roles: ['admin'], minutes: 8,
    title: T('Создадете централа со структура', 'Create a plant with structure'),
    intro: T('Градите нова централа: централа, блок и инвертер.', 'You are building a new plant: a plant, a block and an inverter.'),
    steps: [
      { mk: 'Отворете **Централи** и додадете нова централа со код и име.', en: 'Open **Plants** and add a new plant with a code and name.', href: '#/sites' },
      { mk: 'На централата додајте блок.', en: 'Add a block to the plant.' },
      { mk: 'На блокот додајте инвертер.', en: 'Add an inverter to the block.' },
    ],
    setup: () => ({ href: '#/sites' }),
    checks: [
      { id: 'plant', label: T('Создадена е централа', 'Plant created'), test: (c) => did(c, 'plant.create') },
      { id: 'block', label: T('Додаден е блок', 'Block added'), test: (c) => created(c, 'block') },
      { id: 'inverter', label: T('Додаден е инвертер', 'Inverter added'), test: (c) => created(c, 'inverter') },
    ] },
];
export const exerciseById = (id) => EXERCISES.find((e) => e.id === id) || null;
// The Owner has every capability, so may try any exercise; others only their own role's.
export const exerciseFor = (id, user) => { const e = exerciseById(id); return e && (e.roles.includes(user.role) || user.role === 'admin') ? e : null; };
