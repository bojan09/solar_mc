import { ACTIVE, WAITING } from './workorders.js';
import { INS_OPEN } from './inspections.js';
import { isOccOpen } from './pm.js';
import { currentPosition, subtree } from './hierarchy.js';
import { addDays, isoDate } from '../core/dates.js';

// V2.11 technician workbench: everything assigned to one person, grouped for the day.
export const GROUPS = ['inProgress', 'overdue', 'today', 'week', 'waiting', 'later'];
const D = (iso) => new Date(`${iso}T00:00:00Z`);
const PRI = { critical: 0, high: 1, medium: 2, low: 3 };

const woDate = (w) => (w.plannedStart || '').slice(0, 10) || w.dueDate;

// Items: { kind: 'wo' | 'inspection' | 'pm', record, date, group }.
export function myWork(repo, userId, today) {
  const week = isoDate(addDays(D(today), 7));
  const byDate = (date) => (date < today ? 'overdue' : date === today ? 'today' : date <= week ? 'week' : 'later');
  const items = [];
  for (const w of repo.where('workOrders', (x) => x.assigneeId === userId && ACTIVE.includes(x.status))) {
    const date = woDate(w);
    const group = w.status === 'in_progress' ? 'inProgress' : WAITING.includes(w.status) ? 'waiting' : byDate(date);
    items.push({ kind: 'wo', record: w, date, group });
  }
  for (const i of repo.where('inspections', (x) => x.assigneeId === userId && INS_OPEN.includes(x.status))) {
    items.push({ kind: 'inspection', record: i, date: i.dueDate, group: i.status === 'in_progress' ? 'inProgress' : byDate(i.dueDate) });
  }
  // Planned maintenance not yet issued as work: the schedule names this person.
  const mine = new Set(repo.where('pmSchedules', (s) => s.active && s.assigneeId === userId).map((s) => s.id));
  for (const o of repo.where('pmOccurrences', (x) => mine.has(x.scheduleId) && isOccOpen(x) && !x.workOrderId && !x.inspectionId)) {
    items.push({ kind: 'pm', record: o, date: o.dueDate, group: byDate(o.dueDate) });
  }
  const rank = (x) => (x.kind === 'wo' ? PRI[x.record.priority] ?? 4 : 5);
  items.sort((a, b) => (a.date || '').localeCompare(b.date || '') || rank(a) - rank(b));
  const groups = Object.fromEntries(GROUPS.map((g) => [g, []]));
  for (const x of items) groups[x.group].push(x);
  return groups;
}

// The one running timer of a person (or null): { wo, startedAt }.
export function runningTimer(repo, userId) {
  const wo = repo.all('workOrders').find((w) => w.timers?.[userId]);
  return wo ? { wo, startedAt: wo.timers[userId] } : null;
}

// Elapsed time as labour hours: quarter hours, at least 0.25, at most 24.
export function elapsedHours(startedAt, now) {
  const h = (Date.parse(now) - Date.parse(startedAt)) / 3600000;
  return Math.min(24, Math.max(0.25, Math.round(h * 4) / 4));
}

// Scan / QR target: the person's active WO on that position or unit (or below a scanned position).
export function myActiveWoAt(repo, userId, resolved) {
  if (!resolved || !userId) return null;
  let match;
  if (resolved.type === 'equipment') {
    const pos = currentPosition(repo, resolved.record.id);
    match = (w) => w.equipmentId === resolved.record.id || (pos && w.positionId === pos.id);
  } else {
    const ids = new Set(subtree(repo, resolved.record.id).map((p) => p.id));
    match = (w) => ids.has(w.positionId);
  }
  return repo.where('workOrders', (w) => w.assigneeId === userId && ACTIVE.includes(w.status) && match(w))
    .sort((a, b) => (a.status === 'in_progress' ? -1 : 0) - (b.status === 'in_progress' ? -1 : 0) || woDate(a).localeCompare(woDate(b)))[0] || null;
}

export const isFieldRole = (settings, role) => !!settings?.roles?.[role]?.field;
