import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, BookOpen, Check, ChevronRight, CirclePlay, Clock3, LockKeyhole, Search, Star, X } from 'lucide-react';
import type { ReactNode, ButtonHTMLAttributes, InputHTMLAttributes } from 'react';
import type { Course } from '../api/types';
import { asNumber } from '../api/types';
import { money, percent } from '../lib/utils';
import { useI18n } from '../lib/i18n';

export const spring = { type: 'spring', stiffness: 260, damping: 26 } as const;

export function LogoMark({ compact = false }: { compact?: boolean }) {
  return <div className={`logo-lockup ${compact ? 'logo-compact' : ''}`} aria-label="EduMatrix"><span className="logo-mark"><i /><i /><i /><i /></span>{!compact && <span className="logo-word"><b>Edu</b><em>Matrix</em></span>}</div>;
}

export function ClayCard({ children, className = '', onClick, style, ariaLabel }: { children: ReactNode; className?: string; onClick?: () => void; style?: React.CSSProperties; ariaLabel?: string }) {
  const Component = motion.div;
  return <Component className={`clay-card ${onClick ? 'is-clickable' : ''} ${className}`} style={style} onClick={onClick} onKeyDown={onClick ? (event: React.KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick(); } } : undefined} role={onClick ? 'button' : undefined} aria-label={onClick ? ariaLabel : undefined} tabIndex={onClick ? 0 : undefined} whileHover={onClick ? { y: -3 } : undefined} transition={spring}>{children}</Component>;
}

