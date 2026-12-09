export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export type TabType = 'admissions' | 'courses';

export interface StudentProfile {
  rollNo: string;
  grade: string;
  section?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  feeStatus?: 'PAID' | 'PARTIAL' | 'PENDING' | 'OVERDUE';
  ipAddress: string;
}

export interface UserSession {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  studentDetails?: StudentProfile;
}

export type AuthProviderType = 'MANUAL' | 'GOOGLE';

export interface SignupRequest {
  id: string;
  name: string;
  email: string;
  phone: string;
  password?: string;
  authProvider: AuthProviderType;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  assignedRole?: 'STUDENT' | 'TEACHER';
  requestedAt: string;
}

export interface RegisteredUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  password?: string;
  authProvider: AuthProviderType;
  role: UserRole;
  createdAt: string;
}

export type PaymentStatus = 'PAID' | 'UNPAID';

export interface Lead {
  id: string;
  studentName: string;
  guardianName: string;
  email: string;
  phone: string;
  gradeApplying: string;
  status: 'NEW_INQUIRY' | 'CAMPUS_TOUR' | 'TEST_SCHEDULED' | 'OFFER_MADE' | 'ENROLLED' | 'CLOSED';
  source: 'WEBSITE' | 'WALK_IN' | 'REFERRAL' | 'EDUCATION_FAIR';
  createdAt: string;
  lastContacted: string;
  notes: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';

  // Payment & Safe Access Control (1 month window from paidDate)
  paymentStatus: PaymentStatus;
  paidDate?: string; // YYYY-MM-DD
  assignedCourseId?: string;
}

export interface DocumentPage {
  pageNumber: number;
  header: string;
  sections: {
    title: string;
    body: string[];
    callout?: string;
    formulaOrDiagram?: string[];
  }[];
}

export interface ProtectedDocument {
  id: string;
  title: string;
  subject: string;
  grade: string;
  uploadedBy: string;
  uploadedAt: string;
  type: 'CURRICULUM_NOTES' | 'QUESTION_BANK' | 'EXAM_PAPER' | 'LAB_MANUAL' | 'SYLLABUS';
  classification: 'CONFIDENTIAL' | 'STRICT_INTERNAL' | 'READ_ONLY_STUDENT';
  totalPages: number;
  viewsCount: number;
  fileSize: string;
  fileName?: string;
  pdfUrl?: string;
  storageKey?: string;
  pages?: DocumentPage[];
}

export interface CourseMaterial {
  id: string;
  title: string;
  fileName: string;
  fileSize: string;
  totalPages: number;
  uploadedAt: string;
  encryptionAlgorithm: 'AES-256-GCM' | 'RSA-4096-OAEP';
  encryptionChecksum: string;
  documentRefId?: string;
  pdfUrl?: string;
  downloadUrl?: string;
  storageKey?: string;
}

export interface Course {
  id: string;
  title: string;
  code: string;
  department: string;
  semester: string;
  instructor: string;
  enrolledCount: number;
  modulesCount: number;
  status: 'ACTIVE' | 'UPCOMING' | 'ARCHIVED';
  description: string;
  materials: CourseMaterial[];
}

export interface SecurityAuditLog {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  action:
    | 'DOCUMENT_VIEWED'
    | 'SCREEN_CAPTURE_BLOCKED'
    | 'PRINT_ATTEMPT_BLOCKED'
    | 'COPY_ATTEMPT_BLOCKED'
    | 'STUDENT_LOGIN'
    | 'TAB_SWITCH_BLUR'
    | 'ADMIN_DECRYPT_DOWNLOAD'
    | 'ACCESS_EXPIRED_BLOCKED';
  documentTitle?: string;
  ipAddress: string;
  status: 'BLOCKED' | 'LOGGED' | 'FLAGGED';
  details: string;
}
