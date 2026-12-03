// Consequence-based priority. Approximate daily specific yield for North Macedonia (kWh/kWp/day, Jan..Dec).
export const DAILY_YIELD = [1.6, 2.4, 3.6, 4.4, 5.2, 5.8, 6.1, 5.6, 4.4, 3.2, 1.9, 1.4];
export const DEFAULT_DOWN_DAYS = 3;
export const PRIORITIES = ['low', 'medium', 'high', 'critical'];
export const SLA_DAYS = { critical: 1, high: 3, medium: 7, low: 14 };

export function estimateLoss({ kwp, date, tariff, downDays = DEFAULT_DOWN_DAYS }) {
  const month = new Date(date).getUTCMonth();
  const kwh = kwp * DAILY_YIELD[month] * downDays;
  return { kwh: Math.round(kwh), value: Math.round((kwh / 1000) * tariff) };
}

export function priorityFor(value, th) {
  if (value >= th.critical) return 'critical';
  if (value >= th.high) return 'high';
  if (value >= th.medium) return 'medium';
  return 'low';
}
