import { useSyncExternalStore } from 'react';
import { getPrefs, savePrefs } from './prefs/prefs';

// Wording follows the web app (web/src/lib/i18n.tsx) so both feel like one product.
export type Lang = 'en' | 'bn';
const en = {
  appName: 'EduMatrix', tagline: 'Learn locally. Think globally.',
  home: 'Home', myCourses: 'My Courses', library: 'Library', profile: 'Profile', dashboard: 'Dashboard', live: 'Live',
  upload: 'Upload', wallet: 'Wallet', users: 'Users', reports: 'Reports', courses: 'Courses',
  signIn: 'Sign in', register: 'Create account', logout: 'Sign out', retry: 'Try again', empty: 'Nothing here yet',
  emptyBody: 'Your next learning milestone starts with one small step.', language: 'Language', theme: 'Theme',
  light: 'Light', dark: 'Dark', system: 'System', english: 'English', bangla: 'বাংলা',
  welcomeBack: 'Welcome back', signInToContinue: 'Sign in to continue your learning journey.',
  email: 'Email address', password: 'Password', name: 'Full name', forgotPassword: 'Forgot password?',
  noAccount: 'New to EduMatrix?', haveAccount: 'Already have an account?', createAccountHint: 'Join a local learning community built for momentum.',
  passwordHint: '8+ characters, at most 72 bytes (a Bangla letter counts as 3).',
  server: 'Server', serverAddress: 'Server address', serverHint: 'Your PC\'s IPv4 address from ipconfig, e.g. 192.168.0.105. Port 5000 and /api are added for you.',
  testConnection: 'Test & save', serverOk: 'Connected', serverFail: 'Cannot reach the server at this address.', saved: 'Saved',
  demoAccounts: 'Demo accounts', student: 'Student', teacher: 'Teacher', admin: 'Admin',
  onboardingOne: 'Learn from the best around you.', onboardingOneBody: 'Courses by local teachers, in English and Bangla.',
  onboardingTwo: 'Build a calm, consistent habit.', onboardingTwoBody: 'Short lessons, live classes and progress that keeps you going.',
  onboardingThree: 'Progress that feels like yours.', onboardingThreeBody: 'Finish a course and earn a certificate anyone can verify.',
  skip: 'Skip', next: 'Next', getStarted: 'Get started',
  goodMorning: 'Good morning', goodAfternoon: 'Good afternoon', goodEvening: 'Good evening',
  keepGoing: 'Keep your momentum going.', searchPlaceholder: 'Search courses or topics', continueLearning: 'Continue learning',
  explore: 'Explore courses', allCourses: 'All courses', popular: 'Popular now', free: 'Free', enrolled: 'Enrolled',
  completed: 'Completed', inProgress: 'In progress', progress: 'Progress', avgProgress: 'Average progress',
  lessons: 'Lessons', lesson: 'Lesson', min: 'min', noLessons: 'No lessons yet.', enrollToWatch: 'Enroll to watch',
  enrollFree: 'Enroll for free', enrollFor: 'Enroll for', instructor: 'Instructor', difficulty: 'Level', rating: 'Rating',
  aboutCourse: 'About this course', watched: 'Watched', markWatched: 'Mark lesson as watched', paidSoon: 'Paid courses are coming soon. Try a free course for now.',
  viewCertificate: 'View certificate', certificate: 'Certificate', certOfCompletion: 'Certificate of completion',
  certifies: 'This certifies that', completedCourse: 'has successfully completed', completedOn: 'Completed on', shareCert: 'Share certificate',
  verifyCode: 'Verification code',
  books: 'Books', buy: 'Buy', outOfStock: 'Out of stock', testPurchase: 'Test mode, no payment is taken.', purchased: 'Added to your library',
  liveClasses: 'Live classes', liveNow: 'LIVE NOW', join: 'Join', joinNow: 'Join now', joinSoon: 'Opens 10 minutes before start',
  startClass: 'Start class', endClass: 'End class', cancelClass: 'Cancel class', scheduleLive: 'Schedule a live class', schedule: 'Schedule',
  noLive: 'No upcoming live classes', noLiveBody: 'When a teacher schedules a class for your courses it shows up here.',
  notifications: 'Notifications', markAllRead: 'Mark all read', noNotifications: 'You are all caught up.',
  applyTeach: 'Apply to teach', applyTeachBody: 'Share your knowledge with learners across Bangladesh.', qualification: 'Qualification', expertise: 'Area of expertise',
  submit: 'Submit', refreshRole: 'Refresh my role', changePassword: 'Change password', deleteAccount: 'Delete account',
  reportProblem: 'Report a problem', subject: 'Subject', description: 'Description', sendReport: 'Send report', reportSent: 'Thanks. Your report is in the queue.',
  account: 'Account', preferences: 'Preferences', support: 'Support', dangerZone: 'Danger zone',
  hello: 'Hello', yourCourses: 'Your courses', published: 'Published', drafts: 'Drafts', draft: 'Draft', archived: 'Archived',
  newCourse: 'New course', createCourse: 'Create course', title: 'Title', price: 'Price (Tk, 0 = free)', category: 'Category',
  publish: 'Publish', unpublish: 'Unpublish', delete: 'Delete', cancel: 'Cancel', confirm: 'Confirm',
  addLesson: 'Add a lesson', chooseCourse: 'Choose a course', lessonTitle: 'Lesson title', videoUrl: 'Video link (YouTube or https)',
  duration: 'Duration (minutes)', saveLesson: 'Save lesson', quickActions: 'Quick actions',
  balance: 'Available balance', totalEarned: 'Total earned', withdrawn: 'Withdrawn', recentActivity: 'Recent activity',
  noTransactions: 'No earnings yet', noTransactionsBody: 'Your wallet updates when paid courses launch.',
  totalUsers: 'Total users', totalCourses: 'Total courses', totalBooks: 'Total books', totalRevenue: 'Revenue', activeToday: 'Active today',
  overview: 'Platform overview', all: 'All', block: 'Block', unblock: 'Unblock', active: 'Active', blocked: 'Blocked',
  applications: 'Applications', approve: 'Approve', reject: 'Reject', inReview: 'In review', resolve: 'Resolve', pending: 'Pending', resolved: 'Resolved',
  noReports: 'No reports yet', noApplications: 'No pending teacher applications', noUsers: 'No users match these filters.',
  beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', back: 'Back', search: 'Search',
  cannotReach: 'Cannot reach the server. Your session is kept. Check the Wi-Fi and server, then try again.', changeServer: 'Change server',
} as const;
export type Key = keyof typeof en;

