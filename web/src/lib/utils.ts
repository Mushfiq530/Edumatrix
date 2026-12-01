import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const money = (value: unknown) => `Tk ${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;
export const percent = (value: unknown) => Math.max(0, Math.min(100, Number(value) || 0));
export const isTruthy = (value: unknown) => value === true || value === 1 || value === '1';
export const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'EM';
export const dateLabel = (value?: string) => value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const passwordBytes = (password: string) => new TextEncoder().encode(password).length;
export const youtubeEmbed = (input: string) => {
  try {
    const url = new URL(input);
    const host = url.hostname.replace('www.', '').replace('m.', '');
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const parts = url.pathname.split('/').filter(Boolean); const id = url.searchParams.get('v') || (['embed','shorts','live','v'].includes(parts[0]) ? parts[1] : null);
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (host === 'youtu.be') return `https://www.youtube-nocookie.com/embed/${url.pathname.slice(1).split('/')[0]}`;
  } catch { return null; }
  return null;
};
export const looksLikeVideoFile = (input: string) => /\.(mp4|webm|ogg)(\?.*)?$/i.test(input);
export const safeArray = <T,>(value: T[] | undefined | null): T[] => Array.isArray(value) ? value : [];

export const passwordStrength = (password: string): 0 | 1 | 2 | 3 => {
  let score = 0;
  if (passwordBytes(password) >= 8) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  return score as 0 | 1 | 2 | 3;
};
