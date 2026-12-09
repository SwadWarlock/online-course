// Backend javoblari (faqat kerakli maydonlar)

export interface Category {
  id: string;
  slug: string;
  name: string;
}

export interface Rating {
  /** O'rtacha (1 xonali kasr), sharh bo'lmasa null */
  average: number | null;
  count: number;
}

export interface CourseSummary {
  rating: Rating;
  id: string;
  slug: string;
  title: string;
  price: number;
  language: string;
  category: { slug: string; name: string } | null;
  teacherName: string | null;
  coverUrl: string | null;
  publishedAt: string | null;
}

export interface CourseList {
  items: CourseSummary[];
  nextCursor: string | null;
}

export interface CatalogLesson {
  id: string;
  title: string;
  type: "VIDEO" | "TEXT" | "FILE" | "QUIZ";
  durationSec: number | null;
  isFreePreview: boolean;
}

export interface CourseDetail {
  rating: Rating;
  id: string;
  slug: string;
  title: string;
  description: string | null;
  price: number;
  language: string;
  coverUrl: string | null;
  category: { slug: string; name: string } | null;
  teacher: { name: string | null; bio: string | null };
  modules: { id: string; title: string; lessons: CatalogLesson[] }[];
}

export interface Me {
  id: string;
  phone: string;
  name: string | null;
  role: "STUDENT" | "TEACHER" | "ADMIN";
  /** Hamyondagi balans, so'm */
  balance: number;
}

export interface Progress {
  completedLessons: number;
  totalLessons: number;
  percent: number;
}

export interface MyCourse {
  certificateCode: string | null;
  coverUrl: string | null;
  courseId: string;
  slug: string;
  title: string;
  teacherName: string | null;
  enrolledAt: string;
  completedAt: string | null;
  progress: Progress;
}

export type LessonType = "VIDEO" | "TEXT" | "FILE" | "QUIZ";

export interface LearnLesson {
  id: string;
  title: string;
  type: LessonType;
  fileName: string | null;
  fileSize: number | null;
  hasQuiz: boolean;
  position: number;
  content: string | null;
  durationSec: number | null;
  isFreePreview: boolean;
  hasVideo: boolean;
  progress: { watchedSec: number; completed: boolean } | null;
}

export interface LearnCourse {
  certificateCode: string | null;
  id: string;
  slug: string;
  title: string;
  description: string | null;
  progress: Progress | null;
  modules: { id: string; title: string; lessons: LearnLesson[] }[];
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// ───────── Ustoz paneli ─────────

export type CourseStatus = "DRAFT" | "IN_REVIEW" | "PUBLISHED" | "ARCHIVED";
export type VideoStatus = "UPLOADED" | "PROCESSING" | "READY" | "FAILED";

export interface TeacherProfile {
  status: "PENDING" | "APPROVED" | "REJECTED";
  bio: string | null;
  plan: "START" | "PRO" | "BUSINESS";
  referralCode: string;
  rejectionReason: string | null;
  createdAt: string;
}

export interface TeacherCourse {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  price: number;
  language: string;
  coverUrl: string | null;
  categoryId: string | null;
  status: CourseStatus;
  rejectionReason: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EditLesson {
  id: string;
  title: string;
  type: LessonType;
  fileName: string | null;
  fileSize: number | null;
  hasQuiz: boolean;
  position: number;
  content: string | null;
  durationSec: number | null;
  isFreePreview: boolean;
  video: { status: VideoStatus; error: string | null; queueAhead: number | null } | null;
}

export interface EditCourse extends TeacherCourse {
  modules: { id: string; title: string; position: number; lessons: EditLesson[] }[];
}

export interface Earnings {
  balance: number;
  onHold: number;
  reserved: number;
  available: number;
  holdDays: number;
  minPayout: number;
  salesCount: number;
  recentSales: { orderId: string; course: string; amount: number; commissionBps: number; yourShare: number; paidAt: string | null }[];
}

export interface PayoutRow {
  id: string;
  amount: number;
  status: "REQUESTED" | "PAID" | "REJECTED";
  requestedAt: string;
  processedAt: string | null;
  rejectionReason: string | null;
  externalRef: string | null;
}

// ───────── Admin paneli ─────────

export interface AdminTeacherRow {
  userId: string;
  phone: string;
  name: string | null;
  bio: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
}

export interface AdminCourseRow extends TeacherCourse {
  teacher: { id: string; name: string | null; phone: string };
  moduleCount: number;
}

export interface AdminPayoutRow extends PayoutRow {
  destination: string;
  teacher: { id: string; name: string | null; phone: string };
}

export interface AdminOrderRow {
  id: string;
  amount: number;
  status: "PENDING" | "PAID" | "FAILED" | "REFUNDED";
  provider: string;
  commissionBps: number;
  createdAt: string;
  paidAt: string | null;
  student: { name: string | null; phone: string };
  course: string;
  teacherName: string | null;
}

// ───────── Hamyon ─────────

export interface PaymentInfo {
  configured: boolean;
  card: { number: string; holder: string; bank: string };
  note: string;
  min: number;
  max: number;
}

export interface TopUpRow {
  id: string;
  amount: number;
  creditedAmount: number | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  note: string | null;
  rejectionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface AdminTopUpRow extends TopUpRow {
  user: { name: string | null; phone: string };
}

export type PlanName = "START" | "PRO" | "BUSINESS";

export interface PlanInfo {
  plan: PlanName;
  monthlyPrice: number;
  marketplaceBps: number;
  teacherLinkBps: number;
  periodDays: number;
}

export interface SubscriptionInfo {
  plan: PlanName;
  planUntil: string | null;
  history: { id: string; plan: PlanName; price: number; startsAt: string; endsAt: string }[];
}

export interface ReviewList {
  rating: Rating;
  items: { id: string; rating: number; comment: string | null; author: string; createdAt: string }[];
  nextCursor: string | null;
}

export interface MyReview {
  canReview: boolean;
  review: { id: string; rating: number; comment: string | null; hidden: boolean } | null;
}

export interface AdminReviewRow {
  id: string;
  rating: number;
  comment: string | null;
  hidden: boolean;
  createdAt: string;
  author: string | null;
  phone: string;
  course: string;
  slug: string;
}

// ───────── Test darslari ─────────

export interface StudentQuiz {
  passPercent: number;
  questions: { id: string; text: string; options: { id: string; text: string }[] }[];
  canAttempt: boolean;
  attempts: { scorePercent: number; passed: boolean; createdAt: string }[];
  bestPercent: number;
  passed: boolean;
}

export interface QuizResult {
  scorePercent: number;
  passed: boolean;
  correctCount: number;
  total: number;
  passPercent: number;
  results: { questionId: string; correct: boolean }[];
  correctOptionIds?: Record<string, string>;
}

export interface TeacherQuiz {
  passPercent: number;
  questions: { text: string; options: { text: string }[]; correctIndex: number }[];
}

export interface CertificateInfo {
  code: string;
  studentName: string;
  courseTitle: string;
  teacherName: string;
  issuedAt: string;
  courseSlug: string | null;
}
