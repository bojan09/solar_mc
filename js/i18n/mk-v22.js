export default {
  nav: { employees: 'Вработени', roles: 'Улоги и дозволи', group: { administration: 'Администрација' } },
  role: { admin: 'Администратор', management: 'Менаџмент', maintenance_manager: 'Раководител на одржување', maintenance_coordinator: 'Координатор на одржување', technician: 'Техничар', warehouse_manager: 'Магационер', viewer: 'Набљудувач' },
  perm: {
    modules: { assets: 'Средства', workOrders: 'Работни налози', maintenance: 'Одржување и инспекции', documents: 'Документи', supply: 'Магацин и набавка', administration: 'Администрација' },
    caps: {
      view: 'Преглед на записи', editRecords: 'Уредување записи и статус на опрема', directEquipment: 'Вградување/замена на опрема без одобрување', approveEquipment: 'Одобрување барања за опрема',
      createWO: 'Креирање работни налози', updateWO: 'Работа на работни налози', completeWO: 'Завршување работни налози', assignWO: 'Доделување работа и примање известувања', cancelWO: 'Откажување работни налози', woAttachments: 'Прикачување фотографии на налози',
      managePlans: 'Управување со планови за одржување и шаблони за инспекција', uploadInspectionReports: 'Прикачување фотографии од инспекции',
      uploadPhotos: 'Прикачување фотографии', uploadDocs: 'Прикачување документи', replaceAttachments: 'Замена на прилози', delete: 'Бришење документи',
      manageInventory: 'Прием и корекција на залиха', viewPurchasing: 'Преглед на добавувачи и нарачки', managePOs: 'Управување со добавувачи и нарачки',
      viewEmployees: 'Преглед на вработени и улоги', manageEmployees: 'Управување со вработени и одделенија', manageRoles: 'Уредување улоги и дозволи', viewAudit: 'Преглед на дневникот на активности', configure: 'Системски поставки и демо датум',
    },
    capability: 'Дозвола', fromRole: 'Улога: {role}', override: 'Исклучок', effective: 'Важечка', adminAll: 'Администратор: сите дозволи',
    users: 'Активни: {n}', sub: 'Штиклирајте за да доделите дозвола на улога. Промените важат веднаш.', subReadOnly: 'Дозволи по улога (само преглед).', saved: 'Дозволата е ажурирана',
  },
  emp: {
    sub: 'Луѓе, улоги, одделенија и одговорности', tabs: { list: 'Вработени', departments: 'Одделенија' }, new: 'Нов вработен',
    newHelp: 'Новиот вработен се најавува со демо PIN 1234 и може да го промени од корисничкото мени.',
    no: 'Број на вработен', jobTitle: 'Работно место', department: 'Одделение', role: 'Улога', sites: 'Централи', active: 'Активен', inactive: 'Неактивен',
    chips: { active: 'Активни', inactive: 'Неактивни', all: 'Сите' }, allDepartments: 'Сите одделенија', allRoles: 'Сите улоги', email: 'Е-пошта', phone: 'Телефон',
    saved: 'Зачувано', created: 'Вработениот е креиран', permissions: 'Дозволи', work: 'Доделена работа', activity: 'Активност', changeRole: 'Промени улога',
    roleHelp: 'Улогата одредува што лицето може да гледа и прави. Поединечните исклучоци остануваат.',
    deactivate: 'Деактивирај', activate: 'Активирај', deactivateHelp: '{name} веднаш ќе биде одјавен/а и повеќе нема да може да се најави. Историјата останува видлива.',
    deactivated: 'Вработениот е деактивиран', activated: 'Вработениот е активиран', lastLogin: 'Последна најава', deactivatedReason: 'Причина за деактивирање',
    responsibilities: 'Одговорност за централи', responsibilitiesHelp: 'Централи за чие одржување е одговорно ова лице.', defaultTechFor: 'Стандарден техничар на {n} распореди за одржување.',
    openWos: 'Отворени работни налози', openInspections: 'Отворени инспекции', ovRole: 'Според улогата', ovAllow: 'Дозволи', ovDeny: 'Забрани',
  },
  dept: { new: 'Ново одделение', edit: 'Уреди одделение', head: 'Раководител', members: 'Активни членови' },
  err: {
    email_required: 'Е-поштата е задолжителна.', email_taken: 'Оваа е-пошта веќе се користи.', employee_no_taken: 'Овој број на вработен веќе се користи.', invalid_role: 'Невалидна улога.',
    cannot_deactivate_self: 'Не можете да се деактивирате себеси.', last_admin: 'Потребен е барем еден активен администратор.', cannot_change_own_role: 'Не можете да ја промените сопствената улога.',
    role_locked: 'Улогата администратор не може да се менува.', name_taken: 'Ова име веќе се користи.',
  },
  audit: {
    employee: {
      create: 'Креиран вработен {name} ({role})', update: '{name}: изменето {fields}', activate: '{name} е активиран/а', deactivate: '{name} е деактивиран/а',
      role: '{name}: улога {from} → {to}', overrides: '{name}: изменети исклучоци на дозволи ({fields})', sites: '{name}: одговорен/а за {sites}',
    },
    department: { create: 'Креирано одделение {name}', update: 'Ажурирано одделение {name}' },
    role: { grant: '{role}: доделено „{cap}“', revoke: '{role}: одземено „{cap}“' },
  },
};