const bn: Record<Key, string> = {
  appName: 'EduMatrix', tagline: 'স্থানীয়ভাবে শিখুন। বিশ্বজুড়ে ভাবুন।',
  home: 'হোম', myCourses: 'আমার কোর্স', library: 'লাইব্রেরি', profile: 'প্রোফাইল', dashboard: 'ড্যাশবোর্ড', live: 'লাইভ',
  upload: 'আপলোড', wallet: 'ওয়ালেট', users: 'ব্যবহারকারী', reports: 'রিপোর্ট', courses: 'কোর্স',
  signIn: 'সাইন ইন', register: 'অ্যাকাউন্ট খুলুন', logout: 'সাইন আউট', retry: 'আবার চেষ্টা করুন', empty: 'এখানে এখনও কিছু নেই',
  emptyBody: 'একটি ছোট পদক্ষেপই আপনার পরের শেখার মাইলফলক শুরু করবে।', language: 'ভাষা', theme: 'থিম',
  light: 'লাইট', dark: 'ডার্ক', system: 'সিস্টেম', english: 'English', bangla: 'বাংলা',
  welcomeBack: 'আবার স্বাগতম', signInToContinue: 'শেখার যাত্রা চালাতে লগ ইন করুন।',
  email: 'ইমেইল ঠিকানা', password: 'পাসওয়ার্ড', name: 'পুরো নাম', forgotPassword: 'পাসওয়ার্ড ভুলে গেছেন?',
  noAccount: 'EduMatrix-এ নতুন?', haveAccount: 'ইতিমধ্যে অ্যাকাউন্ট আছে?', createAccountHint: 'নিয়মিত শেখার জন্য স্থানীয় কমিউনিটিতে যোগ দিন।',
  passwordHint: 'কমপক্ষে ৮ অক্ষর, সর্বোচ্চ ৭২ বাইট (একটি বাংলা অক্ষর ৩ বাইট)।',
  server: 'সার্ভার', serverAddress: 'সার্ভারের ঠিকানা', serverHint: 'ipconfig থেকে আপনার পিসির IPv4 ঠিকানা, যেমন 192.168.0.105। পোর্ট 5000 ও /api নিজে থেকেই যোগ হবে।',
  testConnection: 'যাচাই করে সেভ করুন', serverOk: 'সংযুক্ত হয়েছে', serverFail: 'এই ঠিকানায় সার্ভার পাওয়া যাচ্ছে না।', saved: 'সেভ হয়েছে',
  demoAccounts: 'ডেমো অ্যাকাউন্ট', student: 'শিক্ষার্থী', teacher: 'শিক্ষক', admin: 'অ্যাডমিন',
  onboardingOne: 'আপনার আশেপাশের সেরাদের কাছ থেকে শিখুন।', onboardingOneBody: 'স্থানীয় শিক্ষকদের কোর্স, ইংরেজি ও বাংলায়।',
  onboardingTwo: 'শান্ত, নিয়মিত শেখার অভ্যাস তৈরি করুন।', onboardingTwoBody: 'ছোট লেসন, লাইভ ক্লাস আর অগ্রগতি যা আপনাকে এগিয়ে রাখে।',
  onboardingThree: 'আপনার অগ্রগতি, আপনার মতো করে।', onboardingThreeBody: 'কোর্স শেষ করে যাচাইযোগ্য সার্টিফিকেট নিন।',
  skip: 'এড়িয়ে যান', next: 'পরবর্তী', getStarted: 'শুরু করুন',
  goodMorning: 'শুভ সকাল', goodAfternoon: 'শুভ অপরাহ্ন', goodEvening: 'শুভ সন্ধ্যা',
  keepGoing: 'আপনার শেখার গতি ধরে রাখুন।', searchPlaceholder: 'কোর্স বা বিষয় খুঁজুন', continueLearning: 'শেখা চালিয়ে যান',
  explore: 'কোর্স দেখুন', allCourses: 'সব কোর্স', popular: 'জনপ্রিয় কোর্স', free: 'ফ্রি', enrolled: 'ভর্তি',
  completed: 'সম্পন্ন', inProgress: 'চলমান', progress: 'অগ্রগতি', avgProgress: 'গড় অগ্রগতি',
  lessons: 'লেসন', lesson: 'লেসন', min: 'মিনিট', noLessons: 'এখনো কোনো লেসন নেই।', enrollToWatch: 'দেখতে ভর্তি হন',
  enrollFree: 'ফ্রিতে ভর্তি', enrollFor: 'ভর্তি হন', instructor: 'ইন্সট্রাক্টর', difficulty: 'স্তর', rating: 'রেটিং',
  aboutCourse: 'কোর্স সম্পর্কে', watched: 'দেখা হয়েছে', markWatched: 'দেখা হয়েছে হিসেবে চিহ্নিত করুন', paidSoon: 'পেইড কোর্স শিগগিরই আসছে। আপাতত একটি ফ্রি কোর্স দেখুন।',
  viewCertificate: 'সার্টিফিকেট দেখুন', certificate: 'সার্টিফিকেট', certOfCompletion: 'সমাপ্তি সার্টিফিকেট',
  certifies: 'এই মর্মে প্রত্যয়ন করা যাচ্ছে যে', completedCourse: 'সফলভাবে সম্পন্ন করেছেন', completedOn: 'সম্পন্ন হয়েছে', shareCert: 'সার্টিফিকেট শেয়ার',
  verifyCode: 'যাচাই কোড',
  books: 'বই', buy: 'কিনুন', outOfStock: 'স্টক শেষ', testPurchase: 'টেস্ট মোড, কোনো টাকা কাটা হয় না।', purchased: 'আপনার লাইব্রেরিতে যোগ হয়েছে',
  liveClasses: 'লাইভ ক্লাস', liveNow: 'এখন লাইভ', join: 'যোগ দিন', joinNow: 'এখনই যোগ দিন', joinSoon: 'শুরুর ১০ মিনিট আগে খুলবে',
  startClass: 'ক্লাস শুরু', endClass: 'ক্লাস শেষ', cancelClass: 'ক্লাস বাতিল', scheduleLive: 'লাইভ ক্লাস নির্ধারণ', schedule: 'নির্ধারণ করুন',
  noLive: 'কোনো আসন্ন লাইভ ক্লাস নেই', noLiveBody: 'আপনার কোর্সে শিক্ষক ক্লাস দিলে এখানে দেখা যাবে।',
  notifications: 'নোটিফিকেশন', markAllRead: 'সব পড়া হয়েছে', noNotifications: 'সব আপডেট দেখা হয়ে গেছে।',
  applyTeach: 'শিক্ষক হতে আবেদন', applyTeachBody: 'সারা বাংলাদেশের শিক্ষার্থীদের সাথে আপনার জ্ঞান ভাগ করুন।', qualification: 'যোগ্যতা', expertise: 'দক্ষতার ক্ষেত্র',
  submit: 'জমা দিন', refreshRole: 'আমার রোল রিফ্রেশ করুন', changePassword: 'পাসওয়ার্ড পরিবর্তন', deleteAccount: 'অ্যাকাউন্ট মুছুন',
  reportProblem: 'সমস্যা জানান', subject: 'বিষয়', description: 'বর্ণনা', sendReport: 'রিপোর্ট পাঠান', reportSent: 'ধন্যবাদ, আপনার রিপোর্ট কিউতে আছে।',
  account: 'অ্যাকাউন্ট', preferences: 'পছন্দসমূহ', support: 'সহায়তা', dangerZone: 'সতর্কতা',
  hello: 'হ্যালো', yourCourses: 'আপনার কোর্স', published: 'পাবলিশড', drafts: 'ড্রাফট', draft: 'ড্রাফট', archived: 'আর্কাইভড',
  newCourse: 'নতুন কোর্স', createCourse: 'কোর্স তৈরি', title: 'শিরোনাম', price: 'দাম (টাকা, ০ = ফ্রি)', category: 'ক্যাটেগরি',
  publish: 'পাবলিশ', unpublish: 'আনপাবলিশ', delete: 'ডিলিট', cancel: 'বাতিল', confirm: 'নিশ্চিত করুন',
  addLesson: 'লেসন যোগ করুন', chooseCourse: 'কোর্স বাছুন', lessonTitle: 'লেসনের শিরোনাম', videoUrl: 'ভিডিও লিংক (YouTube বা https)',
  duration: 'সময় (মিনিট)', saveLesson: 'লেসন সেভ করুন', quickActions: 'দ্রুত কাজ',
  balance: 'ব্যালেন্স', totalEarned: 'মোট আয়', withdrawn: 'উত্তোলিত', recentActivity: 'সাম্প্রতিক লেনদেন',
  noTransactions: 'এখনও আয় নেই', noTransactionsBody: 'পেইড কোর্স চালু হলে ওয়ালেট আপডেট হবে।',
  totalUsers: 'মোট ব্যবহারকারী', totalCourses: 'মোট কোর্স', totalBooks: 'মোট বই', totalRevenue: 'মোট আয়', activeToday: 'আজ সক্রিয়',
  overview: 'প্ল্যাটফর্ম সারসংক্ষেপ', all: 'সব', block: 'ব্লক', unblock: 'আনব্লক', active: 'সক্রিয়', blocked: 'ব্লক করা',
  applications: 'আবেদন', approve: 'অনুমোদন', reject: 'প্রত্যাখ্যান', inReview: 'পর্যালোচনায়', resolve: 'সমাধান', pending: 'অপেক্ষমাণ', resolved: 'সমাধান হয়েছে',
  noReports: 'এখনও কোনো রিপোর্ট নেই', noApplications: 'কোনো অপেক্ষমাণ শিক্ষক আবেদন নেই', noUsers: 'এই ফিল্টারে কোনো ব্যবহারকারী নেই।',
  beginner: 'বিগিনার', intermediate: 'ইন্টারমিডিয়েট', advanced: 'অ্যাডভান্সড', back: 'ফিরে যান', search: 'খুঁজুন',
  cannotReach: 'সার্ভারে পৌঁছানো যাচ্ছে না। আপনার সেশন রাখা আছে। ওয়াই-ফাই ও সার্ভার দেখে আবার চেষ্টা করুন।', changeServer: 'সার্ভার বদলান',
};
const dict: Record<Lang, Record<Key, string>> = { en, bn };

let lang: Lang = 'en';
const subs = new Set<() => void>();
/** Call once after prefs are loaded. */
export const initLang = () => { lang = getPrefs().lang ?? 'en'; };
export const setLang = (l: Lang) => { lang = l; savePrefs({ lang: l }); subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const getLang = () => lang;
export const useLang = (): Lang => useSyncExternalStore(subscribe, getLang);
export const tr = (key: Key) => dict[lang][key];
export function useT() { const l = useLang(); return (key: Key) => dict[l][key]; }
/** Bangla digits for numbers shown in Bangla UI. */
export function useNum() {
  const l = useLang();
  return (n: number | string) => (l === 'bn' ? String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]) : String(n));
}
