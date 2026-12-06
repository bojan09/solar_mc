export default {
  nav: { catalog: 'Каталог на опрема' },
  kind: { device: 'Уред' },
  perm: { caps: { manageCatalog: 'Управување со видови и модели на опрема' } },
  catalog: {
    sub: 'Видови опрема, технички полиња и модели', models: 'Модели', types: 'Видови', newModel: 'Нов модел', newType: 'Нов вид',
    newTypeHelp: 'Новите видови се вградуваат во позиции за уреди (трансформатори, броила, мониторинг…). Префиксот за ознаката подоцна не може да се менува.',
    nameEn: 'Назив (англиски)', category: 'Категорија', prefix: 'Префикс за ознака', prefixHelp: 'Од 2 до 4 букви, на пр. TRF.', slot: 'Се вградува во', fields: 'Технички полиња',
    units: 'Уреди', keySpec: 'Клучна карактеристика', warrantyYears: 'Гаранција (год.)', saved: 'Зачувано', specs: 'Технички карактеристики', unitFields: 'Овој уред',
    categories: { generation: 'Производство', conversion: 'Конверзија', protection: 'Заштита', distribution: 'Разведување', metering: 'Мерење', monitoring: 'Мониторинг', storage: 'Складирање', other: 'Друго' },
    fieldTypes: { number: 'Број', text: 'Текст', select: 'Избор', date: 'Датум' }, scopes: { model: 'Модел', unit: 'Уред' },
    fieldLabel: 'Назив на поле', fieldKey: 'Клуч на поле', fieldType: 'Вид', unit: 'Единица', options: 'Избори (одделени со запирка)', scope: 'Се однесува на', required: 'Задолжително',
    addField: 'Додај поле', removeField: 'Отстрани поле', core: 'вградено', noModels: 'Сè уште нема модели од овој вид.',
    fieldsHelp: 'Полињата за модел се пополнуваат еднаш по модел (од техничкиот лист); полињата за уред по секој физички уред. Отстранетото поле се крие; зачуваните вредности остануваат во историјата.',
    assetId: 'Ознака на средство', commissioned: 'Пуштено во работа', unitEditHelp: 'Корекциите се евидентираат во историјата со претходните вредности.',
    tabPositions: 'Позиции', tabRegister: 'Регистар', registerSub: 'Секој сериски уред: вграден, на залиха, отстранет или на RMA',
    allCategories: 'Сите категории', allTypes: 'Сите видови', allLifecycle: 'Сите состојби', otherEquipment: 'Друга опрема',
    unitsInstalled: 'Вградени {n} од {total}', seeRegister: 'Види ги сите во регистарот', noUnits: 'Сè уште нема уреди од овој модел.',
  },
  err: {
    spec_required: 'Задолжително техничко поле е празно.', invalid_prefix: 'Префикс: од 2 до 4 букви.', prefix_taken: 'Овој префикс веќе се користи.',
    invalid_field_key: 'Клуч: почнува со буква, само букви и бројки.', field_exists: 'Ова поле веќе постои.', options_required: 'Внесете барем еден избор.',
    field_core: 'Вградените полиња не може да се отстранат.', manufacturer_required: 'Производителот е задолжителен.', model_required: 'Моделот е задолжителен.', model_taken: 'Овој модел веќе постои.',
  },
  audit: {
    equipment: { update: '{asset}: изменето {fields}' },
    catalog: {
      typeCreate: 'Создаден вид опрема {type} ({prefix})', typeUpdate: 'Вид опрема {type}: изменето {fields}', addField: '{type}: додадено поле „{field}“',
      removeField: '{type}: отстрането поле „{field}“', modelCreate: 'Додаден модел {model} ({type})', modelUpdate: 'Модел {model}: изменето {fields}',
    },
  },
};
