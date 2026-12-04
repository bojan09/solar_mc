export default {
  status: { warning: 'Предупредување', not_working: 'Неисправен' },
  lifecycle: { registered: 'Регистриран (залиха)', replaced: 'Заменет', removed: 'Отстранет' },
  life: {
    register: 'Регистрирај уред', registerHelp: 'Го регистрира уредот на залиха со нова ознака. Подоцна вградете го во позиција.', registered: 'Уредот е регистриран',
    purchaseDate: 'Датум на набавка', install: 'Вгради', installed: 'Уредот е вграден', remove: 'Отстрани', removed: 'Уредот е отстранет', commission: 'Пушти во работа', commissioned: 'Пуштањето во работа е евидентирано',
    retire: 'Повлечи од употреба', retiredToast: 'Уредот е повлечен од употреба', relocate: 'Премести', disposition: 'По отстранувањето',
    removeHelp: 'Ја завршува вградбата; позицијата останува празна. Работните налози, трошоците и историјата остануваат со уредот.',
    retireHelp: 'Повлекувањето е конечно: уредот повеќе не може да се вгради. Историјата останува.',
    dispositions: { registered: 'Назад на залиха', removed: 'Отстранет (одлука подоцна)', rma: 'Испратен на RMA', scrapped: 'Отпишан' },
    warranty: { active: 'Гаранција активна', expiring: 'Гаранција истекува', expired: 'Гаранција истечена', unknown: 'Гаранција непозната' },
    allWarranty: 'Сите состојби на гаранција', warrantySoon: 'Гаранција истекува (90 дена)', serialHistory: 'Историја на сериски број',
    ev: { registered: 'Регистриран на залиха', commissioned: 'Пуштен во работа на {date}', disposition: 'Отстранет → {state}', retired: 'Повлечен од употреба', serial: 'Коригиран сериски број' },
  },
  err: {
    already_installed: 'Уредот е веќе вграден.', not_installed: 'Уредот не е вграден.', still_installed: 'Отстранете го уредот пред да го повлечете.',
    date_in_future: 'Датумот не може да биде во иднина.', invalid_disposition: 'Изберете што се случува со уредот.',
  },
  audit: {
    equipment: {
      register: '{asset} регистриран на залиха', install: '{asset} вграден на {code}', commission: '{asset} пуштен во работа на {date}',
      remove: '{asset} отстранет од {code} → {disposition}', retire: '{asset} повлечен од употреба',
    },
  },
};
