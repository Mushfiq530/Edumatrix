import { api } from './client';
import type { AdminStats, Analytics, Book, Certificate, Course, LiveClass, NotificationList, Report, User, Wallet } from './types';

type Session = { token: string; refreshToken: string; user: User };

export const Auth = {
  login: async (email: string, password: string) => (await api.post<Session>('/auth/login', { email, password })).data,
  register: async (name: string, email: string, password: string) =>
    (await api.post<Session>('/auth/register', { name, email, password })).data,
  /** Always succeeds (the server never reveals whether the e-mail has an account). */
  forgotPassword: async (email: string) => (await api.post<{ message: string }>('/auth/forgot-password', { email })).data,
};

export const Account = {
  /** Returns a fresh token pair for THIS device; every other session is signed out. */
  changePassword: async (current_password: string, new_password: string) =>
    (await api.post<Session>('/users/me/password', { current_password, new_password })).data,
  /** Google Play: in-app account deletion. Wrong password -> 403. */
  remove: async (password: string) => (await api.post('/users/me/delete', { password })).data,
};

export const Live = {
  mine: async (range: 'upcoming' | 'past' = 'upcoming') => (await api.get<{ data: LiveClass[] }>('/live-classes', { params: { range } })).data.data,
  forCourse: async (courseId: number) => (await api.get<{ data: LiveClass[] }>(`/live-classes/course/${courseId}`)).data.data,
  schedule: async (b: { course_id: number; title: string; description?: string; starts_at: string; duration_min: number; join_url?: string }) =>
    (await api.post('/live-classes', b)).data,
  cancel: async (id: number, reason?: string) => (await api.post(`/live-classes/${id}/cancel`, { reason })).data,
  start: async (id: number) => (await api.post(`/live-classes/${id}/start`)).data,
  end: async (id: number) => (await api.post(`/live-classes/${id}/end`)).data,
  /** Records attendance and returns the meeting link; the link is never in any list for students. */
  join: async (id: number) => (await api.post<{ data: { join_url: string } }>(`/live-classes/${id}/join`)).data.data,
};

export const Courses = {
  list: async (search?: string, category_id?: number) =>
    (await api.get<{ data: Course[] }>('/courses', { params: { search, category_id } })).data.data,
  mine: async () => (await api.get<{ data: Course[] }>('/courses', { params: { mine: true } })).data.data,
  get: async (id: number) => (await api.get<{ data: Course }>(`/courses/${id}`)).data.data,
  create: async (b: { title: string; description: string; price: number; category_id: number; difficulty: string }) =>
    (await api.post('/courses', b)).data,
  update: async (id: number, b: Record<string, unknown>) => (await api.put(`/courses/${id}`, b)).data,
  remove: async (id: number) => (await api.delete(`/courses/${id}`)).data,
};
export const Categories = {
  list: async () => (await api.get<{ data: { id: number; name: string }[] }>('/courses/categories')).data.data,
};
export const Enrollments = {
  enroll: async (course_id: number) => (await api.post('/enrollments', { course_id })).data,
};
export const Videos = {
  add: async (b: { course_id: number; title: string; video_url: string; duration_min?: number }) => (await api.post('/videos', b)).data,
  remove: async (id: number) => (await api.delete(`/videos/${id}`)).data,
};
export const Watch = {
  record: async (video_id: number, progress: number) => (await api.post('/watch-history', { video_id, progress })).data,
};
export const Books = {
  list: async (search?: string) => (await api.get<{ data: Book[] }>('/books', { params: { search } })).data.data,
  purchase: async (book_id: number) => (await api.post('/books/purchase', { book_id })).data,
};
export const Me = {
  analytics: async () => (await api.get<{ data: Analytics }>('/users/me/analytics')).data.data,
};
export const Reports = {
  submit: async (b: { subject: string; description: string; category?: string }) => (await api.post('/reports', b)).data,
};
export const TeacherApplications = {
  submit: async (qualification: string, expertise_area: string) =>
    (await api.post('/teacher-applications', { qualification, expertise_area })).data,
  list: async (status?: string) => (await api.get<{ data: any[] }>('/teacher-applications', { params: { status } })).data.data,
  decide: async (id: number, decision: 'approved' | 'rejected') => (await api.put(`/teacher-applications/${id}`, { decision })).data,
};
export const Admin = {
  stats: async () => (await api.get<{ data: AdminStats }>('/admin/dashboard')).data.data,
  users: async (role?: string, status?: string) => (await api.get<{ data: User[] }>('/admin/users', { params: { role, status } })).data.data,
  setUserStatus: async (id: number, status: 'active' | 'blocked') => (await api.put(`/admin/users/${id}/status`, { status })).data,
  reports: async (status?: string) => (await api.get<{ data: Report[] }>('/admin/reports', { params: { status } })).data.data,
  setReportStatus: async (id: number, status: string, admin_notes?: string) => (await api.put(`/admin/reports/${id}`, { status, admin_notes })).data,
};
export const WalletApi = {
  get: async () => (await api.get<{ data: Wallet }>('/wallet')).data.data,
};
export const Notifications = {
  list: async () => (await api.get<{ data: NotificationList }>('/notifications')).data.data,
  markRead: async (id?: number) => (await api.put('/notifications/read', id === undefined ? {} : { id })).data,
  registerDevice: async (token: string) => (await api.post('/notifications/devices', { token, platform: 'android' })).data,
  unregisterDevice: async (token: string) => (await api.delete(`/notifications/devices/${encodeURIComponent(token)}`)).data,
};
export const Certificates = {
  get: async (courseId: number) => (await api.get<{ data: Certificate }>(`/certificates/${courseId}`)).data.data,
};
