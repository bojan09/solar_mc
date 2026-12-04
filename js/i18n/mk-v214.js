export default {
  nav: { documents: 'Документи' },
  err: { title_required: 'Внесете наслов.' },
  audit: { doc: { version: '{name}: прикачена верзија {version}', update: '{name}: изменети податоци ({fields})', remove: 'Избришан документ: {name} (в{version})' } },
  docs: {
    kind: 'Категорија', help: 'PDF, PNG, JPEG, WebP или DXF, до 5 MB. Фотографиите автоматски се намалуваат.',
    kinds: {
      manual: 'Упатство', datasheet: 'Технички лист', electrical_diagram: 'Електрична шема', single_line: 'Еднополна шема', drawing: 'Технички цртеж',
      installation: 'Документација за инсталација', certificate: 'Сертификат', warranty: 'Гарантен документ', inspection_report: 'Извештај од инспекција',
      maintenance_report: 'Извештај од одржување', photo: 'Фотографија', procedure: 'Интерна процедура', layout: 'Распоред на централата', contract: 'Договор', other: 'Друго',
    },
    owners: { position: 'Централа / позиција', equipment: 'Единица', model: 'Модел опрема', fault: 'Дефект', condition: 'Извештај за состојба', connection: 'Електрична врска',
      plan: 'План за одржување', workOrder: 'Работен налог', inspection: 'Инспекција', org: 'Библиотека на компанијата' },
    library: 'Техничка библиотека', librarySub: 'Упатства, шеми, сертификати, процедури и извештаи за сите централи и опрема.', companyLibrary: 'Библиотека на компанијата',
    expiry: { valid: 'Важечки', expiring: 'Истекува', expired: 'Истечен' }, restricted: 'Ограничен', rev: 'Ревизија {rev}', details: 'Детали', addDetailed: 'Додај со детали',
    docTitle: 'Наслов', attachedTo: 'Припаѓа на', validUntil: 'Важи до', anyOwner: 'Припаѓа на: сè', allKinds: 'Сите категории', anyValidity: 'Секоја важност',
    noneFound: 'Нема документи според филтрите.', newTitle: 'Прикачи документ', access: 'Кој може да го гледа', accessHelp: 'Оставете празно за сите. Администраторите секогаш ги гледаат сите документи.',
    file: 'Датотека', titleFromFile: 'Од името на датотеката', number: 'Број на документ', revision: 'Ревизија', validHelp: 'За сертификати и гаранции; предупредува 60 дена пред истек.',
    tags: 'Ознаки', tagsExample: 'заземјување', tagsHelp: 'Одделени со запирка, за пребарување.', note: 'Белешки', ownerHelp: 'Другите (единици, налози, инспекции…) се прикачуваат од нивната страница.',
    fileRequired: 'Изберете датотека.', open: 'Отвори', newVersion: 'Прикачи нова верзија', preview: 'Преглед', everyone: 'Сите', versions: 'Историја на верзии', version: 'Верзија',
    current: 'Тековна', versionNote: 'Што е изменето', versionAdded: 'Прикачена е нова верзија', noChange: 'Нема промени', attnExpiring: 'Документи што истекуваат',
  },
};
