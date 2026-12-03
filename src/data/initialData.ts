import { UserSession, Lead, ProtectedDocument, Course } from '../types';

export const SYSTEM_USERS: UserSession[] = [
  {
    id: 'user-admin',
    name: 'Sriyam Administrator',
    email: 'admin@sriyamschool.com',
    role: 'ADMIN'
  },
  {
    id: 'user-teacher',
    name: 'Sriyam Faculty',
    email: 'faculty@sriyamschool.com',
    role: 'TEACHER'
  },
  {
    id: 'user-student',
    name: 'Student Account',
    email: 'student@sriyamschool.com',
    role: 'STUDENT',
    studentDetails: {
      rollNo: 'SRI-STUDENT',
      grade: 'Traditional Fashion Illustration',
      ipAddress: '127.0.0.1'
    }
  }
];

// No hardcoded admissions/leads — starts clean and persists new admissions locally
export const INITIAL_LEADS: Lead[] = [];

export const INITIAL_PROTECTED_DOCUMENTS: ProtectedDocument[] = [
  {
    id: 'doc-study-1',
    title: 'Study 1 — Graphite Magic: The Power of the First Stroke (Studio 1)',
    subject: 'Traditional Fashion Illustration',
    grade: 'Vol. 1 • Foundation to Intermediate',
    uploadedBy: 'Sriyam School',
    uploadedAt: '03 Dec 2026',
    type: 'CURRICULUM_NOTES',
    classification: 'CONFIDENTIAL',
    totalPages: 24,
    viewsCount: 0,
    fileSize: '27.2 MB (AES-256 Encrypted Stream)',
    fileName: 'Study 1.pdf',
    pdfUrl: '/materials/Study 1.pdf'
  },
  {
    id: 'doc-study-2',
    title: 'Study 2 — The Architect of the Invisibles (Studio 2)',
    subject: 'Traditional Fashion Illustration',
    grade: 'Vol. 1 • Foundation to Intermediate',
    uploadedBy: 'Sriyam School',
    uploadedAt: '03 Dec 2026',
    type: 'CURRICULUM_NOTES',
    classification: 'CONFIDENTIAL',
    totalPages: 54,
    viewsCount: 0,
    fileSize: '49.4 MB (AES-256 Encrypted Stream)',
    fileName: 'Study 2.pdf',
    pdfUrl: '/materials/Study 2.pdf'
  },
  {
    id: 'doc-study-3',
    title: 'Study 3 — The Fashion Figure: Blueprint of the Living Line (Studio 3)',
    subject: 'Traditional Fashion Illustration',
    grade: 'Vol. 1 • Foundation to Intermediate',
    uploadedBy: 'Sriyam School',
    uploadedAt: '03 Dec 2026',
    type: 'CURRICULUM_NOTES',
    classification: 'CONFIDENTIAL',
    totalPages: 46,
    viewsCount: 0,
    fileSize: '58.7 MB (AES-256 Encrypted Stream)',
    fileName: 'Study 3.pdf',
    pdfUrl: '/materials/Study 3.pdf'
  }
];

export const INITIAL_COURSES: Course[] = [
  {
    id: 'crs-tfi-vol1',
    title: 'Traditional Fashion Illustration — Vol. 1: Mastery of the Female Fashion Figure',
    code: 'TFI-101',
    department: 'Fashion Illustration',
    semester: 'Foundation to Intermediate',
    instructor: 'Sriyam School',
    enrolledCount: 0,
    modulesCount: 3,
    status: 'ACTIVE',
    description:
      'The Manual Masterclass covering graphite strokes, architectural proportions, and female fashion figure anatomy.',
    materials: [
      {
        id: 'mat-study-1',
        title: 'Study 1 — Graphite Magic: The Power of the First Stroke (Studio 1)',
        fileName: 'Study 1.pdf',
        fileSize: '27.2 MB',
        totalPages: 24,
        uploadedAt: '03 Dec 2026',
        encryptionAlgorithm: 'AES-256-GCM',
        encryptionChecksum: 'sha256-sriyam-study1-studio1',
        documentRefId: 'doc-study-1',
        pdfUrl: '/materials/Study 1.pdf',
        downloadUrl: '/materials/Study 1.pdf'
      },
      {
        id: 'mat-study-2',
        title: 'Study 2 — The Architect of the Invisibles (Studio 2)',
        fileName: 'Study 2.pdf',
        fileSize: '49.4 MB',
        totalPages: 54,
        uploadedAt: '03 Dec 2026',
        encryptionAlgorithm: 'AES-256-GCM',
        encryptionChecksum: 'sha256-sriyam-study2-studio2',
        documentRefId: 'doc-study-2',
        pdfUrl: '/materials/Study 2.pdf',
        downloadUrl: '/materials/Study 2.pdf'
      },
      {
        id: 'mat-study-3',
        title: 'Study 3 — The Fashion Figure: Blueprint of the Living Line (Studio 3)',
        fileName: 'Study 3.pdf',
        fileSize: '58.7 MB',
        totalPages: 46,
        uploadedAt: '03 Dec 2026',
        encryptionAlgorithm: 'AES-256-GCM',
        encryptionChecksum: 'sha256-sriyam-study3-studio3',
        documentRefId: 'doc-study-3',
        pdfUrl: '/materials/Study 3.pdf',
        downloadUrl: '/materials/Study 3.pdf'
      }
    ]
  }
];
