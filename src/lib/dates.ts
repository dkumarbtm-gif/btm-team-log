// India-time dates. Every date in the app is a `YYYY-MM-DD` string for the India calendar day
// (Asia/Kolkata is UTC+5:30 all year), never the device's own time zone.

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const toUtc = (day: string): number => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Today's date in India. */
export function istToday(now: Date = new Date()): string {
  return fromUtc(now.getTime() + IST_OFFSET_MS);
}

export function addDays(day: string, n: number): string {
  return fromUtc(toUtc(day) + n * DAY_MS);
}

/** The Monday of the week that contains `day`. */
export function weekStart(day: string): string {
  const weekday = new Date(toUtc(day)).getUTCDay(); // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7));
}

/** Monday to Sunday of the week that contains `day`. */
export function weekDays(day: string): string[] {
  const start = weekStart(day);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

/** For example "Fri 18 Dec". */
export function formatDay(day: string): string {
  const d = new Date(toUtc(day));
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** A moment in India time, for example "Fri 18 Dec, 11:30 am". */
export function formatMoment(ms: number): string {
  const ist = new Date(ms + 330 * 60_000);
  const h = ist.getUTCHours();
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${formatDay(ist.toISOString().slice(0, 10))}, ${h % 12 || 12}:${mm} ${h < 12 ? 'am' : 'pm'}`;
}

/** The edit window: today and the 6 days before it. */
export const WINDOW_DAYS = 7;

export function inWindow(day: string, today: string): boolean {
  const age = daysBetween(day, today);
  return age >= 0 && age < WINDOW_DAYS;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The 1st of the month that contains `day`. */
export function monthStart(day: string): string {
  return `${day.slice(0, 8)}01`;
}

/** Every day of the month that contains `day`, 1st to last. */
export function monthDays(day: string): string[] {
  const [y, m] = day.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${day.slice(0, 8)}${String(i + 1).padStart(2, '0')}`);
}

/** The 1st of the month `n` months after (or before) the month of `day`. */
export function addMonths(day: string, n: number): string {
  const [y, m] = day.split('-').map(Number);
  return fromUtc(Date.UTC(y, m - 1 + n, 1));
}

/** For example "December 2026". */
export function formatMonth(day: string): string {
  const [y, m] = day.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** Monday to Friday. */
export function isWeekday(day: string): boolean {
  const wd = new Date(toUtc(day)).getUTCDay();
  return wd !== 0 && wd !== 6;
}
