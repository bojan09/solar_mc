export const INS_STATUSES = ['assigned', 'in_progress', 'submitted', 'reviewed'];
export const INS_OPEN = ['assigned', 'in_progress'];
export const RESULTS = ['pass', 'fail', 'na'];
export const INS_TARGET_KINDS = ['site', 'block', 'inverter', 'string', 'module'];
export const INS_KINDS = ['routine', 'preventive'];
// Plant / block walk-downs are routine; equipment checks are preventive (V2.10).
export const defaultInsKind = (targetKind) => (['site', 'block'].includes(targetKind) ? 'routine' : 'preventive');

const ans = (ins, item) => ins.answers?.[item.id] || {};
export const failedItems = (ins) => ins.items.filter((i) => ans(ins, i).result === 'fail');
export const isInsOverdue = (ins, today) => INS_OPEN.includes(ins.status) && ins.dueDate < today;

export function inspectionGaps(ins) {
  const gaps = [];
  if (ins.items.some((i) => !ans(ins, i).result)) gaps.push('unanswered');
  if (failedItems(ins).some((i) => !String(ans(ins, i).comment || '').trim())) gaps.push('fail_comment');
  return gaps;
}

export function inspectionSummary(ins) {
  const s = { pass: 0, fail: 0, na: 0, answered: 0, total: ins.items.length };
  for (const i of ins.items) { const r = ans(ins, i).result; if (r) { s[r]++; s.answered++; } }
  return s;
}
