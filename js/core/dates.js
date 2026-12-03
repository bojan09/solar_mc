export const DAY = 86400000;

export const isoDate = (d) => new Date(d).toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(new Date(d).getTime() + n * DAY);
export const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / DAY);
export const monthKey = (d) => new Date(d).toISOString().slice(0, 7);

// Calendar months, clamped to the last day of the target month (Jan 31 + 1 month = Feb 28).
export function addMonths(d, n) {
  const x = new Date(d);
  const day = x.getUTCDate();
  x.setUTCDate(1);
  x.setUTCMonth(x.getUTCMonth() + n);
  const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(day, last));
  return x;
}

// getSimDate returns 'YYYY-MM-DD' or null. A simulated date lets the demo advance time (PM due dates).
export function createClock(getSimDate = () => null) {
  return {
    today() {
      const sim = getSimDate();
      return new Date(`${sim || isoDate(Date.now())}T00:00:00Z`);
    },
    todayIso() { return isoDate(this.today()); },
    nowIso() {
      const sim = getSimDate();
      const real = new Date().toISOString();
      return sim ? sim + real.slice(10) : real;
    },
  };
}
