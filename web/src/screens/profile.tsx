import { useState } from 'react';
import { Bell, Languages, Moon, Send, ShieldCheck, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiMessageLocalized } from '../api/client';
import { catalogApi, learningApi, teacherApi } from '../api/endpoints';
import type { Book } from '../api/types';
import { useApi } from '../hooks/useApi';
import { useAuth, useTheme } from '../hooks/contexts';
import { useI18n } from '../lib/i18n';
import { dateLabel, money } from '../lib/utils';
import { Avatar, BottomSheet, ClayButton, ClayCard, Chip, DataSkeleton, EmptyState, ErrorState, SearchBar, SegmentedControl, Toast } from '../components/ui';
import { PageHeader, PublicHeader } from '../components/layout';

export function LibraryScreen() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [tab, setTab] = useState('browse');
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState<Book | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const books = useApi(() => catalogApi.books({ search: search || undefined, category_id: category || undefined, sort }), [search, category, sort]);
  const categories = useApi(catalogApi.categories, []);
  const analytics = useApi(() => user ? learningApi.analytics() : Promise.resolve(null), [user?.id]);
  const purchase = async () => {
    if (!selected) return;
    if (!user) {
      navigate('/login', { state: { from: '/app/library' } });
      return;
    }
    setBusy(true);
    try { await learningApi.purchaseBook(selected.id); setToast(t('purchaseComplete')); setSelected(null); await Promise.all([analytics.reload(), books.reload()]); }
    catch (reason) { setToast(apiMessageLocalized(reason, lang)); }
    finally { setBusy(false); }
  };
  const purchased = analytics.data?.purchases || [];
  const tabs = user ? [{ value: 'browse', label: t('browseBooks') }, { value: 'purchased', label: t('purchasedBooks') }] : [{ value: 'browse', label: t('browseBooks') }];
  return <>{!user && <PublicHeader />}
    <PageHeader eyebrow={t('library')} title={user ? t('myLibrary') : t('browseBooks')} description={user ? t('testPurchase') : t('libraryBrowseHint')} />
    <SegmentedControl value={tab} onChange={setTab} options={tabs} />
    {tab === 'browse' ? <><div className="filter-row" style={{ marginTop: 16 }}><SearchBar value={search} onChange={setSearch} /><SegmentedControl value={sort} onChange={setSort} options={[{ value: 'newest', label: t('newest') }, { value: 'price-low', label: t('priceLow') }, { value: 'price-high', label: t('priceHigh') }]} /></div><div className="category-row" style={{ marginTop: 12 }} aria-label={t('categories')}><Chip active={!category} onClick={() => setCategory('')}>{t('allCategories')}</Chip>{(categories.data || []).map((item) => <Chip key={item.id} active={String(item.id) === category} onClick={() => setCategory(String(item.id))}>{item.name}</Chip>)}</div>{books.loading ? <DataSkeleton /> : books.error ? <ErrorState message={books.error} onRetry={books.reload} /> : !books.data?.length ? <EmptyState title={t('noBooks')} body={t('noDataBody')} /> : <div className="books-grid" style={{ marginTop: 20 }}>{books.data.map((book) => <BookCard book={book} key={book.id} onSelect={setSelected} />)}</div>}</> : analytics.loading ? <DataSkeleton kind="rows" /> : analytics.error ? <ErrorState message={analytics.error} onRetry={analytics.reload} /> : !purchased.length ? <EmptyState title={t('noBooks')} body={t('noDataBody')} action={t('browseBooks')} onAction={() => setTab('browse')} /> : <div className="book-shelf" style={{ marginTop: 20 }}>{purchased.map((book) => <ClayCard className="book-card" key={book.id || book.book_id}><div className="book-cover" aria-hidden="true">{book.title || t('purchasedBooks')}</div><h3>{book.title || t('purchasedBooks')}</h3><p className="book-by">{book.purchased_at ? dateLabel(book.purchased_at) : t('myLibrary')}</p><Chip tone="success">{t('purchasedBooks')}</Chip></ClayCard>)}</div>}
    <BottomSheet open={Boolean(selected)} onClose={() => setSelected(null)} title={t('addBook')}>{selected && <div className="form-stack"><div className="profile-ident"><div className={`book-cover ${selected.cover_url ? 'has-cover' : ''}`} style={{ width: 72, height: 88, ...(selected.cover_url ? { backgroundImage: `url(${selected.cover_url})` } : {}) }} aria-hidden="true">{selected.cover_url ? '' : selected.title.slice(0, 1)}</div><div><h3>{selected.title}</h3><p>{selected.author || t('appName')}</p><strong>{money(selected.price)}</strong></div></div><div className="inline-note">{user ? t('testPurchase') : t('signInToPurchase')}</div><ClayButton loading={busy} onClick={purchase}>{user ? t('addBook') : t('signIn')}</ClayButton></div>}</BottomSheet>{toast && <Toast message={toast} onClose={() => setToast(null)} />}</>;
}

