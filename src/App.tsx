import React, { useCallback, useEffect, useState } from 'react';
import {
  UserPlus,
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
  UserSession,
  Lead,
  Course,
  ProtectedDocument,
  PaymentStatus,
  SecurityAuditLog,
  TabType,
  SignupRequest,
  RegisteredUser
} from './types';
import {
  apiAddLead,
  apiAddMaterialToCourse,
  apiApproveSignup,
  apiBulkAddLeads,
  apiCreateCourseWithPdf,
  apiDeleteCourse,
  apiLogAuditEvent,
  apiRejectSignup,
  apiSubmitSignup,
  apiUpdateLeadPayment,
  apiUpdateLeadStatus,
  BootstrapPayload,
  fetchBootstrapState
} from './utils/apiClient';

const SESSION_KEY = 'sriyam_active_session_v1';

export function App() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);
      return saved ? (JSON.parse(saved) as UserSession) : null;
    } catch {
      return null;
    }
  });
  const [adminSession, setAdminSession] = useState<UserSession | null>(null);
  const [currentTab, setCurrentTab] = useState<TabType>(() =>
    currentUser?.role === 'STUDENT' ? 'courses' : 'admissions'
  );

  // Live database state (no hardcoded data)
  const [leads, setLeads] = useState<Lead[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [documents, setDocuments] = useState<ProtectedDocument[]>([]);
  const [signupRequests, setSignupRequests] = useState<SignupRequest[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>([]);
  const [activeProtectedDoc, setActiveProtectedDoc] = useState<ProtectedDocument | null>(null);
  const [isLoadingDb, setIsLoadingDb] = useState<boolean>(true);

  // Admin Account Approval Popup state
  const [selectedApprovalRole, setSelectedApprovalRole] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [addApprovedStudentToAdmissions, setAddApprovedStudentToAdmissions] = useState(true);
  const [isApprovalPopupDismissed, setIsApprovalPopupDismissed] = useState(false);

  const applyBootstrap = useCallback((payload: BootstrapPayload) => {
    setLeads(payload.leads);
    setCourses(payload.courses);
    setDocuments(payload.documents);
    setSignupRequests(payload.signupRequests);
    setRegisteredUsers(payload.registeredUsers);
  }, []);

  const refreshFromServer = useCallback(async () => {
    try {
      const state = await fetchBootstrapState();
      applyBootstrap(state);
    } catch (err) {
      console.warn('Database sync failed:', err);
    } finally {
      setIsLoadingDb(false);
    }
  }, [applyBootstrap]);

  useEffect(() => {
    refreshFromServer();
  }, [refreshFromServer]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'ADMIN') return;
    const timer = setInterval(() => {
      refreshFromServer();
    }, 6000);
    return () => clearInterval(timer);
  }, [currentUser, refreshFromServer]);

  useEffect(() => {
    try {
      if (currentUser) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(currentUser));
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {}
  }, [currentUser]);

  const isStudent = currentUser?.role === 'STUDENT';
  const isAdmin = currentUser?.role === 'ADMIN';
  const pendingSignups = signupRequests.filter(r => r.status === 'PENDING');
  const activePendingSignup = pendingSignups[0] || null;

  const logSecurityEvent = (eventData: Omit<SecurityAuditLog, 'id'>) => {
    apiLogAuditEvent(eventData);
  };

  const handleLoginSuccess = (user: UserSession) => {
    setAdminSession(null);
    setCurrentUser(user);
    setCurrentTab(user.role === 'STUDENT' ? 'courses' : 'admissions');
    setIsApprovalPopupDismissed(false);
    refreshFromServer();
  };

  const handleLogout = () => {
    setAdminSession(null);
    setCurrentUser(null);
    setActiveProtectedDoc(null);
    setCurrentTab('admissions');
  };

  const handlePreviewUser = (targetUser: UserSession) => {
    if (currentUser?.role === 'ADMIN' && !adminSession) {
      setAdminSession(currentUser);
    }
    setCurrentUser(targetUser);
    setCurrentTab(targetUser.role === 'STUDENT' ? 'courses' : 'admissions');
  };

  const handleExitPreview = () => {
    if (!adminSession) return;
    setCurrentUser(adminSession);
    setAdminSession(null);
    setCurrentTab('admissions');
    setIsApprovalPopupDismissed(false);
  };

  const handleSubmitSignupRequest = async (
    req: Omit<SignupRequest, 'id' | 'status' | 'requestedAt'>
  ): Promise<{ ok: boolean; message: string }> => {
    const res = await apiSubmitSignup(req);
    if (res.ok) {
      await refreshFromServer();
      setIsApprovalPopupDismissed(false);
    }
    return { ok: res.ok, message: res.message };
  };

  const handleApproveSignup = async (req: SignupRequest, role: 'STUDENT' | 'TEACHER') => {
    const updated = await apiApproveSignup(req.id, role, addApprovedStudentToAdmissions);
    applyBootstrap(updated);
  };

  const handleRejectSignup = async (req: SignupRequest) => {
    const updated = await apiRejectSignup(req.id);
    applyBootstrap(updated);
  };

  const handleAddLead = async (newLeadData: Omit<Lead, 'id' | 'createdAt'>) => {
    const updated = await apiAddLead(newLeadData);
    applyBootstrap(updated);
  };

  const handleBulkAddLeads = async (newLeadsData: Omit<Lead, 'id' | 'createdAt'>[]) => {
    const updated = await apiBulkAddLeads(newLeadsData);
    applyBootstrap(updated);
  };

  const handleUpdateLeadStatus = async (leadId: string, nextStatus: Lead['status']) => {
    const updated = await apiUpdateLeadStatus(leadId, nextStatus);
    applyBootstrap(updated);
  };

  const handleUpdateLeadPayment = async (
    leadId: string,
    paymentStatus: PaymentStatus,
    paidDate?: string,
    assignedCourseId?: string
  ) => {
    const updated = await apiUpdateLeadPayment(leadId, paymentStatus, paidDate, assignedCourseId);
    applyBootstrap(updated);
  };

  const handleCreateCourseWithPdf = async (params: {
    title: string;
    code: string;
    department: string;
    semester: string;
    instructor: string;
    description: string;
    pdfTitle: string;
    totalPages: number;
    file: File;
  }): Promise<string> => {
    const res = await apiCreateCourseWithPdf(params);
    applyBootstrap(res.data);
    return res.courseId;
  };

  const handleUploadMaterialToCourse = async (params: {
    courseId: string;
    title: string;
    totalPages: number;
    file: File;
  }): Promise<void> => {
    const updated = await apiAddMaterialToCourse(params);
    applyBootstrap(updated);
  };

  const handleDeleteCourse = async (courseId: string) => {
    const updated = await apiDeleteCourse(courseId);
    applyBootstrap(updated);
  };

  const handleOpenDoc = (doc: ProtectedDocument) => {
    if (!currentUser) return;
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
        onSubmitSignupRequest={handleSubmitSignupRequest}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Navbar
        currentUser={currentUser}
        adminSession={adminSession}
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        onPreviewUser={handlePreviewUser}
        onExitPreview={handleExitPreview}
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
          {isLoadingDb ? (
            <div className="flex items-center justify-center h-64 text-xs text-slate-500">
              Loading data from server database...
            </div>
          ) : (
            <>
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
                  onCreateCourseWithPdf={handleCreateCourseWithPdf}
                  onDeleteCourse={handleDeleteCourse}
                  onUploadMaterialToCourse={handleUploadMaterialToCourse}
                  onLogSecurityEvent={logSecurityEvent}
                />
              )}
            </>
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

            <div className="space-y-2 mb-4">
              <label className="block text-xs font-bold text-slate-700">Assign Account Role *</label>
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
