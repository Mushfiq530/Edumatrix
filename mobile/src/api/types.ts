export type Role = 'student' | 'teacher' | 'admin';
export interface User { id: number; name: string; email?: string; role: Role; status?: string }
export interface Course {
  id: number; title: string; description?: string; price: number | string; difficulty?: string;
  rating?: number | string; instructor_name?: string; status?: string;
  category?: string | null; category_id?: number; duration_hours?: number | string | null;
  is_enrolled?: number | boolean; completed?: number | boolean; can_watch?: number | boolean; progress?: number | string;
  videos?: Video[];
}
export interface Video { id: number; title: string; video_url: string | null; duration_min: number; lesson_order: number; watched_progress?: number | string | null }
export interface Book { id: number; title: string; author?: string; price: number | string; stock?: number; category_id?: number }
export interface Analytics {
  enrolledCourses: number; completedCourses: number; avgProgress: number;
  booksPurchased: number; totalSpent: number; courses: Course[]; purchases: Book[];
}
export interface AdminStats { totalUsers: number; totalCourses: number; totalBooks: number; totalRevenue: number; activeToday: number }
export interface Report { id: number; subject: string; category?: string; description: string; status: string; admin_notes?: string | null }
export interface WalletTransaction { id: number; amount: number; type: 'credit' | 'debit'; description?: string | null; created_at: string }
export interface Wallet { balance: number; total_earned: number; total_withdrawn: number; transactions: WalletTransaction[] }
export interface AppNotification { id: number; type: string; title: string; body: string; is_read: boolean; created_at: string }
export interface NotificationList { unread: number; items: AppNotification[] }
export interface Certificate {
  code: string; student_name: string; course_title: string; instructor_name: string;
  completed_at: string; issued_at: string; verify_path: string;
}

export type LiveStatus = 'scheduled' | 'live' | 'ended' | 'cancelled' | 'missed';
export interface LiveClass {
  id: number; course_id: number; course_title?: string; title: string; description?: string | null;
  starts_at: string; ends_at: string; duration_min: number; status: LiveStatus;
  /** true only while the join window is open for an enrolled student / owner */
  can_join: boolean; is_mine?: boolean;
  /** only ever present for the owner / admin */
  join_url?: string | null; cancel_reason?: string | null; attendees?: number | null;
}
