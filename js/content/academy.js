// V3.9 learning paths. A lesson points at a documentation article (single source of text) or a guided tour; V3.10 adds practical
// exercises and V3.11 assessments to the same modules. Durations are honest reading/doing estimates in minutes.
// roles: who the path is recommended for. The Owner can open every path and assign any path to anyone.
const T = (mk, en) => ({ mk, en });

export const PATHS = [
  { id: 'technician', roles: ['technician'], order: 1, title: T('Техничар на терен', 'Field technician'), summary: T('Од првата најава до самостојно ажурирање на работни налози, дефекти и инспекции.', 'From your first sign-in to updating work orders, faults and inspections on your own.'),
    modules: [
      { id: 'start', title: T('Започнување', 'Getting started'), goal: T('Се најавувате и се снаоѓате во апликацијата.', 'You can sign in and find your way around.'), requires: [], lessons: [
        { id: 'signin', kind: 'read', ref: 'signin', minutes: 5, goal: T('Се најавувате, го менувате PIN-от и јазикот.', 'Sign in, change your PIN and language.') },
        { id: 'navigation', kind: 'read', ref: 'navigation', minutes: 5, goal: T('Го користите менито, пребарувањето и помошта.', 'Use the menu, search and help.') },
        { id: 'tour-app', kind: 'tour', ref: 'app', minutes: 3, goal: T('Ја завршувате турата на апликацијата.', 'Complete the app tour.') },
        { id: 'academy', kind: 'read', ref: 'academy', minutes: 3, goal: T('Знаете како работи Академијата.', 'Know how the Academy works.') },
        { id: 'qr', kind: 'read', ref: 'qr-scan', minutes: 4, goal: T('Отворате опрема од QR етикета.', 'Open equipment from a QR label.') } ] },
      { id: 'workorders', title: T('Работни налози', 'Work orders'), goal: T('Прифаќате, ажурирате и завршувате налози.', 'Accept, update and complete orders.'), requires: ['start'], lessons: [
        { id: 'read-wo', kind: 'read', ref: 'workorders-read', minutes: 6, goal: T('Ги читате статусите и филтрите.', 'Read statuses and filters.') },
        { id: 'mywork', kind: 'read', ref: 'my-work', minutes: 6, goal: T('Прифаќате, одбивате и мерите време.', 'Accept, decline and time your work.') },
        { id: 'create', kind: 'read', ref: 'wo-create', minutes: 6, goal: T('Создавате јасен налог.', 'Create a clear order.') },
        { id: 'update', kind: 'read', ref: 'wo-update', minutes: 8, goal: T('Знаете што се бара за завршување.', 'Know what completion requires.') },
        { id: 'photos', kind: 'read', ref: 'wo-photos', minutes: 4, goal: T('Прилагате фотографии и коментари.', 'Attach photos and comments.') },
        { id: 'tour-wo', kind: 'tour', ref: 'workorders', minutes: 3, goal: T('Ја завршувате турата на налозите.', 'Complete the work orders tour.') } ] },
      { id: 'faults', title: T('Дефекти и инспекции', 'Faults and inspections'), goal: T('Пријавувате дефекти и пополнувате инспекции.', 'Report faults and complete inspections.'), requires: ['workorders'], lessons: [
        { id: 'fault', kind: 'read', ref: 'fault-report', minutes: 5, goal: T('Пријавувате дефект со фотографии.', 'Report a fault with photos.') },
        { id: 'inspection', kind: 'read', ref: 'inspection-run', minutes: 6, goal: T('Пополнувате и поднесувате инспекција.', 'Fill in and submit an inspection.') } ] },
      { id: 'practice', title: T('Практична вежба', 'Hands-on practice'), goal: T('Вежбате на безбедни податоци за обука.', 'Practise on safe training data.'), requires: ['workorders', 'faults'], lessons: [
        { id: 'ex-complete', kind: 'exercise', ref: 'tech-complete-wo', minutes: 12, goal: T('Минувате цел налог од прифаќање до завршување.', 'Take a whole order from accepting to completing.') },
        { id: 'ex-fault', kind: 'exercise', ref: 'tech-fault', minutes: 6, goal: T('Пријавувате дефект.', 'Report a fault.') },
        { id: 'ex-create', kind: 'exercise', ref: 'tech-create-wo', minutes: 6, goal: T('Создавате јасен налог.', 'Create a clear work order.') },
        { id: 'ex-inspection', kind: 'exercise', ref: 'tech-inspection', minutes: 10, goal: T('Извршувате и поднесувате инспекција.', 'Run and submit an inspection.') } ] },
      { id: 'equipment', title: T('Опрема и документи', 'Equipment and documents'), goal: T('Ја наоѓате опремата, нејзината историја и документите.', 'Find equipment, its history and documents.'), requires: ['start'], lessons: [
        { id: 'plants', kind: 'read', ref: 'plants', minutes: 5, goal: T('Ја разбирате структурата на централата.', 'Understand the plant structure.') },
        { id: 'unit', kind: 'read', ref: 'equipment-unit', minutes: 6, goal: T('Ја читате страницата на единица.', 'Read a unit page.') },
        { id: 'docs', kind: 'read', ref: 'documents-find', minutes: 4, goal: T('Наоѓате прирачници и дијаграми.', 'Find manuals and diagrams.') },
        { id: 'tour-eq', kind: 'tour', ref: 'equipment', minutes: 3, goal: T('Ја завршувате турата на опремата.', 'Complete the equipment tour.') } ] },
      { id: 'help', title: T('Помош и следни чекори', 'Help and next steps'), goal: T('Знаете каде да побарате помош.', 'Know where to get help.'), requires: ['workorders'], lessons: [
        { id: 'faq', kind: 'read', ref: 'faq-technician', minutes: 4, goal: T('Ги знаете границите на улогата.', 'Know the limits of your role.') },
        { id: 'missing', kind: 'read', ref: 'trouble-missing', minutes: 3, goal: T('Знаете зошто нешто не се гледа.', 'Know why something is not shown.') } ] },
      { id: 'assessment', title: T('Завршна проверка', 'Final assessment'), goal: T('Го проверувате знаењето и добивате сертификат.', 'Check what you learned and earn a certificate.'), requires: ['practice', 'equipment', 'help'], lessons: [
        { id: 'quiz', kind: 'quiz', ref: 'technician', minutes: 10, goal: T('Положувате проверка со најмалку 80%.', 'Pass the assessment with at least 80%.') } ] },
    ] },
  { id: 'viewer', roles: ['viewer'], order: 2, title: T('Набљудувач', 'Viewer'), summary: T('Како да ги читате централите, опремата, налозите и показателите.', 'How to read plants, equipment, work orders and figures.'),
    modules: [
      { id: 'start', title: T('Започнување', 'Getting started'), goal: T('Се најавувате и се снаоѓате.', 'Sign in and find your way around.'), requires: [], lessons: [
        { id: 'signin', kind: 'read', ref: 'signin', minutes: 5, goal: T('Се најавувате, го менувате PIN-от и јазикот.', 'Sign in, change your PIN and language.') },
        { id: 'navigation', kind: 'read', ref: 'navigation', minutes: 5, goal: T('Го користите менито, пребарувањето и помошта.', 'Use the menu, search and help.') },
        { id: 'tour-app', kind: 'tour', ref: 'app', minutes: 3, goal: T('Ја завршувате турата на апликацијата.', 'Complete the app tour.') },
        { id: 'academy', kind: 'read', ref: 'academy', minutes: 3, goal: T('Знаете како работи Академијата.', 'Know how the Academy works.') } ] },
      { id: 'plants', title: T('Централи и опрема', 'Plants and equipment'), goal: T('Ги читате централите, опремата и документите.', 'Read plants, equipment and documents.'), requires: ['start'], lessons: [
        { id: 'plants', kind: 'read', ref: 'plants', minutes: 5, goal: T('Ја разбирате структурата.', 'Understand the structure.') },
        { id: 'unit', kind: 'read', ref: 'equipment-unit', minutes: 6, goal: T('Ја читате страницата на единица.', 'Read a unit page.') },
        { id: 'docs', kind: 'read', ref: 'documents-find', minutes: 4, goal: T('Наоѓате документи.', 'Find documents.') },
        { id: 'qr', kind: 'read', ref: 'qr-scan', minutes: 4, goal: T('Отворате опрема од QR етикета.', 'Open equipment from a QR label.') } ] },
      { id: 'work', title: T('Налози и показатели', 'Work orders and figures'), goal: T('Ги читате налозите и показателите.', 'Read work orders and figures.'), requires: ['start'], lessons: [
        { id: 'read-wo', kind: 'read', ref: 'workorders-read', minutes: 6, goal: T('Ги читате статусите.', 'Read statuses.') },
        { id: 'overview', kind: 'read', ref: 'viewer-overview', minutes: 5, goal: T('Знаете каде се показателите.', 'Know where the figures are.') },
        { id: 'v4-view', kind: 'read', ref: 'v4-overview', minutes: 5, goal: T('Ги читате прегледот, инцидентите и состојбата.', 'Read the overview, incidents and condition.') },
        { id: 'tour-dash', kind: 'tour', ref: 'dashboard', minutes: 3, goal: T('Ја завршувате турата на прегледот.', 'Complete the overview tour.') },
        { id: 'tour-wo', kind: 'tour', ref: 'workorders', minutes: 3, goal: T('Ја завршувате турата на налозите.', 'Complete the work orders tour.') } ] },
      { id: 'practice', title: T('Практична вежба', 'Hands-on practice'), goal: T('Наоѓате информации сами.', 'Find information on your own.'), requires: ['plants', 'work'], lessons: [
        { id: 'ex-find', kind: 'exercise', ref: 'viewer-find', minutes: 8, goal: T('Наоѓате сериски број и централа.', 'Find a serial number and a plant.') } ] },
      { id: 'help', title: T('Помош', 'Help'), goal: T('Знаете границите на улогата.', 'Know the limits of your role.'), requires: ['work'], lessons: [
        { id: 'faq', kind: 'read', ref: 'faq-viewer', minutes: 3, goal: T('Знаете што не може да се прави.', 'Know what is not possible.') },
        { id: 'missing', kind: 'read', ref: 'trouble-missing', minutes: 3, goal: T('Знаете зошто нешто не се гледа.', 'Know why something is not shown.') } ] },
      { id: 'assessment', title: T('Завршна проверка', 'Final assessment'), goal: T('Го проверувате знаењето и добивате сертификат.', 'Check what you learned and earn a certificate.'), requires: ['practice', 'help'], lessons: [
        { id: 'quiz', kind: 'quiz', ref: 'viewer', minutes: 10, goal: T('Положувате проверка со најмалку 80%.', 'Pass the assessment with at least 80%.') } ] },
    ] },
  { id: 'owner', roles: ['admin'], order: 3, title: T('Сопственик', 'Owner'), summary: T('Поставување на екипата, одржувањето, набавките, документите и безбедноста на податоците.', 'Setting up the team, maintenance, supply, documents and data safety.'),
    modules: [
      { id: 'setup', title: T('Поставување', 'Setup'), goal: T('Ја поставувате екипата и структурата.', 'Set up the team and the structure.'), requires: [], lessons: [
        { id: 'first', kind: 'read', ref: 'owner-start', minutes: 6, goal: T('Го знаете редоследот на поставување.', 'Know the setup order.') },
        { id: 'people', kind: 'read', ref: 'owner-employees', minutes: 8, goal: T('Создавате луѓе и дозволи.', 'Create people and permissions.') },
        { id: 'plants', kind: 'read', ref: 'owner-plants', minutes: 7, goal: T('Ја градите структурата на централата.', 'Build the plant structure.') },
        { id: 'tour-access', kind: 'tour', ref: 'access', minutes: 3, goal: T('Ја завршувате турата на улогите.', 'Complete the roles tour.') } ] },
      { id: 'ops', title: T('Опрема и одржување', 'Equipment and maintenance'), goal: T('Водите опрема, планови и налози.', 'Run equipment, plans and orders.'), requires: ['setup'], lessons: [
        { id: 'equipment', kind: 'read', ref: 'owner-equipment', minutes: 7, goal: T('Регистрирате, заменувате и увезувате.', 'Register, replace and import.') },
        { id: 'maintenance', kind: 'read', ref: 'owner-maintenance', minutes: 8, goal: T('Доделувате и верификувате налози.', 'Assign and verify orders.') },
        { id: 'qr', kind: 'read', ref: 'owner-qr', minutes: 4, goal: T('Печатите QR етикети.', 'Print QR labels.') },
        { id: 'tour-dash', kind: 'tour', ref: 'dashboard', minutes: 3, goal: T('Ја завршувате турата на прегледот.', 'Complete the overview tour.') } ] },
      { id: 'practice', title: T('Практична вежба', 'Hands-on practice'), goal: T('Вежбате на безбедни податоци за обука.', 'Practise on safe training data.'), requires: ['ops'], lessons: [
        { id: 'ex-verify', kind: 'exercise', ref: 'owner-verify', minutes: 6, goal: T('Верификувате завршен налог.', 'Verify a completed order.') },
        { id: 'ex-plant', kind: 'exercise', ref: 'owner-plant', minutes: 8, goal: T('Градите централа со структура.', 'Build a plant with structure.') } ] },
      { id: 'supply', title: T('Набавка и документи', 'Supply and documents'), goal: T('Водите магацин, набавки и документи.', 'Run warehouse, purchasing and documents.'), requires: ['setup'], lessons: [
        { id: 'supply', kind: 'read', ref: 'owner-supply', minutes: 6, goal: T('Водите залиха и нарачки.', 'Run stock and orders.') },
        { id: 'docs', kind: 'read', ref: 'owner-docs', minutes: 6, goal: T('Водите библиотека и дијаграми.', 'Run the library and diagrams.') } ] },
      { id: 'safety', title: T('Извештаи и безбедност', 'Reports and safety'), goal: T('Правите извештаи и резервни копии.', 'Produce reports and backups.'), requires: ['ops'], lessons: [
        { id: 'reports', kind: 'read', ref: 'owner-reports', minutes: 5, goal: T('Извезувате податоци и извештаи.', 'Export data and reports.') },
        { id: 'backup', kind: 'read', ref: 'owner-backup', minutes: 7, goal: T('Правите и проверувате резервна копија.', 'Make and verify a backup.') },
        { id: 'notifications', kind: 'read', ref: 'owner-notifications', minutes: 4, goal: T('Поставувате правила за известувања.', 'Set notification rules.') } ] },
      { id: 'v4', title: T('Оперативна подготвеност', 'Operational readiness'), goal: T('Водите инциденти, состојба, делови и системски проверки.', 'Run incidents, condition, parts and system checks.'), requires: ['ops'], lessons: [
        { id: 'v4-view', kind: 'read', ref: 'v4-overview', minutes: 5, goal: T('Ги читате прегледите, гаранциите и состојбата.', 'Read the overview, warranty and condition screens.') },
        { id: 'v4-inc', kind: 'read', ref: 'owner-v4-incidents', minutes: 7, goal: T('Бележите инциденти и застој и одобрувате прегледи.', 'Record incidents and downtime and decide reviews.') },
        { id: 'v4-cond', kind: 'read', ref: 'owner-v4-condition', minutes: 6, goal: T('Поставувате показатели и внесувате мерења.', 'Set indicators and enter readings.') },
        { id: 'v4-parts', kind: 'read', ref: 'owner-v4-parts', minutes: 5, goal: T('Од низока залиха до нацрт нарачка.', 'From low stock to a draft order.') },
        { id: 'v4-sys', kind: 'read', ref: 'owner-v4-system', minutes: 6, goal: T('Знаете што апликацијата навистина може.', 'Know what the app can really do.') } ] },
      { id: 'knowledge', title: T('Документација и решавање проблеми', 'Documentation and troubleshooting'), goal: T('Ја одржувате документацијата и решавате проблеми.', 'Keep documentation current and solve problems.'), requires: ['setup'], lessons: [
        { id: 'docs-mgmt', kind: 'read', ref: 'owner-docs-mgmt', minutes: 7, goal: T('Пишувате и објавувате написи.', 'Write and publish articles.') },
        { id: 'academy', kind: 'read', ref: 'owner-academy', minutes: 4, goal: T('Доделувате патеки и поставувате лекции.', 'Assign paths and tune lessons.') },
        { id: 'trouble', kind: 'read', ref: 'owner-trouble', minutes: 5, goal: T('Решавате типични проблеми.', 'Solve typical problems.') } ] },
      { id: 'assessment', title: T('Завршна проверка', 'Final assessment'), goal: T('Го проверувате знаењето и добивате сертификат.', 'Check what you learned and earn a certificate.'), requires: ['practice', 'supply', 'safety', 'knowledge'], lessons: [
        { id: 'quiz', kind: 'quiz', ref: 'owner', minutes: 10, goal: T('Положувате проверка со најмалку 80%.', 'Pass the assessment with at least 80%.') } ] },
    ] },
];
