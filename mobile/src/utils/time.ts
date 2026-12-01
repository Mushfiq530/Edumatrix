// Bangladesh time (UTC+6, no daylight saving). Done by hand so it never depends on Intl/time-zone
// support in the JS engine. The API speaks UTC ISO-8601 ("...Z").
const BD_OFFSET_MS = 6 * 3600 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "12 Oct, 8:00 PM" in Bangladesh time. */
export function fmtDhaka(iso: string): string {
  const d = new Date(new Date(iso).getTime() + BD_OFFSET_MS);
  if (Number.isNaN(d.getTime())) return iso;
  const h = d.getUTCHours();
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${h % 12 === 0 ? 12 : h % 12}:${pad(d.getUTCMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "YYYY-MM-DD" of today (+offsetDays) in Bangladesh. */
export function dhakaDate(offsetDays = 0): string {
  const d = new Date(Date.now() + BD_OFFSET_MS + offsetDays * 86400000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Bangladesh date + time typed by a teacher -> ISO string with an explicit +06:00 zone (what the API requires). */
export function dhakaToIso(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const iso = `${date}T${time}:00+06:00`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}
