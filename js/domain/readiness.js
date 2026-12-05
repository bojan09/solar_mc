// V4 feature readiness (honest status for every capability). READY needs a route (or action) that exists and a test;
// anything that depends on a server, device or provider that is not there is never shown as ready.
export const STATUSES = ['ready', 'integration_required', 'future', 'blocked'];

// route: where a READY feature can be seen. needs: what is missing for the other statuses (translation key under readiness.needs).
export const FEATURES = [
  { id: 'multiSite', phase: '4.3', status: 'ready', route: '/overview' },
  { id: 'workload', phase: '4.4', status: 'ready', route: '/workload' },
  { id: 'approvals', phase: '4.5', status: 'ready', route: '/approvals' },
  { id: 'incidents', phase: '4.6', status: 'ready', route: '/incidents' },
  { id: 'warranty', phase: '4.7', status: 'ready', route: '/warranty' },
  { id: 'conditionData', phase: '4.8', status: 'ready', route: '/condition' },
  { id: 'liveTelemetry', phase: '4.8', status: 'integration_required', needs: 'device' },
  { id: 'reliability', phase: '4.9', status: 'ready', route: '/reliability' },
  { id: 'qr', phase: '4.10', status: 'ready', route: '/qr' },
  { id: 'offlineShell', phase: '4.11', status: 'ready', route: '/system' },
  { id: 'monitoring', phase: '4.20', status: 'ready', route: '/system' },
  { id: 'partsCompat', phase: '4.13', status: 'ready', route: '/inventory' },
  { id: 'replenishment', phase: '4.14', status: 'ready', route: '/replenishment' },
  { id: 'supplierOrdering', phase: '4.14', status: 'integration_required', needs: 'provider' },
  { id: 'financials', phase: '4.15', status: 'ready', route: '/costs' },
  { id: 'dataQuality', phase: '4.16', status: 'ready', route: '/data-quality' },
  { id: 'monitoringFile', phase: '4.17', status: 'ready', route: '/integrations' },
  { id: 'externalConnectors', phase: '4.17', status: 'integration_required', needs: 'provider' },
  { id: 'serverEnforcement', phase: '4.18', status: 'blocked', needs: 'server' },
  { id: 'multiDeviceSync', phase: '4.11–4.12', status: 'blocked', needs: 'server' },
  { id: 'externalApi', phase: '4.17', status: 'blocked', needs: 'server' },
];
export const byStatus = (s) => FEATURES.filter((f) => f.status === s);
