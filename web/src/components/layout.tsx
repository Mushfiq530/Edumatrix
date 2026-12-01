import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, BookOpen, Compass, LayoutDashboard, Library, LogOut, Menu, ShieldCheck, UploadCloud, Users, WalletCards, X } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { learningApi } from '../api/endpoints';
import { spring } from './ui';
import { useAuth, useTheme, roleLabel } from '../hooks/contexts';
import { useI18n } from '../lib/i18n';
import { Avatar, IconButton, LogoMark } from './ui';

const navByRole = {
  student: [{ to: '/app/home', key: 'home', icon: Compass }, { to: '/app/courses', key: 'myCourses', icon: BookOpen }, { to: '/app/library', key: 'library', icon: Library }, { to: '/app/profile', key: 'profile', icon: Users }],
  teacher: [{ to: '/app/teacher', key: 'dashboard', icon: LayoutDashboard }, { to: '/app/teacher/courses', key: 'myCourses', icon: BookOpen }, { to: '/app/teacher/upload', key: 'upload', icon: UploadCloud }, { to: '/app/teacher/wallet', key: 'wallet', icon: WalletCards }, { to: '/app/profile', key: 'profile', icon: Users }],
  admin: [{ to: '/app/admin', key: 'dashboard', icon: LayoutDashboard }, { to: '/app/admin/users', key: 'users', icon: Users }, { to: '/app/admin/reports', key: 'reports', icon: ShieldCheck }, { to: '/app/profile', key: 'profile', icon: Users }],
};

export const NOTIF_EVENT = 'em:notifications';
function useUnread() {
  const [unread, setUnread] = useState(0);
  const load = useCallback(() => { learningApi.notifications().then((r) => setUnread(Number(r.unread) || 0)).catch(() => undefined); }, []);
  useEffect(() => { load(); window.addEventListener(NOTIF_EVENT, load); window.addEventListener('focus', load); return () => { window.removeEventListener(NOTIF_EVENT, load); window.removeEventListener('focus', load); }; }, [load]);
  return unread;
}

export function Shell({ children }: { children?: ReactNode }) {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const unread = useUnread();
  const reduce = useReducedMotion();
  if (!user) return null;
  const links = navByRole[user.role];
  const notificationPath = '/app/notifications';
  return <div className="app-shell"><aside className={`desktop-rail ${menuOpen ? 'mobile-open' : ''}`}><div className="rail-top"><LogoMark /><IconButton label={t('closeMenu')} className="mobile-only" onClick={() => setMenuOpen(false)}><X size={18} /></IconButton></div><nav>{links.map(({ to, key, icon: Icon }) => <NavLink key={to} to={to} end className={({ isActive }) => isActive ? 'active' : ''}><Icon size={19} /><span>{t(key as never)}</span></NavLink>)}</nav><div className="rail-bottom"><NavLink to={notificationPath}><Bell size={18} /><span>{t('notifications')}</span></NavLink><button className="rail-signout" onClick={() => { logout(); navigate('/login'); }}><LogOut size={18} /><span>{t('signOut')}</span></button></div></aside><div className="shell-main"><header className="topbar"><IconButton label={t('openMenu')} className="mobile-only" onClick={() => setMenuOpen(true)}><Menu size={20} /></IconButton><LogoMark compact /><div className="topbar-spacer" /><NavLink to={notificationPath} className="topbar-bell" aria-label={t('notifications')}><Bell size={19} />{unread > 0 && <span className="notification-dot" aria-label={`${unread} ${t('unreadNotifications')}`} />}</NavLink><NavLink to="/app/profile" className="profile-link" aria-label={`${t('profile')}: ${user.name}`}><Avatar name={user.name} size="sm" /><span>{user.name.split(' ')[0]}</span></NavLink></header><motion.main key={location.pathname} className="screen-container" initial={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }} animate={reduce ? { opacity: 1 } : { opacity: 1, x: 0 }} transition={reduce ? { duration: .15 } : spring}>{children || <Outlet />}</motion.main></div><div className="mobile-tabbar">{links.map(({ to, key, icon: Icon }) => <NavLink key={to} to={to} end aria-label={t(key as never)} className={({ isActive }) => isActive ? 'active' : ''}><Icon size={19} /><span>{t(key as never)}</span></NavLink>)}</div>{menuOpen && <button className="mobile-menu-scrim" aria-label={t('closeMenu')} onClick={() => setMenuOpen(false)} />}</div>;
}

export function PublicHeader() { const { lang, setLang, t } = useI18n(); const navigate = useNavigate(); return <header className="public-header"><LogoMark /><div className="public-actions"><NavLink className="text-button public-books-link" to="/books">{t('browseBooks')}</NavLink><button className="language-switch" aria-label={t('language')} onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}>{lang === 'en' ? t('bangla') : t('english')}</button><button className="text-button" onClick={() => navigate('/login')}>{t('signIn')}</button></div></header>; }
export function PageHeader({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) { return <div className="page-header"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>; }
