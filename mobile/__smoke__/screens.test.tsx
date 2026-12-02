import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { api } from '../src/api/client';
import { ThemeProvider } from '../src/theme';
import { setLang } from '../src/i18n';
import { normaliseServerUrl } from '../src/config';
import { taka } from '../src/utils/format';

const course = { id: 1, title: 'HSC Physics Crash Course', description: 'Mechanics to waves.', price: 0, difficulty: 'beginner', rating: 4.6, instructor_name: 'Aarav Sharma', category: 'Science', status: 'published', is_enrolled: 1, can_watch: 1, progress: 40, completed: 0,
  videos: [{ id: 11, title: 'Intro', video_url: 'https://youtu.be/dQw4w9WgXcQ', duration_min: 12, lesson_order: 1, watched_progress: 100 }, { id: 12, title: 'Vectors', video_url: 'https://youtu.be/dQw4w9WgXcQ', duration_min: 20, lesson_order: 2, watched_progress: 30 }] };
const course2 = { ...course, id: 2, title: 'Spoken English', price: 499, is_enrolled: 0, completed: 1, progress: 100, status: 'draft' };
const fixtures: Record<string, unknown> = {
  '/courses': { data: [course, course2, { ...course, id: 3, title: 'Python Basics' }] },
  '/courses/1': { data: course },
  '/courses/categories': { data: [{ id: 1, name: 'Science' }, { id: 2, name: 'Language' }] },
  '/users/me/analytics': { data: { enrolledCourses: 2, completedCourses: 1, avgProgress: 70, booksPurchased: 1, totalSpent: 250, courses: [course, course2], purchases: [{ book_id: 5, title: 'Physics 1st Paper', author: 'Ishak', amount: 250 }, { book_id: 5, title: 'Physics 1st Paper', author: 'Ishak', amount: 250 }] } },
  '/books': { data: [{ id: 5, title: 'Physics 1st Paper', author: 'Ishak', price: 250, stock: 3 }, { id: 6, title: 'English Grammar', author: 'Wren', price: 180, stock: 0 }] },
  '/notifications': { data: { unread: 1, items: [{ id: 1, type: 'live_class', title: 'Live at 8 PM', body: 'Physics live class', is_read: false, created_at: new Date().toISOString() }] } },
  '/live-classes': { data: [{ id: 7, course_id: 1, course_title: 'HSC Physics', title: 'Doubt solving', starts_at: new Date().toISOString(), ends_at: new Date().toISOString(), duration_min: 60, status: 'live', can_join: true, is_mine: true }] },
  '/live-classes/course/1': { data: [] },
  '/wallet': { data: { balance: 1250.5, total_earned: 2000, total_withdrawn: 750, transactions: [{ id: 1, amount: 499, type: 'credit', description: 'Course sale', created_at: new Date().toISOString() }] } },
  '/admin/dashboard': { data: { totalUsers: 120, totalCourses: 14, totalBooks: 30, totalRevenue: 45210, activeToday: 17 } },
  '/admin/users': { data: [{ id: 1, name: 'Rahul Verma', email: 'r@x.com', role: 'student', status: 'active' }, { id: 2, name: 'Admin', email: 'a@x.com', role: 'admin', status: 'active' }] },
  '/admin/reports': { data: [{ id: 1, subject: 'Video not loading', category: 'Technical', description: 'Lesson 2 spins forever', status: 'pending' }] },
  '/teacher-applications': { data: [{ id: 1, user_id: 3, name: 'Nadia', qualification: 'MSc Physics', expertise_area: 'Physics' }] },
  '/certificates/2': { data: { code: 'EDU-7F3K-22', student_name: 'Rahul Verma', course_title: 'Spoken English', instructor_name: 'Aarav', completed_at: '2026-10-01T00:00:00Z', issued_at: '2026-10-01T00:00:00Z', verify_path: '/verify/EDU' } },
};
const seen: string[] = [];
api.defaults.adapter = async (cfg: any) => {
  const path = String(cfg.url);
  seen.push(path);
  const data = fixtures[path];
  if (!data) return Promise.reject(Object.assign(new Error('Network Error'), { config: cfg }));
  return { data, status: 200, statusText: 'OK', headers: {}, config: cfg };
};

jest.mock('../src/auth/AuthContext', () => {
  const role = () => (global as any).__role ?? 'student';
  return { useAuth: () => ({ user: (global as any).__signedOut ? null : { id: 9, name: 'Rahul Verma', email: 'r@x.com', role: role() }, signIn: jest.fn(), signUp: jest.fn(), signOut: jest.fn(), refreshSession: jest.fn(), applySession: jest.fn(), deleteAccount: jest.fn(), booting: false, bootError: false, retryBoot: jest.fn() }) };
});
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useFocusEffect: () => undefined }));

const nav = { navigate: jest.fn(), goBack: jest.fn(), replace: jest.fn() };
const flush = () => new Promise((r) => setTimeout(r, 0));
const textOf = (tree: renderer.ReactTestRenderer) => tree.root.findAllByType(Text).map((n) => [].concat(n.props.children as never).join('')).join(' | ');

