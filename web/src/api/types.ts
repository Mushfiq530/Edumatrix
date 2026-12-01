export type Role = 'student' | 'teacher' | 'admin';
export type UserStatus = 'active' | 'blocked';

export interface User {
  id: number;
  name: string;
  email?: string;
  role: Role;
  status?: UserStatus;
}

export interface Video {
  id: number;
  title: string;
  video_url: string | null;
  duration_min: number | string;
  lesson_order: number;
  watched_progress?: number | string | null;
}

export interface Course {
  id: number;
  title: string;
  description?: string;
  price: number | string;
  difficulty?: string;
  rating?: number | string;
  instructor_name?: string;
  status?: string;
  category_id?: number;
  category_name?: string;
  is_enrolled?: number | boolean;
  completed?: number | boolean;
  can_watch?: number | boolean;
  progress?: number | string;
  videos?: Video[];
}

export interface Book {
  id: number;
  title: string;
  author?: string;
  price: number | string;
  stock?: number;
  category_id?: number;
  category_name?: string;
  cover_url?: string | null;
}

export interface Category { id: number; name: string; }
export interface Session { token: string; refreshToken?: string; user: User; }
export interface RefreshSession { token: string; user: User; }

export interface Analytics {
  enrolledCourses: number;
  completedCourses: number;
  avgProgress: number | string;
  booksPurchased: number;
  totalSpent: number | string;
  courses: Course[];
  purchases: Array<{ id?: number; book_id?: number; title?: string; amount?: number | string; purchased_at?: string }>;
}

export interface Notification {
  id: number;
  type: 'new_lesson' | 'application_decision' | 'report_status' | string;
  title: string;
  body: string;
  is_read: boolean | number;
  created_at: string;
}
export interface NotificationResponse { unread: number; items: Notification[]; }
export interface Certificate {
  code: string;
  student_name: string;
  course_title: string;
  instructor_name: string;
  completed_at: string;
  issued_at: string;
  verify_path?: string;
}
export interface Verification {
  valid: boolean;
  student_name: string;
  course_title: string;
  instructor_name: string;
  completed_at: string;
  issued_at: string;
}
export interface TeacherApplication {
  id: number;
  qualification: string;
  expertise_area: string;
  status: 'pending' | 'approved' | 'rejected' | string;
  created_at?: string;
}
export interface Report {
  id: number;
  subject: string;
  description: string;
  category?: string;
  status: 'pending' | 'in_review' | 'resolved' | string;
  admin_notes?: string;
  created_at?: string;
  user_name?: string;
}
export interface Wallet {
  balance: number | string;
  total_earned: number | string;
  total_withdrawn: number | string;
  transactions: Array<{ id: number; amount: number | string; type: 'credit' | 'debit'; description: string; created_at: string }>;
}
export interface AdminDashboard { totalUsers: number; totalCourses: number; totalBooks: number; totalRevenue: number | string; activeToday: number; }
export interface Enrollment { id: number; course_id: number; progress: number | string; }
export interface MeProfile extends User { enrollments?: Enrollment[]; purchases?: Analytics['purchases']; }
export interface ApiErrorShape { success?: boolean; message?: string; }

export const asNumber = (value: unknown, fallback = 0): number => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};
export const asBool = (value: unknown): boolean => value === true || value === 1 || value === '1';
