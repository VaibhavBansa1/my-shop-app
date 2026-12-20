// The shop's calendar date. Servers usually run in UTC (the Docker image does), but a bill made at 1 am in India
// belongs to that Indian day. "Today" follows SCHEDULE_TZ (default Asia/Kolkata), the same zone the daily jobs use.
export const appTimeZone = () => process.env.SCHEDULE_TZ || 'Asia/Kolkata';

const ymd = new Map();
/** YYYY-MM-DD of `d` (default now) in the app's time zone. */
export function localDate(d = new Date(), tz = appTimeZone()) {
  let f = ymd.get(tz);
  if (!f) { f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }); ymd.set(tz, f); }
  return f.format(d);
}
