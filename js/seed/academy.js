import { PATHS } from '../content/academy.js';
import { manualId } from './knowledge.js';
import { ASSESSMENTS } from '../content/assessments.js';

export const assessmentRecId = (k) => `lra_${k}`;

export const pathRecId = (p) => `lrp_${p}`;
export const moduleRecId = (p, m) => `lrm_${p}_${m}`;
export const lessonRecId = (p, m, l) => `lrl_${p}_${m}_${l}`;

// Learning structure as data. A lesson refers to a documentation article id (kind read) or a tour id (kind tour).
export function academyRecords(orgId, at) {
  const paths = [], modules = [], lessons = [];
  for (const p of PATHS) {
    paths.push({ id: pathRecId(p.id), orgId, key: p.id, roles: p.roles, order: p.order, title: p.title, summary: p.summary, active: true, createdAt: at, updatedAt: at });
    p.modules.forEach((m, mi) => {
      modules.push({ id: moduleRecId(p.id, m.id), orgId, pathId: pathRecId(p.id), key: m.id, order: mi + 1, title: m.title, goal: m.goal, requires: m.requires.map((r) => moduleRecId(p.id, r)), createdAt: at, updatedAt: at });
      m.lessons.forEach((l, li) => lessons.push({ id: lessonRecId(p.id, m.id, l.id), orgId, pathId: pathRecId(p.id), moduleId: moduleRecId(p.id, m.id), key: l.id, order: li + 1, kind: l.kind, ref: l.kind === 'read' ? manualId(l.ref) : l.kind === 'quiz' ? assessmentRecId(l.ref) : l.ref, minutes: l.minutes, goal: l.goal, active: true, createdAt: at, updatedAt: at }));
    });
  }
  const assessments = ASSESSMENTS.map((a) => ({ id: assessmentRecId(a.id), orgId, key: a.id, pathId: pathRecId(a.path), passPct: a.passPct, title: a.title, intro: a.intro, questions: a.questions, active: true, createdAt: at, updatedAt: at }));
  return { paths, modules, lessons, assessments };
}
