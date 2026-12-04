export default {
  nav: { group: { field: 'Теренска работа' }, myWork: 'Моја работа', report: 'Пријави дефект' },
  err: { timer_running: 'Веќе имате вклучен тајмер на друг работен налог.', no_timer: 'Нема вклучен тајмер на овој работен налог.' },
  audit: {
    wo: { timerStart: '{number}: тајмерот е вклучен', timerSaved: '{number}: {hours} ч внесени со тајмер ({name})', timerDiscarded: '{number}: тајмерот е исклучен без внес' },
    role: { fieldOn: '{role}: теренски режим вклучен', fieldOff: '{role}: теренски режим исклучен' },
  },
  wb: {
    hello: 'Здраво, {name}', openN: '{n} отворени ставки', scan: 'Скенирај опрема', continue: 'Продолжи', logTime: 'Внеси време', usePart: 'Употреби дел',
    startTimer: 'Вклучи тајмер', stopTimer: 'Исклучи тајмер', since: 'од {time}', saveHours: 'Зачувај часови', timerStarted: 'Тајмерот е вклучен',
    stopHelp: 'Тајмерот работи од {since}. Поправете ги часовите ако треба; се зачувуваат како труд на овој налог.',
    hoursSaved: 'Внесени {hours} ч', otherRunning: 'Прво исклучете го тајмерот на {number}.', stopFirst: 'Исклучете го тајмерот пред завршување.',
    logged: '{hours} ч внесени', tasksDone: '{n}/{total} задачи', answered: '{n}/{total} одговорени', planned: 'Планирано — работата сè уште не е издадена',
    groups: { inProgress: 'Во тек', overdue: 'Задоцнети', today: 'Денес', week: 'Следни 7 дена', waiting: 'Чекаат', later: 'Подоцна' },
    nothing: 'Моментално немате доделена работа.', later: 'Уште {n} подоцна — види ги сите мои налози',
    nextStep: 'Следен чекор', docsN: '{n} документи', unitHistory: 'Претходна работа на единицата', noHistory: 'Нема претходни налози.', unitDocs: 'Документи за единицата ({n})',
    openedYourWo: 'Отворен е вашиот налог {number}',
    fieldMode: 'Теренски режим', fieldModeRow: 'Поедноставено мени, Моја работа како почетна', fieldModeHelp: 'За персонал што работи на терен од телефон.',
  },
};