interface ClayButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; loading?: boolean; icon?: ReactNode; }
export function ClayButton({ children, variant = 'primary', loading, icon, className = '', ...props }: ClayButtonProps) {
  return <button className={`clay-button button-${variant} ${className}`} disabled={props.disabled || loading} {...props}>{loading ? <span className="button-spinner" /> : icon}{children}</button>;
}
export function IconButton({ children, label, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) { return <button className={`icon-button ${className}`} aria-label={label} {...props}>{children}</button>; }
export function Chip({ children, active = false, onClick, tone = 'default' }: { children: ReactNode; active?: boolean; onClick?: () => void; tone?: 'default' | 'success' | 'warning' | 'danger' }) { const Tag = onClick ? 'button' : 'span'; return <Tag type={onClick ? 'button' : undefined} aria-pressed={onClick ? active : undefined} className={`chip ${active ? 'chip-active' : ''} chip-${tone}`} onClick={onClick}>{children}</Tag>; }
export function Avatar({ name, size = 'md' }: { name?: string; size?: 'sm' | 'md' | 'lg' }) { const initials = (name || 'Edu Matrix').split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase(); return <span className={`avatar avatar-${size}`} aria-label={name || 'EduMatrix'}>{initials || 'EM'}</span>; }
export function ProgressBar({ value, label, showLabel = false }: { value: number | string; label?: string; showLabel?: boolean }) { const amount = percent(value); return <div className="progress-wrap">{(label || showLabel) && <div className="progress-meta"><span>{label}</span>{showLabel && <b>{Math.round(amount)}%</b>}</div>}<div className="progress-track"><motion.div className="progress-fill" initial={{ width: 0 }} animate={{ width: `${amount}%` }} transition={{ duration: .8, ease: 'easeOut' }} /></div></div>; }
export function ProgressRing({ value, size = 56, label }: { value: number | string; size?: number; label?: string }) { const amount = percent(value); const radius = 21; const circumference = 2 * Math.PI * radius; return <div className="progress-ring" style={{ width: size, height: size }}><svg viewBox="0 0 52 52" aria-label={`${Math.round(amount)}%`}><circle className="ring-track" cx="26" cy="26" r={radius} /><motion.circle className="ring-fill" cx="26" cy="26" r={radius} strokeDasharray={circumference} initial={{ strokeDashoffset: circumference }} animate={{ strokeDashoffset: circumference - (amount / 100) * circumference }} transition={{ duration: .8, ease: 'easeOut' }} /></svg><b>{label || `${Math.round(amount)}%`}</b></div>; }
export function Skeleton({ className = '' }: { className?: string }) { return <span className={`skeleton ${className}`} />; }
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) { const { t } = useI18n(); return <div className="state-card state-error" role="alert" aria-live="polite"><AlertCircle size={24} aria-hidden="true" /><strong>{message}</strong>{onRetry && <ClayButton variant="ghost" onClick={onRetry}>{t('tryAgain')}</ClayButton>}</div>; }
export function EmptyState({ title, body, action, onAction }: { title: string; body?: string; action?: string; onAction?: () => void }) { return <div className="state-card state-empty"><BookOpen size={30} /><strong>{title}</strong>{body && <p>{body}</p>}{action && onAction && <ClayButton variant="secondary" icon={<ArrowRight size={16} />} onClick={onAction}>{action}</ClayButton>}</div>; }
export function SearchBar({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder?: string } & Omit<Partial<InputHTMLAttributes<HTMLInputElement>>, 'value' | 'onChange'>) { const { t } = useI18n(); return <label className="search-bar"><Search size={18} /><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder || t('searchPlaceholder')} aria-label={t('search')} /></label>; }
export function CountUp({ value }: { value: string | number }) {
  const reduce = useReducedMotion();
  const text = String(value);
  const match = text.match(/^(\D*)([\d,]+(?:\.\d+)?)(.*)$/);
  const target = match ? Number(match[2].replace(/,/g, '')) : NaN;
  const [shown, setShown] = useState(reduce ? target : 0);
  useEffect(() => {
    if (!Number.isFinite(target) || reduce) { setShown(target); return; }
    let frame = 0; const start = performance.now();
    const tick = (now: number) => { const p = Math.min(1, (now - start) / 900); setShown(target * (1 - Math.pow(1 - p, 3))); if (p < 1) frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, reduce]);
  if (!match) return <>{text}</>;
  const decimals = (match[2].split('.')[1] || '').length;
  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{match[1]}{Math.round(shown * 10 ** decimals) / 10 ** decimals >= 1000 ? Math.round(shown).toLocaleString('en-IN') : shown.toFixed(decimals)}{match[3]}</span>;
}
export function StatTile({ label, value, helper, icon }: { label: string; value: string | number; helper?: string; icon?: ReactNode }) { return <ClayCard className="stat-tile"><div className="stat-icon">{icon}</div><span>{label}</span><strong><CountUp value={value} /></strong>{helper && <small>{helper}</small>}</ClayCard>; }
export function SegmentedControl({ options, value, onChange }: { options: Array<{ value: string; label: string }>; value: string; onChange: (value: string) => void }) { return <div className="segmented-control" role="group">{options.map((option) => <button type="button" key={option.value} aria-pressed={value === option.value} className={value === option.value ? 'active' : ''} onClick={() => onChange(option.value)}>{option.label}</button>)}</div>; }
export function Shelf({ title, action, onAction, children }: { title: string; action?: string; onAction?: () => void; children: ReactNode }) { return <section className="shelf-section"><div className="section-heading"><h2>{title}</h2>{action && <button className="text-button" onClick={onAction}>{action}<ChevronRight size={16} /></button>}</div><div className="shelf-scroller">{children}</div></section>; }
export function CourseCard({ course, horizontal = false, onClick }: { course: Course; horizontal?: boolean; onClick?: () => void }) { const { t } = useI18n(); const price = asNumber(course.price); const progress = asNumber(course.progress); return <ClayCard className={`course-card ${horizontal ? 'course-horizontal' : ''}`} onClick={onClick} ariaLabel={`${t('openCourse')}: ${course.title}`}><motion.div layoutId={`course-art-${course.id}`} className="course-art"><span>{course.category_name || (course.difficulty ? course.difficulty.slice(0, 1).toUpperCase() : 'E')}</span><CirclePlay size={22} /></motion.div><div className="course-card-body"><div className="eyebrow">{course.instructor_name || t('mentor')}</div><h3>{course.title}</h3><div className="course-meta"><span><Star size={14} fill="currentColor" /> {asNumber(course.rating).toFixed(1)}</span><span><Clock3 size={14} /> {course.videos?.length || 0} {t('lessonsCount')}</span></div>{course.is_enrolled || progress > 0 ? <ProgressBar value={progress} showLabel label={t('progress')} /> : <div className="course-price">{price > 0 ? money(price) : <Chip tone="success">{t('free')}</Chip>}</div>}</div></ClayCard>; }
export function BottomSheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) { const { t } = useI18n(); return <AnimatePresence>{open && <><motion.button className="sheet-scrim" aria-label={t('close')} onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} /><motion.section className="bottom-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={spring}><div className="sheet-handle" /><div className="sheet-header"><h2 id="sheet-title">{title}</h2><IconButton label={t('close')} onClick={onClose}><X size={18} /></IconButton></div>{children}</motion.section></>}</AnimatePresence>; }
export function Toast({ message, onClose }: { message: string; onClose: () => void }) { const { t } = useI18n(); return <motion.div className="toast" role="status" aria-live="polite" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}><Check size={18} aria-hidden="true" />{message}<button onClick={onClose} aria-label={t('close')}><X size={14} /></button></motion.div>; }
export function DataSkeleton({ kind = 'cards' }: { kind?: 'cards' | 'rows' | 'stats' }) { if (kind === 'stats') return <div className="stat-grid">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="skeleton-stat" />)}</div>; return <div className={kind === 'rows' ? 'skeleton-rows' : 'skeleton-grid'}>{[1, 2, 3].map((n) => <Skeleton key={n} className={kind === 'rows' ? 'skeleton-row' : 'skeleton-card'} />)}</div>; }
export function LockedLesson({ onEnroll }: { onEnroll?: () => void }) { const { t } = useI18n(); return <div className="locked-lesson"><LockKeyhole size={18} /><span>{t('locked')}</span>{onEnroll && <ClayButton variant="ghost" onClick={onEnroll}>{t('enroll')}</ClayButton>}</div>; }
