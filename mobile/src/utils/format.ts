import type { Course } from '../api/types';
import { tr, Key } from '../i18n';

export const isFree = (c: { price: number | string }) => Number(c.price) === 0;
/** "৳1,250" / "৳99.50" - formatted by hand so it never depends on Intl support in the JS engine. */
export const taka = (n: number | string) => {
  const v = Number(n) || 0;
  const [int, dec] = Math.abs(v).toFixed(2).split('.');
  return `${v < 0 ? '-' : ''}৳${int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${dec === '00' ? '' : `.${dec}`}`;
};
export const priceLabel = (c: { price: number | string }) => (isFree(c) ? tr('free') : taka(c.price));
export const levelLabel = (d?: string) => (d && ['beginner', 'intermediate', 'advanced'].includes(d.toLowerCase()) ? tr(d.toLowerCase() as Key) : d ?? '');
export const ratingOf = (c: Course) => { const r = Number(c.rating); return r > 0 ? r.toFixed(1) : null; };
export function greetingKey(): Key {
  const h = new Date(Date.now() + 6 * 3600 * 1000).getUTCHours(); // Bangladesh time
  return h < 5 ? 'goodEvening' : h < 12 ? 'goodMorning' : h < 17 ? 'goodAfternoon' : 'goodEvening';
}
export const shortDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${d.getFullYear()}`;
};
export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!(s >= 0)) return shortDate(iso);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return shortDate(iso);
}
