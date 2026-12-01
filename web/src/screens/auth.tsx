import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, GraduationCap, Layers3, Sparkles } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/contexts';
import { useI18n } from '../lib/i18n';
import { apiMessageLocalized } from '../api/client';
import { passwordBytes, passwordStrength } from '../lib/utils';
import { ClayButton, ClayCard, LogoMark } from '../components/ui';
import { PublicHeader } from '../components/layout';

const onboarding = [
  { icon: GraduationCap, title: 'onboardingOne', body: 'keepGoing' },
  { icon: Layers3, title: 'onboardingTwo', body: 'onboardingThree' },
  { icon: Sparkles, title: 'onboardingThree', body: 'tagline' },
] as const;

export function SplashScreen() {
  const [step, setStep] = useState(0);
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const item = onboarding[step];
  const Icon = item.icon;
  return <div className="onboarding"><div className="onboarding-top"><LogoMark /><button className="language-switch" aria-label={t('language')} onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}>{lang === 'en' ? t('bangla') : t('english')}</button></div><AnimatePresence mode="wait"><motion.div className="onboarding-card" key={step} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: .25 }}><div className="onboarding-art"><Icon /></div><h1>{t(item.title)}</h1><p>{t(item.body)}</p></motion.div></AnimatePresence><div className="onboarding-controls"><button className="text-button" onClick={() => navigate('/login')}>{t('skip')}</button><div className="onboarding-dots">{onboarding.map((_, index) => <i key={index} className={index === step ? 'active' : ''} />)}</div>{step < onboarding.length - 1 ? <ClayButton variant="primary" icon={<ArrowRight size={17} />} onClick={() => setStep((current) => current + 1)}>{t('next')}</ClayButton> : <ClayButton variant="primary" icon={<ArrowRight size={17} />} onClick={() => navigate('/login')}>{t('getStarted')}</ClayButton>}</div></div>;
}

function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { t, lang, setLang } = useI18n();
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState<string | null>(null); const [loading, setLoading] = useState(false);
  if (user) return <Navigate to={location.state?.from || '/app'} replace />;
  const submit = async (event: FormEvent) => { event.preventDefault(); setError(null); if (mode === 'register' && !name.trim()) { setError(t('invalidName')); return; } if (!email.includes('@')) { setError(t('invalidEmail')); return; } const bytes = passwordBytes(password); if (bytes < 8 || bytes > 72) { setError(t('passwordHint')); return; } setLoading(true); try { if (mode === 'login') await login(email, password); else await register(name, email, password); navigate(location.state?.from || '/app', { replace: true }); } catch (reason) { setError(apiMessageLocalized(reason, lang, t('authFailure'))); } finally { setLoading(false); } };
  return <div className="auth-layout"><section className="auth-brand-panel"><LogoMark /><div className="auth-brand-copy"><span className="eyebrow">{t('appName')}</span><h1>{mode === 'login' ? t('welcomeBack') : t('createAccountHint')}</h1><p>{mode === 'login' ? t('signInToContinue') : t('createStudent')}</p></div><div className="auth-bullets"><span><CheckCircle2 size={17} /> {t('continueLearning')}</span><span><CheckCircle2 size={17} /> {t('certificate')}</span><span><CheckCircle2 size={17} /> {t('progress')}</span></div></section><section className="auth-panel"><ClayCard className="auth-card"><div className="auth-card-top"><LogoMark /><button className="language-switch" aria-label={t('language')} onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}>{lang === 'en' ? t('bangla') : t('english')}</button></div><h1>{mode === 'login' ? t('login') : t('register')}</h1><p>{mode === 'login' ? t('signInToContinue') : t('createAccountHint')}</p><form className="form-stack" onSubmit={submit}>{mode === 'register' && <label className="field"><span>{t('name')}</span><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>}<label className="field"><span>{t('email')}</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label><label className="field"><span>{t('password')}</span><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required /><small>{t('passwordHint')}</small>{mode === 'register' && password && <small aria-live="polite" style={{ fontWeight: 800 }}>{[t('pwWeak'), t('pwWeak'), t('pwOk'), t('pwStrong')][passwordStrength(password)]}</small>}</label>{error && <div className="form-error" role="alert">{error}</div>}<ClayButton type="submit" loading={loading}>{mode === 'login' ? t('signIn') : t('register')}</ClayButton></form>{import.meta.env.DEV && <div className="inline-note">{t('demoHint')} student: rahul.verma@email.com / Password@123</div>}<div className="auth-footer"><span>{mode === 'login' ? t('noAccount') : t('haveAccount')}</span><Link className="text-button" to={mode === 'login' ? '/register' : '/login'}>{mode === 'login' ? t('register') : t('login')}</Link></div></ClayCard></section></div>;
}
export const LoginScreen = () => <AuthForm mode="login" />;
export const RegisterScreen = () => <AuthForm mode="register" />;

export function PublicHeaderPage({ children }: { children: React.ReactNode }) { return <><PublicHeader />{children}</>; }