function BookCard({ book, onSelect }: { book: Book; onSelect: (book: Book) => void }) {
  const { t } = useI18n();
  return <ClayCard className="book-card"><div className={`book-cover ${book.cover_url ? 'has-cover' : ''}`} style={book.cover_url ? { backgroundImage: `url(${book.cover_url})` } : undefined}>{book.title}</div><div><h3>{book.title}</h3><p className="book-by">{book.author || t('appName')}</p></div><div className="book-footer"><strong>{money(book.price)}</strong>{book.stock === 0 ? <Chip tone="danger">{t('outOfStock')}</Chip> : <ClayButton onClick={() => onSelect(book)}>{t('addBook')}</ClayButton>}</div></ClayCard>;
}

export function ProfileScreen() {
  const { user, logout, refreshRole } = useAuth();
  const { t, lang, setLang } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState<'apply' | 'report' | null>(null);
  const [qualification, setQualification] = useState('');
  const [expertise, setExpertise] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const applications = useApi(() => (user?.role === 'student' ? teacherApi.applications() : Promise.resolve([] as Awaited<ReturnType<typeof teacherApi.applications>>)), [user?.role]);
  const reports = useApi(learningApi.reports, []);
  const submitApplication = async () => { setBusy(true); try { await teacherApi.apply({ qualification, expertise_area: expertise }); setToast(t('applicationSent')); setSheet(null); await applications.reload(); } catch (reason) { setToast(apiMessageLocalized(reason, lang)); } finally { setBusy(false); } };
  const submitReport = async () => { setBusy(true); try { await learningApi.createReport({ subject, description }); setToast(t('reportSent')); setSheet(null); setSubject(''); setDescription(''); await reports.reload(); } catch (reason) { setToast(apiMessageLocalized(reason, lang)); } finally { setBusy(false); } };
  const refresh = async () => { setBusy(true); try { await refreshRole(); setToast(t('roleRefreshed')); } catch (reason) { setToast(apiMessageLocalized(reason, lang)); } finally { setBusy(false); } };
  return <><PageHeader eyebrow={t('profile')} title={t('profile')} /><div className="profile-layout">
    <ClayCard className="profile-card"><div className="profile-ident"><Avatar name={user?.name} size="lg" /><div><h2>{user?.name}</h2><p>{user?.email}</p><Chip active>{t(user?.role || 'student')}</Chip></div></div><div className="settings-list"><div className="setting-row"><div className="setting-copy"><span>{t('language')}</span><small>{lang === 'en' ? t('english') : t('bangla')}</small></div><button className="language-switch" aria-label={t('language')} onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}><Languages size={16} /></button></div><div className="setting-row"><div className="setting-copy"><span>{t('theme')}</span><small>{theme === 'light' ? t('light') : t('dark')}</small></div><button className={`toggle ${theme === 'dark' ? 'active' : ''}`} aria-label={t('theme')} aria-pressed={theme === 'dark'} onClick={toggleTheme}>{theme === 'light' ? <Sun size={16} /> : <Moon size={16} />}</button></div><button className="setting-row" onClick={() => navigate('/app/notifications')}><div className="setting-copy"><span>{t('notifications')}</span><small>{t('noNotifications')}</small></div><Bell size={18} /></button></div><ClayButton variant="ghost" onClick={() => { logout(); navigate('/login'); }}>{t('signOut')}</ClayButton></ClayCard>
    <ClayCard className="profile-card"><h2>{user?.role === 'student' ? t('studentLabel') : t(`${user?.role || 'student'}Label` as never)}</h2>{user?.role === 'student' && <><button className="setting-row" onClick={() => setSheet('apply')}><div className="setting-copy"><span>{t('applyTeach')}</span><small>{statusLabel(applications.data?.[0]?.status || 'pending', t)}</small></div><ShieldCheck size={18} /></button><ClayButton variant="secondary" loading={busy} onClick={refresh}>{t('refreshRole')}</ClayButton></>}{user?.role !== 'admin' && <StatusList title={t('applicationStatus')} empty={t('noApplications')} loading={applications.loading} error={applications.error} onRetry={applications.reload} items={applications.data?.map((item) => ({ label: item.expertise_area, status: item.status, date: item.created_at })) || []} />}{user?.role !== 'teacher' && user?.role !== 'admin' && <button className="setting-row" onClick={() => setSheet('report')}><div className="setting-copy"><span>{t('reportProblem')}</span><small>{reports.data?.length ? `${reports.data.length} ${t('reports')}` : t('noReports')}</small></div><Send size={18} /></button>}<StatusList title={t('reportStatus')} empty={t('noReports')} loading={reports.loading} error={reports.error} onRetry={reports.reload} items={reports.data?.map((item) => ({ label: item.subject, status: item.status, date: item.created_at })) || []} /><button className="setting-row" onClick={() => navigate('/verify/')}><div className="setting-copy"><span>{t('verifyCertificate')}</span><small>{t('verifyHint')}</small></div><span aria-hidden="true">→</span></button></ClayCard>
  </div><BottomSheet open={sheet === 'apply'} onClose={() => setSheet(null)} title={t('applyTeach')}><div className="form-stack"><label className="field"><span>{t('qualification')}</span><textarea value={qualification} onChange={(e) => setQualification(e.target.value)} minLength={3} required /></label><label className="field"><span>{t('expertise')}</span><input value={expertise} onChange={(e) => setExpertise(e.target.value)} required /></label><ClayButton loading={busy} onClick={submitApplication}>{t('submit')}</ClayButton></div></BottomSheet><BottomSheet open={sheet === 'report'} onClose={() => setSheet(null)} title={t('reportProblem')}><div className="form-stack"><label className="field"><span>{t('subject')}</span><input value={subject} onChange={(e) => setSubject(e.target.value)} minLength={3} required /></label><label className="field"><span>{t('description')}</span><textarea value={description} onChange={(e) => setDescription(e.target.value)} minLength={3} required /></label><ClayButton loading={busy} onClick={submitReport}>{t('sendReport')}</ClayButton></div></BottomSheet>{toast && <Toast message={toast} onClose={() => setToast(null)} />}</>;
}

