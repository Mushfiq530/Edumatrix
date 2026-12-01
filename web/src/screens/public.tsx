import { apiMessageLocalized } from '../api/client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, LockKeyhole, Search } from 'lucide-react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { catalogApi, learningApi } from '../api/endpoints';
import { asBool, asNumber, type Book } from '../api/types';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../hooks/contexts';
import { useI18n } from '../lib/i18n';
import { dateLabel, money } from '../lib/utils';
import { BottomSheet, ClayButton, ClayCard, CourseCard, DataSkeleton, EmptyState, ErrorState, SearchBar, Chip, Toast } from '../components/ui';
import { PageHeader, PublicHeader } from '../components/layout';

export function PublicCatalogScreen() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const initialTab = location.pathname === '/books' ? 'books' : 'courses';
  const [tab, setTab] = useState<'courses' | 'books'>(initialTab);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [buying, setBuying] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const categories = useApi(catalogApi.categories, []);
  const courses = useApi(() => catalogApi.courses({ search: search || undefined, category_id: category || undefined }), [search, category]);
  const books = useApi(() => catalogApi.books({ search: search || undefined, category_id: category || undefined, sort: 'newest' }), [search, category]);
  const activeData = tab === 'courses' ? courses : books;
  const selectTab = (next: 'courses' | 'books') => {
    setTab(next);
    navigate(next === 'books' ? '/books' : '/catalog', { replace: true });
  };
  const purchase = async () => {
    if (!selectedBook) return;
    if (!user) {
      navigate('/login', { state: { from: '/books' } });
      return;
    }
    setBuying(true);
    try {
      await learningApi.purchaseBook(selectedBook.id);
      setSelectedBook(null);
      setToast(t('purchaseComplete'));
      await books.reload();
    } catch (reason) {
      setToast(apiMessageLocalized(reason, lang));
    } finally {
      setBuying(false);
    }
  };
  return <><PublicHeader /><main className="screen-container public-catalog">
      <PageHeader eyebrow={t('appName')} title={tab === 'books' ? t('browseBooks') : t('explore')} description={t('tagline')} action={!user ? <ClayButton onClick={() => navigate('/login')}>{t('signIn')}</ClayButton> : undefined} />
    <div className="segmented-control" role="tablist" aria-label={t('categories')}>
      <button role="tab" aria-selected={tab === 'courses'} className={tab === 'courses' ? 'active' : ''} onClick={() => selectTab('courses')}><BookOpen size={15} /> {t('allCourses')}</button>
      <button role="tab" aria-selected={tab === 'books'} className={tab === 'books' ? 'active' : ''} onClick={() => selectTab('books')}>{t('browseBooks')}</button>
    </div>
    <div style={{ marginTop: 14 }}><SearchBar value={search} onChange={setSearch} /></div>
    <div className="category-row" style={{ marginTop: 14 }} aria-label={t('categories')}>
      <Chip active={!category} onClick={() => setCategory('')}>{t('allCategories')}</Chip>
      {(categories.data || []).map((item) => <Chip key={item.id} active={String(item.id) === category} onClick={() => setCategory(String(item.id))}>{item.name}</Chip>)}
    </div>
    <div className="section-heading" style={{ marginTop: 30 }}><h2>{tab === 'courses' ? t('allCourses') : t('browseBooks')}</h2><Chip>{activeData.data?.length || 0}</Chip></div>
    {activeData.loading ? <DataSkeleton /> : activeData.error ? <ErrorState message={activeData.error} onRetry={activeData.reload} /> : tab === 'courses' ? (
      !courses.data?.length ? <EmptyState title={t('noCourses')} body={t('noDataBody')} action={t('signIn')} onAction={() => navigate('/login')} /> :
      <div className="skeleton-grid">{courses.data.map((course) => <CourseCard key={course.id} course={course} onClick={() => navigate(`/courses/${course.id}`)} />)}</div>
    ) : (
      !books.data?.length ? <EmptyState title={t('noBooks')} body={t('noDataBody')} /> :
       <div className="books-grid">{books.data.map((book) => <PublicBookCard key={book.id} book={book} onBuy={() => setSelectedBook(book)} />)}</div>
    )}
     <BottomSheet open={Boolean(selectedBook)} onClose={() => setSelectedBook(null)} title={t('addBook')}>
       {selectedBook && <div className="form-stack"><div className="profile-ident"><div className={`book-cover ${selectedBook.cover_url ? 'has-cover' : ''}`} style={{ width: 76, height: 88, ...(selectedBook.cover_url ? { backgroundImage: `url(${selectedBook.cover_url})` } : {}) }} aria-hidden="true">{selectedBook.cover_url ? '' : selectedBook.title.slice(0, 1)}</div><div><h3>{selectedBook.title}</h3><p>{selectedBook.author || t('appName')}</p><strong>{money(selectedBook.price)}</strong></div></div><p>{user ? t('testPurchase') : t('signInToPurchase')}</p><ClayButton loading={buying} onClick={purchase}>{user ? t('addBook') : t('signIn')}</ClayButton></div>}
     </BottomSheet>
     {toast && <Toast message={toast} onClose={() => setToast(null)} />}
   </main></>;
}

function PublicBookCard({ book, onBuy }: { book: Book; onBuy: () => void }) {
  const { t } = useI18n();
  return <ClayCard className="book-card">
    <div className={`book-cover ${book.cover_url ? 'has-cover' : ''}`} style={book.cover_url ? { backgroundImage: `url(${book.cover_url})` } : undefined}>{book.title}</div>
    <div><h3>{book.title}</h3><p className="book-by">{book.author || t('library')}</p></div>
     <div className="book-footer"><strong>{money(book.price)}</strong>{book.stock === 0 ? <Chip tone="danger">{t('outOfStock')}</Chip> : <ClayButton onClick={onBuy}>{t('addBook')}</ClayButton>}</div>
  </ClayCard>;
}

