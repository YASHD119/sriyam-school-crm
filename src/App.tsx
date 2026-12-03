import React, { useEffect, useState } from 'react';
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
  TabType
} from './types';
import { deletePdfBlob } from './utils/pdfStorage';

const STORAGE_KEYS = {
  LEADS: 'sriyam_crm_leads_v2',
  COURSES: 'sriyam_crm_courses_v2',
  DOCS: 'sriyam_crm_docs_v2'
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

  // App State: Zero hardcoded mock records; Courses initialized with the 3 uploaded PDFs
  const [leads, setLeads] = useState<Lead[]>(() => readStored(STORAGE_KEYS.LEADS, INITIAL_LEADS));
  const [courses, setCourses] = useState<Course[]>(() => readStored(STORAGE_KEYS.COURSES, INITIAL_COURSES));
  const [documents, setDocuments] = useState<ProtectedDocument[]>(() =>
    readStored(STORAGE_KEYS.DOCS, INITIAL_PROTECTED_DOCUMENTS)
  );
  const [auditLogs, setAuditLogs] = useState<SecurityAuditLog[]>([]);

  const [activeProtectedDoc, setActiveProtectedDoc] = useState<ProtectedDocument | null>(null);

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

  const isStudent = currentUser?.role === 'STUDENT';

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

  const handleAddLead = (newLeadData: Omit<Lead, 'id' | 'createdAt'>) => {
    const newLead: Lead = {
      ...newLeadData,
      id: `lead-${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0]
    };
    setLeads(prev => [newLead, ...prev]);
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
    return <LoginPage leads={leads} onLoginSuccess={handleLoginSuccess} />;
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
