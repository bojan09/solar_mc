import { isActive } from './workorders.js';
import { isOccOpen, isOccOverdue } from './pm.js';
import { PRIORITIES } from './priority.js';
import { addDays, isoDate } from '../core/dates.js';

// V4.4 workload and scheduling visibility for the Owner. Items are active work orders and open inspections that have a due date.
export const DEFAULT_CAPACITY = 4;   // items one technician can reasonably have due on the same day
export const capacityOf = (settings) => Number(settings?.workloadCapacity) >= 1 ? Number(settings.workloadCapacity) : DEFAULT_CAPACITY;
export const days = (from, n) => Array.from({ length: n }, (_, i) => isoDate(addDays(from, i)));
const INS_OPEN = ['assigned', 'in_progress'];

export function scheduleItems(repo) {
  const items = [];
  for (const w of repo.all('workOrders')) if (isActive(w) && w.dueDate) items.push({ kind: 'wo', id: w.id, number: w.number, title: w.title, assigneeId: w.assigneeId || null, due: w.dueDate.slice(0, 10), priority: w.priority, type: w.type, positionId: w.positionId, href: `#/work-orders/${w.id}` });
  for (const i of repo.all('inspections')) if (INS_OPEN.includes(i.status) && i.dueDate) items.push({ kind: 'inspection', id: i.id, number: i.number, title: i.templateName, assigneeId: i.assigneeId || null, due: i.dueDate.slice(0, 10), priority: 'medium', type: 'inspection', positionId: i.positionId, href: `#/inspections/${i.id}` });
  return items;
}

export function workload(repo, { from, n = 14, settings = {}, today }) {
  const cap = capacityOf(settings);
  const range = days(from, n);
  const end = range.at(-1);
  const items = scheduleItems(repo);
  const techs = repo.where('users', (u) => u.active && u.role === 'technician').sort((a, b) => a.name.localeCompare(b.name));
  const rows = techs.map((u) => {
    const mine = items.filter((i) => i.assigneeId === u.id);
    const perDay = Object.fromEntries(range.map((d) => [d, mine.filter((i) => i.due === d)]));
    const overdue = mine.filter((i) => i.due < today);
    const conflicts = range.filter((d) => perDay[d].length > cap).map((d) => ({ day: d, count: perDay[d].length, items: perDay[d] }));
    const inRange = mine.filter((i) => i.due >= from && i.due <= end);
    const prio = Object.fromEntries(PRIORITIES.map((p) => [p, inRange.filter((i) => i.priority === p).length]));
    return { user: u, perDay, overdue, conflicts, total: inRange.length, prio, open: mine.length };
  });
  const unassigned = items.filter((i) => !i.assigneeId && i.due <= end).sort((a, b) => a.due.localeCompare(b.due));
  // planned occurrences that have no work order or inspection yet, by due date
  const planned = repo.where('pmOccurrences', (o) => isOccOpen(o) && o.status !== 'wo_created' && o.dueDate <= end).map((o) => ({ id: o.id, due: o.dueDate, positionId: o.positionId, overdue: isOccOverdue(o, today) })).sort((a, b) => a.due.localeCompare(b.due));
  return { range, cap, rows, unassigned, planned, conflicts: rows.flatMap((r) => r.conflicts.map((c) => ({ ...c, user: r.user }))), overdueTotal: rows.reduce((n, r) => n + r.overdue.length, 0) + unassigned.filter((i) => i.due < today).length };
}
