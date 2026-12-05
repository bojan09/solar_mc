// V2.18 data-integrity checker. Pure: returns violations, never changes data.
// critical = a broken relationship that breaks a workflow or loses history; minor = cosmetic or legacy.
const OWNER_COLLECTION = {
  position: 'positions', equipment: 'equipment', model: 'models', fault: 'faults', condition: 'conditionReports', connection: 'connections',
  plan: 'pmTemplates', workOrder: 'workOrders', inspection: 'inspections', org: 'orgs',
};

export function checkIntegrity(repo) {
  const out = [];
  const ids = new Map();
  const has = (c, id) => {
    if (!ids.has(c)) ids.set(c, new Set(repo.all(c).map((r) => r.id)));
    return ids.get(c).has(id);
  };
  const add = (rule, severity, collection, id, message) => out.push({ rule, severity, collection, id, message });
  // Reference must resolve when set (required: must be set too).
  const ref = (rec, collection, field, target, { required = false, severity = 'critical' } = {}) => {
    const v = rec[field];
    if (target === 'users' && v === 'system') return;
    if (v == null || v === '') { if (required) add('missing-ref', severity, collection, rec.id, `${field} is required`); return; }
    if (!has(target, v)) add('dangling-ref', severity, collection, rec.id, `${field} → ${target}/${v} does not exist`);
  };

  for (const u of repo.all('users')) { ref(u, 'users', 'departmentId', 'departments', { severity: 'minor' }); for (const s of u.siteIds || []) if (!has('positions', s)) add('dangling-ref', 'minor', 'users', u.id, `siteIds → positions/${s}`); }
  for (const d of repo.all('departments')) ref(d, 'departments', 'headId', 'users', { severity: 'minor' });
  for (const p of repo.all('positions')) ref(p, 'positions', 'parentId', 'positions');
  for (const m of repo.all('models')) ref(m, 'models', 'typeId', 'equipmentTypes', { severity: 'minor' });
  for (const e of repo.all('equipment')) { ref(e, 'equipment', 'modelId', 'models', { required: true }); ref(e, 'equipment', 'replacesId', 'equipment'); ref(e, 'equipment', 'replacedById', 'equipment'); }

  // Unique identity: asset codes and position codes.
  for (const [c, f] of [['equipment', 'assetCode'], ['positions', 'code']]) {
    const seen = new Map();
    for (const r of repo.all(c)) {
      const v = r[f];
      if (!v) { if (c === 'equipment') add('missing-identity', 'critical', c, r.id, `${f} is empty`); continue; }
      if (seen.has(v)) add('duplicate-identity', 'critical', c, r.id, `${f} ${v} also used by ${seen.get(v)}`);
      else seen.set(v, r.id);
    }
  }

  // Physical placement: at most one open installation per unit and per position; intervals are ordered.
  const openByUnit = new Map(), openByPos = new Map();
  for (const i of repo.all('installations')) {
    ref(i, 'installations', 'equipmentId', 'equipment', { required: true });
    ref(i, 'installations', 'positionId', 'positions', { required: true });
    if (i.to && i.from && i.to < i.from) add('bad-interval', 'critical', 'installations', i.id, 'ends before it starts');
    if (!i.to) {
      if (openByUnit.has(i.equipmentId)) add('double-install', 'critical', 'installations', i.id, `unit ${i.equipmentId} installed twice (also ${openByUnit.get(i.equipmentId)})`);
      if (openByPos.has(i.positionId)) add('double-occupancy', 'critical', 'installations', i.id, `position ${i.positionId} holds two units (also ${openByPos.get(i.positionId)})`);
      openByUnit.set(i.equipmentId, i.id); openByPos.set(i.positionId, i.id);
    }
  }
  for (const c of repo.all('connections')) { ref(c, 'connections', 'fromId', 'positions', { required: true }); ref(c, 'connections', 'toId', 'positions', { required: true }); ref(c, 'connections', 'siteId', 'positions'); }

  for (const w of repo.all('workOrders')) {
    ref(w, 'workOrders', 'positionId', 'positions', { required: true }); ref(w, 'workOrders', 'siteId', 'positions', { required: true });
    ref(w, 'workOrders', 'equipmentId', 'equipment'); ref(w, 'workOrders', 'assigneeId', 'users'); ref(w, 'workOrders', 'reportedBy', 'users');
    ref(w, 'workOrders', 'verifiedBy', 'users', { severity: 'minor' }); ref(w, 'workOrders', 'pmOccurrenceId', 'pmOccurrences'); ref(w, 'workOrders', 'inspectionId', 'inspections');
  }
  for (const c of repo.all('costLines')) {
    if (!c.workOrderId && !c.purchaseOrderId) add('orphan-cost', 'critical', 'costLines', c.id, 'belongs to neither a work order nor a purchase order');
    ref(c, 'costLines', 'workOrderId', 'workOrders'); ref(c, 'costLines', 'purchaseOrderId', 'purchaseOrders'); ref(c, 'costLines', 'partId', 'parts'); ref(c, 'costLines', 'warrantyClaimId', 'warrantyClaims');
    if (typeof c.amount !== 'number' || Number.isNaN(c.amount)) add('bad-amount', 'critical', 'costLines', c.id, 'amount is not a number');
  }

  // Inventory: every movement points at a part and warehouse; stock never goes below zero.
  const stock = new Map();
  for (const m of repo.all('stockMovements')) {
    ref(m, 'stockMovements', 'partId', 'parts', { required: true }); ref(m, 'stockMovements', 'warehouseId', 'warehouses', { required: true });
    ref(m, 'stockMovements', 'workOrderId', 'workOrders'); ref(m, 'stockMovements', 'purchaseOrderId', 'purchaseOrders');
    const k = `${m.partId}|${m.warehouseId}`;
    stock.set(k, (stock.get(k) || 0) + (m.qty || 0));
  }
  for (const [k, q] of stock) if (q < 0) add('negative-stock', 'critical', 'stockMovements', k, `stock ${q}`);
  for (const p of repo.all('parts')) ref(p, 'parts', 'supplierId', 'suppliers', { severity: 'minor' });
  for (const po of repo.all('purchaseOrders')) ref(po, 'purchaseOrders', 'supplierId', 'suppliers', { required: true });

  for (const c of repo.all('warrantyClaims')) { ref(c, 'warrantyClaims', 'workOrderId', 'workOrders', { required: true }); ref(c, 'warrantyClaims', 'equipmentId', 'equipment'); }
  for (const a of repo.all('approvals')) { ref(a, 'approvals', 'positionId', 'positions'); ref(a, 'approvals', 'requestedBy', 'users'); }
  for (const o of repo.all('pmOccurrences')) { ref(o, 'pmOccurrences', 'templateId', 'pmTemplates', { required: true }); ref(o, 'pmOccurrences', 'positionId', 'positions', { required: true }); ref(o, 'pmOccurrences', 'workOrderId', 'workOrders'); ref(o, 'pmOccurrences', 'inspectionId', 'inspections'); }
  for (const i of repo.all('inspections')) { ref(i, 'inspections', 'positionId', 'positions', { required: true }); ref(i, 'inspections', 'templateId', 'inspectionTemplates'); ref(i, 'inspections', 'assigneeId', 'users'); }
  for (const f of repo.all('faults')) { ref(f, 'faults', 'positionId', 'positions', { required: true }); ref(f, 'faults', 'woId', 'workOrders'); ref(f, 'faults', 'inspectionId', 'inspections'); ref(f, 'faults', 'equipmentId', 'equipment'); }
  for (const r of repo.all('conditionReports')) { ref(r, 'conditionReports', 'equipmentId', 'equipment'); ref(r, 'conditionReports', 'positionId', 'positions'); }

  // Documents: owner and links exist; each series has exactly one current version.
  const series = new Map();
  for (const d of repo.all('documents')) {
    const target = OWNER_COLLECTION[d.ownerType];
    if (!target) add('bad-owner', 'critical', 'documents', d.id, `unknown owner type ${d.ownerType}`);
    else if (!has(target, d.ownerId)) add('dangling-ref', 'critical', 'documents', d.id, `owner ${d.ownerType}/${d.ownerId} does not exist`);
    for (const l of d.links || []) { const t = OWNER_COLLECTION[l.type]; if (!t || !has(t, l.id)) add('dangling-ref', 'critical', 'documents', d.id, `link ${l.type}/${l.id} does not exist`); }
    const s = d.seriesId || d.id;
    if (!series.has(s)) series.set(s, []);
    series.get(s).push(d);
  }
  for (const [s, ds] of series) { const cur = ds.filter((d) => d.current !== false).length; if (cur !== 1) add('series-current', 'critical', 'documents', s, `${cur} current versions`); }

  // V3: documentation, learning, support. Content structure is critical (a broken lesson or revision breaks reading);
  // records about people are minor (a deleted user's history stays readable).
  for (const a of repo.all('kbArticles')) {
    ref(a, 'kbArticles', 'categoryId', 'kbCategories', { required: true });
    for (const r of a.related || []) if (!has('kbArticles', r)) add('dangling-ref', 'minor', 'kbArticles', a.id, `related → kbArticles/${r}`);
    for (const n of [a.publishedRev, a.draftRev].filter(Boolean)) if (!has('kbRevisions', `kbr_${a.id}_${n}`)) add('missing-revision', 'critical', 'kbArticles', a.id, `revision ${n} does not exist`);
    if (a.status === 'published' && !a.publishedRev) add('missing-revision', 'critical', 'kbArticles', a.id, 'published without a published revision');
  }
  for (const r of repo.all('kbRevisions')) ref(r, 'kbRevisions', 'articleId', 'kbArticles', { required: true });
  for (const i of repo.all('kbImages')) ref(i, 'kbImages', 'articleId', 'kbArticles', { required: true });
  for (const m of repo.all('lrnModules')) { ref(m, 'lrnModules', 'pathId', 'lrnPaths', { required: true }); for (const q of m.requires || []) if (!has('lrnModules', q)) add('dangling-ref', 'critical', 'lrnModules', m.id, `requires → lrnModules/${q}`); }
  for (const l of repo.all('lrnLessons')) {
    ref(l, 'lrnLessons', 'moduleId', 'lrnModules', { required: true }); ref(l, 'lrnLessons', 'pathId', 'lrnPaths', { required: true });
    if (l.kind === 'read' && !has('kbArticles', l.ref)) add('dangling-ref', 'minor', 'lrnLessons', l.id, `ref → kbArticles/${l.ref}`);
    if (l.kind === 'quiz' && !has('lrnAssessments', l.ref)) add('dangling-ref', 'critical', 'lrnLessons', l.id, `ref → lrnAssessments/${l.ref}`);
  }
  for (const a of repo.all('lrnAssessments')) ref(a, 'lrnAssessments', 'pathId', 'lrnPaths', { required: true });
  for (const [c, fields] of [['lrnProgress', ['userId']], ['lrnAssignments', ['userId', 'pathId']], ['lrnAttempts', ['userId', 'lessonId']], ['lrnQuizAttempts', ['userId', 'assessmentId']], ['lrnCertificates', ['userId', 'pathId']], ['supportRequests', ['userId']], ['kbFeedback', ['userId', 'articleId']], ['announcementReads', ['userId', 'announcementId']], ['tourProgress', ['userId']], ['onboarding', ['userId']]]) {
    for (const r of repo.all(c)) for (const f of fields) ref(r, c, f, f === 'userId' ? 'users' : f === 'pathId' ? 'lrnPaths' : f === 'lessonId' ? 'lrnLessons' : f === 'assessmentId' ? 'lrnAssessments' : f === 'articleId' ? 'kbArticles' : 'announcements', { severity: 'minor' });
  }
  const certNumbers = new Set();
  for (const c of repo.all('lrnCertificates')) { if (certNumbers.has(c.number)) add('duplicate-identity', 'critical', 'lrnCertificates', c.id, `certificate number ${c.number} is used twice`); certNumbers.add(c.number); }
  const supNumbers = new Set();
  for (const r of repo.all('supportRequests')) { if (supNumbers.has(r.number)) add('duplicate-identity', 'critical', 'supportRequests', r.id, `request number ${r.number} is used twice`); supNumbers.add(r.number); }

  const uid = (v) => v === 'system' || has('users', v);
  for (const n of repo.all('notifications')) if (!has('users', n.userId)) add('dangling-ref', 'minor', 'notifications', n.id, `userId → users/${n.userId}`);
  for (const a of repo.all('audit')) if (a.actorId && !uid(a.actorId)) add('dangling-ref', 'minor', 'audit', a.id, `actorId → users/${a.actorId}`);
  return out;
}

export const critical = (violations) => violations.filter((v) => v.severity === 'critical');
