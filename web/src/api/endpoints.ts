import { api, unwrap } from './client';
import type { AdminDashboard, Analytics, Book, Category, Certificate, Course, MeProfile, NotificationResponse, RefreshSession, Report, Session, TeacherApplication, Verification, Wallet } from './types';

const data = <T,>(response: { data: unknown }) => unwrap<T>(response.data);

export const authApi = {
  login: async (body: { email: string; password: string }) => data<Session>(await api.post('/auth/login', body)),
  register: async (body: { name: string; email: string; password: string }) => data<Session>(await api.post('/auth/register', body)),
  refresh: async (refreshToken: string) => data<RefreshSession>(await api.post('/auth/refresh', { refreshToken })),
};

export const catalogApi = {
  courses: async (params?: { search?: string; category_id?: number | string; mine?: boolean }) => data<Course[]>(await api.get('/courses', { params })),
  categories: async () => data<Category[]>(await api.get('/courses/categories')),
  course: async (id: number | string) => data<Course>(await api.get(`/courses/${id}`)),
  books: async (params?: { search?: string; category_id?: number | string; sort?: string }) => data<Book[]>(await api.get('/books', { params })),
  verify: async (code: string) => data<Verification>(await api.get(`/verify/${encodeURIComponent(code)}`)),
};

export const learningApi = {
  enroll: async (course_id: number) => data<{ id: number; course_id: number; progress: number | string }>(await api.post('/enrollments', { course_id })),
  watch: async (body: { video_id: number; progress: number }) => data<{ course_id: number; video_id: number; course_progress: number | string }>(await api.post('/watch-history', body)),
  analytics: async () => data<Analytics>(await api.get('/users/me/analytics')),
  me: async () => data<MeProfile>(await api.get('/users/me')),
  purchaseBook: async (book_id: number) => data<{ purchaseId: number; amount: number | string }>(await api.post('/books/purchase', { book_id })),
  reports: async () => data<Report[]>(await api.get('/reports/user/me')),
  createReport: async (body: { subject: string; description: string; category?: string }) => data<{ id: number }>(await api.post('/reports', body)),
  notifications: async () => data<NotificationResponse>(await api.get('/notifications')),
  markNotificationRead: async (id?: number) => { await api.put('/notifications/read', id ? { id } : {}); },
  certificate: async (courseId: number) => data<Certificate>(await api.get(`/certificates/${courseId}`)),
  certificatePdf: async (courseId: number) => (await api.get(`/certificates/${courseId}/pdf`, { responseType: 'blob' })).data as Blob,
};

export const teacherApi = {
  applications: async () => data<TeacherApplication[]>(await api.get('/teacher-applications')),
  apply: async (body: { qualification: string; expertise_area: string }) => data<{ id: number }>(await api.post('/teacher-applications', body)),
  courses: async () => data<Course[]>(await api.get('/courses', { params: { mine: true } })),
  createCourse: async (body: { title: string; description: string; price: number; category_id: number; difficulty: string }) => data<Course>(await api.post('/courses', body)),
  updateCourse: async (id: number, body: Partial<Course>) => data<Course>(await api.put(`/courses/${id}`, body)),
  deleteCourse: async (id: number) => { await api.delete(`/courses/${id}`); },
  addVideo: async (body: { course_id: number; title: string; video_url: string; duration_min?: number }) => data<{ id: number; lesson_order: number }>(await api.post('/videos', body)),
  deleteVideo: async (id: number) => { await api.delete(`/videos/${id}`); },
  wallet: async () => data<Wallet>(await api.get('/wallet')),
};

export const adminApi = {
  dashboard: async () => data<AdminDashboard>(await api.get('/admin/dashboard')),
  users: async (params?: { role?: string; status?: string }) => data<MeProfile[]>(await api.get('/admin/users', { params })),
  setUserStatus: async (id: number, status: 'active' | 'blocked') => data<MeProfile>(await api.put(`/admin/users/${id}/status`, { status })),
  reports: async (status?: string) => data<Report[]>(await api.get('/admin/reports', { params: { status } })),
  updateReport: async (id: number, body: { status: string; admin_notes?: string }) => data<Report>(await api.put(`/admin/reports/${id}`, body)),
  applications: async (status?: string) => data<TeacherApplication[]>(await api.get('/teacher-applications', { params: { status } })),
  decideApplication: async (id: number, decision: 'approved' | 'rejected') => data<TeacherApplication>(await api.put(`/teacher-applications/${id}`, { decision })),
};
