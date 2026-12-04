import { DEFAULT_ROLES } from './permissions.js';

export const DEFAULT_STATUSES = [
  { id: 'operational', tone: 'ok' },
  { id: 'warning', tone: 'warn' },
  { id: 'in_maintenance', tone: 'warn' },
  { id: 'not_working', tone: 'danger' },
  { id: 'out_of_service', tone: 'neutral' },
];

export const DEFAULT_SETTINGS = {
  faultRule: 'ask', // 'auto' | 'ask' | 'none'
  failedInspectionRule: 'propose_wo',
  pmRule: 'create_wo',
  pmLeadDays: 7,
  pmGraceDays: 7, // PM compliance: done within due date + grace
  requirePermit: true,
  priorityThresholds: { medium: 2000, high: 10000, critical: 40000 },
  tariff: 5500, // MKD per MWh
  fxEUR: 61.5,
  labourRate: 1200, // MKD per hour
  statuses: DEFAULT_STATUSES,
  roles: structuredClone(DEFAULT_ROLES),
  notificationRules: {},
};