export function CourseDetailScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paidSoon, setPaidSoon] = useState(false);
  const detail = useApi(() => catalogApi.course(Number(id)), [id]);
  const course = detail.data;
  const enroll = async () => {
    if (!course) return;
    if (!user) { navigate('/login', { state: { from: `/courses/${course.id}` } }); return; }
    setBusy(true); setError(null);
    try { await learningApi.enroll(course.id); await detail.reload(); }
    catch (reason) { if ((reason as { response?: { status?: number } })?.response?.status === 402) setPaidSoon(true); setError(apiMessageLocalized(reason, lang, t('enrollFailed'))); }
    finally { setBusy(false); }
  };
  if (detail.loading) return <><PublicHeader /><main className="screen-container"><DataSkeleton /></main></>;
  if (detail.error || !course) return <><PublicHeader /><main className="screen-container"><ErrorState message={detail.error || t('notFound')} onRetry={detail.reload} /></main></>;
  const price = asNumber(course.price);
  const enrolled = asBool(course.is_enrolled);
  const canWatch = asBool(course.can_watch) || enrolled || user?.role === 'admin';
  return <><PublicHeader /><main className="screen-container">
    <button className="text-button" onClick={() => navigate(-1)} aria-label={t('back')}>← {t('back')}</button>
    <div className="detail-layout" style={{ marginTop: 18 }}>
      <section className="detail-hero">
        <motion.div layoutId={`course-art-${course.id}`} className="course-art"><span>{course.category_name || course.difficulty || t('courseOverview')}</span></motion.div>
        <div><span className="eyebrow">{course.instructor_name || t('appName')}</span><h1>{course.title}</h1><div className="hero-course-meta" style={{ color: 'var(--muted)', marginTop: 15 }}><span>★ {asNumber(course.rating).toFixed(1)}</span><span>{course.difficulty || t('beginner')}</span><span>{course.videos?.length || 0} {t('lessonsCount')}</span></div><p>{course.description || t('noCourseDescription')}</p></div>
        <ClayCard><h2>{t('courseOverview')}</h2><p style={{ marginTop: 10 }}>{course.description || t('noCourseDescription')}</p></ClayCard>
        <ClayCard><div className="section-heading"><h2>{t('lessons')}</h2><Chip>{course.videos?.length || 0}</Chip></div><div className="lesson-list">{!(course.videos || []).length ? <EmptyState title={t('noLessons')} /> : [...(course.videos || [])].sort((x, y) => asNumber(x.lesson_order) - asNumber(y.lesson_order)).map((video, index) => { const open = Boolean(video.video_url); return <button className="lesson-row" key={video.id} disabled={!open} aria-label={open ? `${t('openLesson')}: ${video.title}` : `${video.title}, ${t('locked')}`} onClick={() => navigate(`/courses/${course.id}/learn/${video.id}`)}><span className="lesson-index">{open ? index + 1 : <LockKeyhole size={13} />}</span><strong>{video.title}</strong><small>{open ? `${asNumber(video.duration_min)}m` : t('locked')}</small></button>; })}</div></ClayCard>
      </section>
      <aside className="detail-side"><ClayCard><div className="course-price" style={{ fontSize: '1.4rem', marginBottom: 13 }}>{price > 0 ? money(price) : <Chip tone="success">{t('free')}</Chip>}</div>{error && <div className="form-error" style={{ marginBottom: 12 }} role="alert">{error}</div>}{canWatch ? <ClayButton onClick={() => navigate(`/courses/${course.id}/learn`)}>{enrolled ? t('continue') : t('preview')}</ClayButton> : paidSoon ? <ClayButton disabled>{t('paidSoon')}</ClayButton> : <ClayButton loading={busy} onClick={enroll}>{price > 0 ? `${t('enroll')} (${money(price)})` : t('enroll')}</ClayButton>}</ClayCard></aside>
    </div>
  </main></>;
}

export function VerifyCertificateScreen() {
  const { code: routeCode } = useParams();
  const { t } = useI18n();
  const [code, setCode] = useState(routeCode || '');
  const [submitted, setSubmitted] = useState(routeCode || '');
  const verification = useApi(() => submitted ? catalogApi.verify(submitted) : Promise.resolve(null), [submitted]);
  const verify = (event: React.FormEvent) => { event.preventDefault(); setSubmitted(code.trim()); };
  return <><PublicHeader /><main className="screen-container certificate-shell"><PageHeader eyebrow={t('certificate')} title={t('verifyCertificate')} description={t('verifyHint')} /><form className="search-bar" onSubmit={verify}><Search size={17} /><input value={code} onChange={(event) => setCode(event.target.value)} placeholder="EDU-ABC123..." aria-label={t('verifyCertificate')} /><ClayButton type="submit">{t('verify')}</ClayButton></form>{submitted && <div style={{ marginTop: 24 }}>{verification.loading ? <DataSkeleton kind="rows" /> : verification.error ? <ErrorState message={verification.error} onRetry={verification.reload} /> : verification.data?.valid ? <ClayCard className="certificate-card"><span className="eyebrow">{t('validCertificate')}</span><h2>{verification.data.course_title}</h2><p className="certificate-name">{verification.data.student_name}</p><p className="certificate-course">{t('instructor')}: {verification.data.instructor_name}</p><div className="certificate-meta"><span>{t('completed')}: {dateLabel(verification.data.completed_at)}</span><span>{t('issued')}: {dateLabel(verification.data.issued_at)}</span></div><Chip tone="success">{t('validCertificate')}</Chip></ClayCard> : <EmptyState title={t('invalidCertificate')} body={t('verifyHint')} />}</div>}</main></>;
}