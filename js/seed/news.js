// Release notes kept as data so the Owner can read, withdraw or follow them with their own announcements.
const ALL = ['admin', 'technician', 'viewer'];
export const RELEASES = [
  { id: 'ann_rel_400', kind: 'release', version: '4.0.0', publishedAt: '2026-12-05T12:00:00Z', pinned: true, audience: ALL,
    title: { mk: 'SolarOps 4.0: оперативна подготвеност', en: 'SolarOps 4.0: operational readiness' },
    body: {
      mk: '## Што е ново\n\n- **Преглед на локации**, оптоварување на техничари и конфликти во распоред.\n- **Одобрувања** со правила, историја и ескалација.\n- **Инциденти и застои**, гаранции и животен циклус.\n- **Показатели на состојба** со рачни мерења и увоз од датотека; **доверливост** со извори.\n- **Резервни делови**: компатибилност, барања за набавка и НАЦРТ нарачки (никогаш автоматски).\n- **Квалитет на податоци**, **интеграции**, **мониторинг** и **подготвеност** што јасно кажува што е вистински и што бара сервер.\n\nМакедонскиот текст на новите екрани треба проверка од мајчин говорител.',
      en: '## What is new\n\n- **Site overview**, technician workload and schedule conflicts.\n- **Approvals** with rules, history and escalation.\n- **Incidents and downtime**, warranty and lifecycle.\n- **Condition indicators** with manual readings and file import; **reliability** with source records.\n- **Spare parts**: compatibility, purchase requests and DRAFT orders (never automatic).\n- **Data quality**, **integrations**, **monitoring** and a **readiness** page that states plainly what is real and what needs a server.\n\nThe Macedonian text of the new screens needs a native-speaker review.' } },
  { id: 'ann_rel_300', kind: 'release', version: '3.0.0', publishedAt: '2026-12-05T08:00:00Z', pinned: true, audience: ALL,
    title: { mk: 'SolarOps 3.0: помош, обука и воведување', en: 'SolarOps 3.0: help, training and onboarding' },
    body: {
      mk: '## Што е ново\n\n- **Воведување** за секоја улога, со зачуван напредок.\n- **Водени тури** што ги означуваат деловите на вистинските екрани.\n- **Помош и прирачници** на македонски и англиски, со пребарување и PDF.\n- **Помош за оваа страница** на секој екран.\n- **Академија** со патеки за учење, вежби на безбедни податоци, проверки и сертификати.\n- **Поддршка:** испратете прашање или предлог до сопственикот.\n\n## Промени во дозволите\n\n- Техничарот повеќе не ги менува опремата, плановите за одржување и библиотеката на документи; пријавува дефекти, создава и ажурира налози и инспекции и додава фотографии.\n- Управувањето со документација е само за сопственикот.',
      en: '## What is new\n\n- **Onboarding** for every role, with saved progress.\n- **Guided tours** that highlight parts of the real screens.\n- **Help and manuals** in Macedonian and English, with search and PDF.\n- **Help for this page** on every screen.\n- **Academy** with learning paths, exercises on safe data, assessments and certificates.\n- **Support:** send a question or suggestion to the Owner.\n\n## Permission changes\n\n- The technician no longer changes equipment, maintenance plans and the document library; they report faults, create and update work orders and inspections, and add photos.\n- Managing documentation is for the Owner only.' } },
  { id: 'ann_rel_250', kind: 'release', version: '2.5.0', publishedAt: '2026-11-20T08:00:00Z', pinned: false, audience: ALL,
    title: { mk: 'SolarOps 2.5: извоз, увоз и резервни копии', en: 'SolarOps 2.5: export, import and backups' },
    body: {
      mk: '## Што е ново\n\n- Три улоги: сопственик, техничар и набљудувач.\n- Извоз во Excel и PDF и историја на увоз и извоз.\n- Шифрирани резервни копии со проверка и враќање.\n- Трафостаници и електрични дијаграми со ознаки.',
      en: '## What is new\n\n- Three roles: Owner, Technician and Viewer.\n- Export to Excel and PDF and an import and export history.\n- Encrypted backups with verification and restore.\n- Transformer stations and electrical diagrams with markers.' } },
];
export function newsRecords(orgId) {
  return RELEASES.map((r) => ({ ...r, orgId, status: 'published', expiresAt: null, createdAt: r.publishedAt, createdBy: 'system', updatedAt: r.publishedAt }));
}