function StatusList({ title, empty, items, loading, error, onRetry }: { title: string; empty: string; items: Array<{ label: string; status: string; date?: string }>; loading?: boolean; error?: string | null; onRetry?: () => void }) {
  const { t } = useI18n();
  return <div className="status-list"><div className="section-heading"><h3>{title}</h3><Chip>{items.length}</Chip></div>{loading ? <DataSkeleton kind="rows" /> : error ? <ErrorState message={error} onRetry={onRetry || (() => undefined)} /> : items.length ? items.slice(0, 4).map((item, index) => <div className="setting-row" key={`${item.label}-${index}`}><div className="setting-copy"><span>{item.label}</span><small>{item.date ? dateLabel(item.date) : ''}</small></div><Chip tone={item.status === 'resolved' || item.status === 'approved' ? 'success' : item.status === 'rejected' ? 'danger' : 'warning'}>{statusLabel(item.status, t)}</Chip></div>) : <p>{empty}</p>}</div>;
}

function statusLabel(status: string, t: ReturnType<typeof useI18n>['t']) {
  const labels: Record<string, Parameters<typeof t>[0]> = { pending: 'pending', in_review: 'inReview', resolved: 'resolved', approved: 'approvedStatus', rejected: 'rejectedStatus', active: 'active', blocked: 'blocked', draft: 'draft', published: 'published', archived: 'archived' };
  return labels[status] ? t(labels[status]) : status;
}