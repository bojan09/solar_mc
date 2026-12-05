export default {
  user: { system: 'Систем' },
  audit: { approval: { review: 'Побаран преглед: {type} за {number}', comment: 'Додаден коментар на одобрување', rules: 'Променети правила за одобрување', escalated: 'Ескалирани одобрувања: {n}' } },
  notify: { review: { wo: 'Потребен преглед на работен налог {number}', expense: 'Преглед на голем трошок за налог {number}', incident: 'Инцидентот {number} бара преглед', comment: 'Нов коментар на одобрување ({code})', escalated: 'Одобрување чека премногу ({code})' } },
  approvals: { type: { wo_review: 'Преглед на завршен работен налог', major_expense: 'Преглед на голем трошок за одржување', incident_review: 'Преглед на инцидент' }, history: 'Историја', escalated: 'Ескалирано', comment: 'Коментар', commentSent: 'Коментарот е додаден.', reviewOf: 'Се прегледува', amount: 'Износ', rules: 'Правила за одобрување', rulesSub: 'Прегледите никогаш не ја блокираат работата: бележат одлука за веќе завршена работа.',
    ruleWo: 'Прегледај секој завршен работен налог', ruleExpense: 'Прегледај налози со трошок од најмалку', ruleIncident: 'Прегледај големи и критични инциденти', ruleEsc: 'Ескалирај по (дена)', rulesSaved: 'Правилата се зачувани.', requestReview: 'Побарај преглед', hist: { requested: 'Побарано', approved: 'Одобрено', rejected: 'Одбиено', comment: 'Коментар', escalated: 'Ескалирано' } },
};
