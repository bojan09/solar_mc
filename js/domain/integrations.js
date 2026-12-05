// V4.17 integration readiness. Without a server nothing can be "connected" to an outside system, so the only working integration is
// a file import. The statuses below can be set by the Owner only when they are true; "connected", "synchronizing" and "error" are
// reserved for a verified connector and are refused.
export const STATUSES = ['not_configured', 'configuration_required', 'connected', 'synchronizing', 'error', 'disabled'];
export const OWNER_SETTABLE = ['not_configured', 'configuration_required', 'disabled'];
export const CATALOG = [
  { key: 'monitoring_file', kind: 'file', operational: true },
  { key: 'inverter_platform', kind: 'api', operational: false },
  { key: 'energy_monitoring', kind: 'api', operational: false },
  { key: 'weather', kind: 'api', operational: false },
  { key: 'iot_devices', kind: 'device', operational: false },
  { key: 'plc_scada', kind: 'device', operational: false },
  { key: 'external_cmms', kind: 'api', operational: false },
  { key: 'accounting', kind: 'api', operational: false },
  { key: 'notification_service', kind: 'api', operational: false },
];
export const DEFAULT_MAPPING = { asset: 'asset_id', indicator: 'indicator', value: 'value', time: 'time' };
export const integrationOf = (repo, key) => repo.get('integrations', `int_${key}`);
export const statusOf = (repo, key) => integrationOf(repo, key)?.status || 'not_configured';
export const MAX_LOG = 200;
