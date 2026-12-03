export default {
  common: { globalSearch: 'Пребарај кодови, сериски броеви, налози, делови… ( / )' },
  dash: { planned: 'Планирана работа и набавка' },
  auth: {
    title: 'Најава', sub: 'SolarOps — управување со соларни средства и одржување', user: 'Вработен', pin: 'PIN', signIn: 'Најави се',
    demoNote: 'Најава за прототип. Демо PIN за сите вработени: {pin}. Во продукција се користат вистински сметки.',
    missing: 'Изберете вработен и внесете PIN.', welcome: 'Најавени сте како {name}', signOut: 'Одјави се',
    changePin: 'Промени PIN', currentPin: 'Тековен PIN', newPin: 'Нов PIN', confirmPin: 'Повтори нов PIN', pinHelp: 'Од 4 до 8 цифри.', pinChanged: 'PIN-от е променет',
    noAccess: 'Немате пристап', noAccessBody: 'Вашата улога ({role}) нема дозвола за оваа страница. Обратете се кај администратор ако ви е потребна.',
  },
  search: {
    tooShort: 'Внесете најмалку 2 знаци.', found: 'Пронајдени: {n}', more: 'Уште {n} — прецизирајте го пребарувањето', inactive: 'неактивен',
    types: { position: 'Позиции', equipment: 'Уреди по сериски број', workOrder: 'Работни налози', inspection: 'Инспекции', part: 'Делови', supplier: 'Добавувачи', purchaseOrder: 'Нарачки', document: 'Документи', user: 'Вработени' },
  },
  err: {
    invalid_pin: 'Погрешен PIN.', invalid_pin_format: 'PIN-от мора да има од 4 до 8 цифри.', pin_mismatch: 'Новите PIN-ови не се совпаѓаат.',
    locked: 'Премногу погрешни обиди. Обидете се повторно за {s} с.', internal_error: 'Настана грешка. Ништо не е зачувано; обидете се повторно.',
    too_short: 'Премногу кратко.', too_long: 'Премногу долго.', invalid_number: 'Внесете валиден број.', invalid_format: 'Невалиден формат.',
  },
  audit: { auth: { login: '{name} се најави', logout: '{name} се одјави', changePin: '{name} го промени својот PIN' } },
};
