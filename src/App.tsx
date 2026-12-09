import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  GraduationCap,
  Users,
  Mail,
  Phone,
  Clock
} from 'lucide-react';
import { LoginPage } from './components/LoginPage';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { LeadPipelineView } from './components/LeadPipelineView';
import { CoursesView } from './components/CoursesView';
import { SecureDocumentViewer } from './components/SecureDocumentViewer';
import {
  INITIAL_LEADS,
  INITIAL_COURSES,
  INITIAL_PROTECTED_DOCUMENTS
} from './data/initialData';
import {
  UserSession,
  Lead,
  Course,
  CourseMaterial,
  ProtectedDocument,
  PaymentStatus,
  SecurityAuditLog,
  TabType,
  SignupRequest,
  RegisteredUser
} from './types';
import { deletePdfBlob } from './utils/pdfStorage';

const STORAGE_KEYS = {
  LEADS: 'sriyam_crm_leads_v2',
  COURSES: 'sriyam_crm_courses_v2',
  DOCS: 'sriyam_crm_docs_v2',
  SIGNUPS: 'sriyam_crm_signup_requests_v1',
  USERS: 'sriyam_crm_users_v1'
};

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function App() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [currentTab, setCurrentTab] = useState<TabType>('admissions');

  const [leads, setLeads] = useState<Lead[]>(() => readStored(STORAGE_KEYS.LEADS, INITIAL_LEADS));
  const [courses, setCourses] = useState<Course[]>(() => readStored(STORAGE_KEYS.COURSES, INITIAL_COURSES));
  const [documents, setDocuments] = useState<ProtectedDocument[]>(() =>
    readStored(STORAGE_KEYS.DOCS, INITIAL_PROTECTED_DOCUMENTS)
  );
  const [signupRequests, setSignupRequests] = useState<SignupRequest[]>(() =>
    readStored(STORAGE_KEYS.SIGNUPS, [])
  );
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>(() =>
    readStored(STORAGE_KEYS.USERS, [])
  );
  const [auditLogs, setAuditLogs] = useState<SecurityAuditLog[]>([]);

  const [activeProtectedDoc, setActiveProtectedDoc] = useState<ProtectedDocument | null>(null);

  // Admin Account Approval Popup state
  const [selectedApprovalRole, setSelectedApprovalRole] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [addApprovedStudentToAdmissions, setAddApprovedStudentToAdmissions] = useState(true);
  const [isApprovalPopupDismissed, setIsApprovalPopupDismissed] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LEADS, JSON.stringify(leads));
    } catch {}
  }, [leads]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(courses));
    } catch {}
  }, [courses]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.DOCS, JSON.stringify(documents));
    } catch {}
  }, [documents]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SIGNUPS, JSON.stringify(signupRequests));
    } catch {}
  }, [signupRequests]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(registeredUsers));
    } catch {}
  }, [registeredUsers]);

  // Listen for cross-tab storage updates so Admin immediately receives popup when someone signs up in another tab
  useEffect(() => {
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.SIGNUPS && e.newValue) {
        try {
          setSignupRequests(JSON.parse(e.newValue));
          setIsApprovalPopupDismissed(false);
        } catch {}
      }
      if (e.key === STORAGE_KEYS.USERS && e.newValue) {
        try {
          setRegisteredUsers(JSON.parse(e.newValue));
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  const isStudent = currentUser?.role === 'STUDENT';
  const isAdmin = currentUser?.role === 'ADMIN';
  const pendingSignups = signupRequests.filter(r => r.status === 'PENDING');
  const activePendingSignup = pendingSignups[0] || null;

  const logSecurityEvent = (eventData: Omit<SecurityAuditLog, 'id'>) => {
    const newLog: SecurityAuditLog = {
      ...eventData,
      id: `log-${Date.now()}`
    };
    setAuditLogs(prev => [newLog, ...prev]);
  };

  const handleLoginSuccess = (user: UserSession) => {
    setCurrentUser(user);
    setCurrentTab(user.role === 'STUDENT' ? 'courses' : 'admissions');
    setIsApprovalPopupDismissed(false);
    logSecurityEvent({
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorName: `${user.name} (${user.studentDetails?.rollNo || user.role})`,
      actorRole: user.role,
      action: 'STUDENT_LOGIN',
      ipAddress: user.studentDetails?.ipAddress?.split(' ')[0] || '127.0.0.1',
      status: 'LOGGED',
      details: `${user.role} logged in. Course safe access control active.`
    });
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setActiveProtectedDoc(null);
    setCurrentTab('admissions');
  };

  const handleSwitchUser = (newUser: UserSession) => {
    setCurrentUser(newUser);
    if (newUser.role === 'STUDENT') {
      setCurrentTab('courses');
    }
    if (newUser.role === 'ADMIN') {
      setIsApprovalPopupDismissed(false);
    }
    logSecurityEvent({
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorName: newUser.name,
      actorRole: newUser.role,
      action: 'STUDENT_LOGIN',
      ipAddress: newUser.studentDetails?.ipAddress?.split(' ')[0] || '127.0.0.1',
      status: 'LOGGED',
      details: `Switched session to ${newUser.role} (${newUser.name}).`
    });
  };

  // Handle new user sign-up submission (manual or Google)
  const handleSubmitSignupRequest = (
    req: Omit<SignupRequest, 'id' | 'status' | 'requestedAt'>
  ): { ok: boolean; message: string } => {
    const normalizedEmail = req.email.trim().toLowerCase();

    const alreadyUser = registeredUsers.some(u => u.email.trim().toLowerCase() === normalizedEmail);
    if (alreadyUser) {
      return { ok: false, message: 'An approved account with this email already exists. Please Sign In instead.' };
    }

    const alreadyPending = signupRequests.some(
      r => r.email.trim().toLowerCase() === normalizedEmail && r.status === 'PENDING'
    );
    if (alreadyPending) {
      return { ok: false, message: 'A sign-up request for this email is already pending Administrator approval.' };
    }

    const newReq: SignupRequest = {
      ...req,
      id: `req-${Date.now()}`,
      status: 'PENDING',
      requestedAt: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    };

    setSignupRequests(prev => [newReq, ...prev]);
    setIsApprovalPopupDismissed(false);

    return {
      ok: true,
      message:
        'Account request submitted! An Administrator will approve your account and assign your role (Student or Faculty) before you can sign in.'
    };
  };

  // Admin approves pending signup as Student or Faculty
  const handleApproveSignup = (req: SignupRequest, role: 'STUDENT' | 'TEACHER') => {
    const newUser: RegisteredUser = {
      id: `usr-${Date.now()}`,
      name: req.name,
      email: req.email,
      phone: req.phone,
      password: req.password,
      authProvider: req.authProvider,
      role,
      createdAt: new Date().toISOString().split('T')[0]
    };

    setRegisteredUsers(prev => [newUser, ...prev]);
    setSignupRequests(prev =>
      prev.map(r => (r.id === req.id ? { ...r, status: 'APPROVED', assignedRole: role } : r))
    );

    if (role === 'STUDENT' && addApprovedStudentToAdmissions) {
      const existsInLeads = leads.some(
        l => l.email && l.email.trim().toLowerCase() === req.email.trim().toLowerCase()
      );
      if (!existsInLeads) {
        handleAddLead({
          studentName: req.name,
          guardianName: '',
          email: req.email,
          phone: req.phone || 'Not provided',
          gradeApplying: courses[0]?.semester || 'Foundation to Intermediate',
          status: 'ENROLLED',
          source: 'WEBSITE',
          lastContacted: 'Today',
          notes: `Approved from ${req.authProvider === 'GOOGLE' ? 'Google' : 'Manual'} Sign-Up. Mark PAID to start 1-month timer.`,
          priority: 'HIGH',
          paymentStatus: 'UNPAID',
          assignedCourseId: courses[0]?.id || ''
        });
      }
    }

    logSecurityEvent({
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorName: currentUser?.name || 'Admin',
      actorRole: 'ADMIN',
      action: 'STUDENT_LOGIN',
      ipAddress: '127.0.0.1',
      status: 'LOGGED',
      details: `Admin approved sign-up for ${req.name} (${req.email}) as ${role === 'TEACHER' ? 'FACULTY' : 'STUDENT'}.`
    });
  };

  const handleRejectSignup = (req: SignupRequest) => {
    setSignupRequests(prev => prev.map(r => (r.id === req.id ? { ...r, status: 'REJECTED' } : r)));
  };

  const handleAddLead = (newLeadData: Omit<Lead, 'id' | 'createdAt'>) => {
    const newLead: Lead = {
      ...newLeadData,
      id: `lead-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: new Date().toISOString().split('T')[0]
    };
    setLeads(prev => [newLead, ...prev]);
  };

  const handleBulkAddLeads = (newLeadsData: Omit<Lead, 'id' | 'createdAt'>[]) => {
    const today = new Date().toISOString().split('T')[0];
    const formatted: Lead[] = newLeadsData.map((data, idx) => ({
      ...data,
      id: `lead-${Date.now()}-${idx}`,
      createdAt: today
    }));
    setLeads(prev => [...formatted, ...prev]);
  };

  const handleUpdateLeadStatus = (leadId: string, nextStatus: Lead['status']) => {
    setLeads(prev =>
      prev.map(l => (l.id === leadId ? { ...l, status: nextStatus, lastContacted: 'Today' } : l))
    );
  };

  const handleUpdateLeadPayment = (
    leadId: string,
    paymentStatus: PaymentStatus,
    paidDate?: string,
    assignedCourseId?: string
  ) => {
    setLeads(prev =>
      prev.map(l =>
        l.id === leadId
          ? {
              ...l,
              paymentStatus,
              paidDate: paymentStatus === 'PAID' ? paidDate || new Date().toISOString().split('T')[0] : undefined,
              assignedCourseId: assignedCourseId || l.assignedCourseId
            }
          : l
      )
    );

    logSecurityEvent({
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorName: `${currentUser?.name || 'Admin'}`,
      actorRole: currentUser?.role || 'ADMIN',
      action: 'DOCUMENT_VIEWED',
      ipAddress: '127.0.0.1',
      status: 'LOGGED',
      details: `Updated admission payment status to ${paymentStatus} for ID ${leadId}.`
    });
  };

  const handleAddCourse = (newCourse: Course, docPayload?: ProtectedDocument) => {
    setCourses(prev => [newCourse, ...prev]);
    if (docPayload) {
      setDocuments(prev => [docPayload, ...prev]);
    }
  };

  const handleDeleteCourse = (courseId: string) => {
    const targetCourse = courses.find(c => c.id === courseId);
    if (targetCourse) {
      const docIds = new Set(targetCourse.materials.map(m => m.documentRefId).filter(Boolean));
      targetCourse.materials.forEach(m => {
        if (m.storageKey) deletePdfBlob(m.storageKey);
      });
      setDocuments(prev => prev.filter(d => !docIds.has(d.id)));
    }
    setCourses(prev => prev.filter(c => c.id !== courseId));
    logSecurityEvent({
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorName: currentUser?.name || 'Admin',
      actorRole: currentUser?.role || 'ADMIN',
      action: 'DOCUMENT_VIEWED',
      ipAddress: '127.0.0.1',
      status: 'LOGGED',
      details: `Course ${courseId} deleted by Administrator.`
    });
  };

  const handleAddMaterialToCourse = (courseId: string, material: CourseMaterial, docPayload?: ProtectedDocument) => {
    setCourses(prev =>
      prev.map(c =>
        c.id === courseId
          ? {
              ...c,
              materials: [...(c.materials || []), material]
            }
          : c
      )
    );

    if (docPayload) {
      setDocuments(prev => [docPayload, ...prev]);
    }
  };

  const handleOpenDoc = (doc: ProtectedDocument) => {
    if (!currentUser) return;
    setDocuments(prev => prev.map(d => (d.id === doc.id ? { ...d, viewsCount: d.viewsCount + 1 } : d)));
    setActiveProtectedDoc(doc);

    logSecurityEvent({
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorName: `${currentUser.name} (${currentUser.studentDetails?.rollNo || currentUser.role})`,
      actorRole: currentUser.role,
      action: 'DOCUMENT_VIEWED',
      documentTitle: doc.title,
      ipAddress: currentUser.studentDetails?.ipAddress?.split(' ')[0] || '127.0.0.1',
      status: 'LOGGED',
      details: 'Streaming encrypted PDF in read-only canvas safe with forensic watermark.'
    });
  };

  if (!currentUser) {
    return (
      <LoginPage
        leads={leads}
        registeredUsers={registeredUsers}
        signupRequests={signupRequests}
        onSubmitSignupRequest={handleSubmitSignupRequest}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Navbar
        currentUser={currentUser}
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        onSwitchUser={handleSwitchUser}
        onLogout={handleLogout}
        activeLeadsCount={leads.length}
        coursesCount={courses.length}
        leads={leads}
        registeredUsers={registeredUsers}
        pendingSignupCount={pendingSignups.length}
        onOpenApprovalModal={() => setIsApprovalPopupDismissed(false)}
      />

      <div className="max-w-7xl mx-auto w-full flex-1 flex">
        <Sidebar
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          userRole={currentUser.role}
          activeLeadsCount={leads.length}
          coursesCount={courses.length}
        />

        <main className="flex-1 p-6 sm:p-8 overflow-y-auto">
          {currentTab === 'admissions' && !isStudent && (
            <LeadPipelineView
              leads={leads}
              courses={courses}
              onAddLead={handleAddLead}
              onBulkAddLeads={handleBulkAddLeads}
              onUpdateLeadStatus={handleUpdateLeadStatus}
              onUpdateLeadPayment={handleUpdateLeadPayment}
            />
          )}

          {currentTab === 'courses' && (
            <CoursesView
              courses={courses}
              leads={leads}
              currentUser={currentUser}
              documents={documents}
              onOpenDocument={handleOpenDoc}
              onAddCourse={handleAddCourse}
              onDeleteCourse={handleDeleteCourse}
              onAddMaterialToCourse={handleAddMaterialToCourse}
              onLogSecurityEvent={logSecurityEvent}
            />
          )}
        </main>
      </div>

      {/* Admin Approval Popup for New User Sign-Ups */}
      {isAdmin && activePendingSignup && !isApprovalPopupDismissed && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-100 text-amber-700">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Account Sign-Up Approval</h3>
                  <p className="text-[11px] text-slate-500">
                    Pending Request {pendingSignups.length > 1 ? `(1 of ${pendingSignups.length})` : ''}
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {activePendingSignup.authProvider === 'GOOGLE' ? 'Google Sign-Up' : 'Manual Sign-Up'}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs mb-4">
              <div className="font-bold text-slate-900 text-sm">{activePendingSignup.name}</div>
              <div className="flex items-center gap-2 text-slate-600">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>{activePendingSignup.email}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                <span>{activePendingSignup.phone}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-400 text-[11px]">
                <Clock className="w-3.5 h-3.5" />
                <span>Requested: {activePendingSignup.requestedAt}</span>
              </div>
            </div>

            {/* Role Selection: Student vs Faculty */}
            <div className="space-y-2 mb-4">
              <label className="block text-xs font-bold text-slate-700">
                Assign Account Role *
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedApprovalRole('STUDENT')}
                  className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                    selectedApprovalRole === 'STUDENT'
                      ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500 text-emerald-950'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <GraduationCap
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      selectedApprovalRole === 'STUDENT' ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-bold">Student</div>
                    <div className="text-[10px] opacity-75">30-day access when paid, no downloads</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedApprovalRole('TEACHER')}
                  className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                    selectedApprovalRole === 'TEACHER'
                      ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-500 text-blue-950'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <Users
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      selectedApprovalRole === 'TEACHER' ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-bold">Faculty</div>
                    <div className="text-[10px] opacity-75">View-only safe access, downloads disabled</div>
                  </div>
                </button>
              </div>
            </div>

            {selectedApprovalRole === 'STUDENT' && (
              <label className="flex items-center gap-2 text-xs text-slate-600 mb-4 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={addApprovedStudentToAdmissions}
                  onChange={(e) => setAddApprovedStudentToAdmissions(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 border-slate-300"
                />
                <span>Also add to Admissions (UNPAID until fee marked PAID)</span>
              </label>
            )}

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsApprovalPopupDismissed(true)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
              >
                Review Later
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleRejectSignup(activePendingSignup)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleApproveSignup(activePendingSignup, selectedApprovalRole)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs transition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Allow as {selectedApprovalRole === 'TEACHER' ? 'Faculty' : 'Student'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeProtectedDoc && currentUser && (
        <SecureDocumentViewer
          document={activeProtectedDoc}
          currentUser={currentUser}
          onClose={() => setActiveProtectedDoc(null)}
          onLogSecurityEvent={logSecurityEvent}
        />
      )}
    </div>
  );
}
export default App;
