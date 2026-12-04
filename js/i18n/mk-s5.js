export default {
  nav: { export: 'Извоз на податоци' },
  err: { unknown_dataset: 'Непознат сет на податоци.' },
  exp: {
    title: 'Извоз на податоци', sub: 'Excel датотеки со регистри, структура, залихи и одржување, со врските меѓу нив.', excel: 'Изберете податоци', filters: 'Филтри', run: 'Извоз',
    cat: { equipment: 'Опрема', stations: 'Трафостаници', structure: 'Структура и врски', supply: 'Резервни делови и залиха', maintenance: 'Одржување' },
    ds: { equipment: 'Сета опрема', stations: 'Трафостаници', inverters: 'Инвертери', mppts: 'MPPT', strings: 'Стрингови', panels: 'Соларни панели', hierarchy: 'Хиерархија на централата', relations: 'Електрични врски', spareParts: 'Резервни делови', inventory: 'Залиха по магацин', maintenance: 'План за превентивно одржување', workOrders: 'Работни налози', inspections: 'Инспекции' },
    rows: 'реда', all: 'Сите', equipmentType: 'Вид на опрема', installFrom: 'Инсталирано од', installTo: 'Инсталирано до', maintFrom: 'Одржување од', maintTo: 'Одржување до',
    filterHelp: 'Филтерот важи само за сетовите каде има смисла; другите се затемнети. Комбинациите го стеснуваат резултатот.', format: 'Формат', download: 'Преземи', done: 'Извозот {number} е запишан', logged: 'Секој извоз се бележи: кој, кога, обем и број на записи.',
    large: 'Избрани се {n} реда. Големите датотеки се градат подолго.', tooMany: 'Листот би го надминал лимитот на редови во Excel. Стеснете ги филтрите.', info: 'Податоци за извозот', infoKey: 'Ставка', infoValue: 'Вредност', company: 'Компанија', generated: 'Генерирано', by: 'Генерирал', scope: 'Централа / блок',
    filter: { site: 'Централа', block: 'Блок', type: 'Вид на опрема', status: 'Статус', installFrom: 'Инсталирано од', installTo: 'Инсталирано до', maintFrom: 'Одржување од', maintTo: 'Одржување до' },
    col: {
      asset: 'ID на средство', serial: 'Сериски број', type: 'Вид', category: 'Категорија', manufacturer: 'Производител', model: 'Модел', status: 'Статус', lifecycle: 'Животен циклус', plant: 'Централа', block: 'Блок', station: 'Станица', inverter: 'Инвертер', mppt: 'MPPT', string: 'Стринг',
      position: 'Позиција', kind: 'Тип на позиција', installed: 'Инсталирано', commissioned: 'Пуштено во употреба', purchased: 'Купено', cost: 'Цена', warrantyEnd: 'Крај на гаранција', replaces: 'Заменува', replacedBy: 'Заменето со', specs: 'Технички податоци', code: 'Код', name: 'Назив', kva: 'Моќност kVA',
      inverters: 'Инвертери', acKw: 'Поврзани AC kW', invList: 'Поврзани инвертери', openWos: 'Отворени налози', openFaults: 'Отворени дефекти', next: 'Следно одржување', ratedKw: 'Номинални kW', mppts: 'MPPT', mpptList: 'Кодови на MPPT', strings: 'Стрингови', panels: 'Панели', dcKwp: 'DC kWp',
      wp: 'Wp', flash: 'Flash-тест Pmax W', parent: 'Родител', parentKind: 'Тип на родител', typeId: 'Вид на уред', from: 'Од', fromKind: 'Тип (од)', to: 'До', toKind: 'Тип (до)', fromPort: 'Порта (од)', toPort: 'Порта (до)', since: 'Од датум', until: 'До датум', active: 'Активна',
      partNumber: 'Број на дел', supplier: 'Добавувач', unitCost: 'Единечна цена', minQty: 'Минимум', onHand: 'На залиха', location: 'Локација', leadDays: 'Рок на испорака (денови)', criticality: 'Критичност', compatible: 'Компатибилни модели', warehouse: 'Магацин', warehouseName: 'Назив на магацин',
      qty: 'Количина', value: 'Вредност', low: 'Ниска залиха', plan: 'План', due: 'Рок', done: 'Завршено', workOrder: 'Работен налог', skipReason: 'Причина за прескокнување', number: 'Број', priority: 'Приоритет', title: 'Наслов', assignee: 'Задолжен', reported: 'Пријавено', started: 'Започнато',
      completed: 'Завршено', hours: 'Часови работа', problem: 'Код на проблем', cause: 'Код на причина', remedy: 'Код на поправка', template: 'Шаблон', items: 'Ставки', failed: 'Неуспешни ставки', submitted: 'Поднесено', reviewed: 'Прегледано',
    },
  },
};