const SCREENS: [string, string, any, any?][] = [
  ['student', 'auth/LoginScreen', {}],
  ['student', 'auth/OnboardingScreen', {}],
  ['student', 'auth/RegisterScreen', {}],
  ['student', 'auth/ForgotPasswordScreen', {}],
  ['student', 'auth/ServerScreen', {}],
  ['student', 'student/HomeScreen', {}],
  ['student', 'student/CourseDetailScreen', { id: 1 }],
  ['student', 'student/MyCoursesScreen', {}],
  ['student', 'student/LibraryScreen', {}],
  ['student', 'student/VideoPlayerScreen', { video: course.videos[1], track: true, courseTitle: 'X' }],
  ['student', 'student/CertificateScreen', { courseId: 2 }],
  ['student', 'student/ApplyTeacherScreen', {}],
  ['student', 'live/LiveClassesScreen', {}],
  ['student', 'ProfileScreen', {}],
  ['student', 'NotificationsScreen', {}],
  ['student', 'account/ChangePasswordScreen', {}],
  ['student', 'account/DeleteAccountScreen', {}],
  ['student', 'account/ReportScreen', {}],
  ['teacher', 'teacher/TeacherDashboardScreen', {}],
  ['teacher', 'teacher/TeacherCoursesScreen', {}],
  ['teacher', 'teacher/CreateCourseScreen', {}],
  ['teacher', 'teacher/UploadScreen', { courseId: 1 }],
  ['teacher', 'teacher/WalletScreen', {}],
  ['teacher', 'live/LiveClassesScreen', {}],
  ['teacher', 'live/ScheduleLiveClassScreen', {}],
  ['admin', 'admin/AdminDashboardScreen', {}],
  ['admin', 'admin/AdminUsersScreen', {}],
  ['admin', 'admin/AdminReportsScreen', {}],
];

describe.each(['en', 'bn'] as const)('lang %s', (lang) => {
  test.each(SCREENS)('%s %s renders', async (role, path, params) => {
    (global as any).__role = role;
    setLang(lang);
    const Screen = require(`../src/screens/${path}`).default;
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<ThemeProvider><Screen navigation={nav} route={{ params }} /></ThemeProvider>); });
    await act(async () => { await flush(); await flush(); });
    const txt = textOf(tree);
    expect(txt.length).toBeGreaterThan(0);
    expect(txt).not.toMatch(/Cannot reach the server|Something went wrong/);
    if (lang === 'en' && process.env.SHOW) console.log(path, '=>', txt.slice(0, 300));
    tree.unmount();
  });
});

test('server url normalisation', () => {
  expect(normaliseServerUrl('192.168.0.105')).toBe('http://192.168.0.105:5000/api');
  expect(normaliseServerUrl('192.168.0.105:8080')).toBe('http://192.168.0.105:8080/api');
  expect(normaliseServerUrl('http://192.168.0.105:5000/api')).toBe('http://192.168.0.105:5000/api');
  expect(normaliseServerUrl('https://edu.example.com')).toBe('https://edu.example.com/api');
  expect(normaliseServerUrl('edu.example.com/api/')).toBe('http://edu.example.com/api');
  expect(normaliseServerUrl('bad url')).toBeNull();
  expect(normaliseServerUrl('')).toBeNull();
});
test('taka', () => { expect(taka(1250.5)).toBe('৳1,250.50'); expect(taka(499)).toBe('৳499'); expect(taka('45210')).toBe('৳45,210'); });

describe('whole app navigator', () => {
  test('signed out: first-run intro renders', async () => {
    (global as any).__signedOut = true;
    setLang('en');
    const RootNavigator = require('../src/navigation/RootNavigator').default;
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<ThemeProvider><RootNavigator /></ThemeProvider>); });
    await act(async () => { await flush(); });
    expect(textOf(tree)).toMatch(/Learn from the best/);
    tree.unmount();
    (global as any).__signedOut = false;
  });
  test.each(['student', 'teacher', 'admin'])('%s home + tab bar render', async (role) => {
    (global as any).__role = role;
    setLang('en');
    const RootNavigator = require('../src/navigation/RootNavigator').default;
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<ThemeProvider><RootNavigator /></ThemeProvider>); });
    await act(async () => { await flush(); await flush(); });
    const txt = textOf(tree);
    expect(txt).toMatch(/Profile/);
    tree.unmount();
  });
});

test('opening animation plays and hands over to the app', async () => {
  jest.useFakeTimers();
  const IntroAnimation = require('../src/components/IntroAnimation').default;
  const onDone = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<IntroAnimation ready={false} onDone={onDone} />); });
  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(onDone).not.toHaveBeenCalled(); // waits for the app to be ready
  await act(async () => { tree.update(<IntroAnimation ready onDone={onDone} />); });
  await act(async () => { jest.advanceTimersByTime(2000); });
  expect(onDone).toHaveBeenCalledTimes(1);
  tree.unmount();
  jest.useRealTimers();
});
