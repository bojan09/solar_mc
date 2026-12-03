export default {
  common: { actions: 'Акции', hoursShort: 'ч' },
  docs: {
    title: 'Документи', kind: 'Вид на документ', size: 'Големина', uploaded: 'Прикачено', upload: 'Прикачи документ', none: 'Сè уште нема документи',
    download: 'Преземи', remove: 'Избриши документ', removeConfirm: 'Да се избрише „{name}“? Ова не може да се врати.', removed: 'Документот е избришан',
    uploadedToast: 'Документот е прикачен', help: 'PDF, PNG, JPEG или WebP, до 5 MB. Фотографиите автоматски се намалуваат.',
    readOnly: 'Може да ги прегледувате документите. За прикачување е потребна дозвола за документи.',
    kinds: { photo: 'Фотографија', datasheet: 'Технички лист', manual: 'Упатство', report: 'Извештај', layout: 'Цртеж / распоред', certificate: 'Сертификат / записник', contract: 'Договор', other: 'Друго' },
  },
  wo: { noPhotos: 'Сè уште нема фотографии' },
  err: { invalid_kind: 'Невалиден вид.', invalid_doc: 'Дозволени се само PDF, PNG, JPEG или WebP датотеки.', file_too_large: 'Датотеката е преголема (најмногу 5 MB).' },
  audit: { doc: { upload: 'Прикачен документ „{name}“ ({kind})', remove: 'Избришан документ „{name}“' } },
};
