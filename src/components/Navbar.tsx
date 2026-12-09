import React, { useState } from 'react';
import { ChevronDown, LogOut, UserPlus, BookOpen, BellRing, ArrowLeft } from 'lucide-react';
import { UserSession, TabType, Lead, RegisteredUser } from '../types';

interface NavbarProps {
  currentUser: UserSession;
  adminSession?: UserSession | null;
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
  onPreviewUser: (user: UserSession) => void;
  onExitPreview?: () => void;
  onLogout?: () => void;
  activeLeadsCount?: number;
  coursesCount?: number;
  leads?: Lead[];
  registeredUsers?: RegisteredUser[];
  pendingSignupCount?: number;
  onOpenApprovalModal?: () => void;
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('');
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  adminSession,
  currentTab,
  onSelectTab,
  onPreviewUser,
  onExitPreview,
  onLogout,
  activeLeadsCount = 0,
  coursesCount = 0,
  leads = [],
  registeredUsers = [],
  pendingSignupCount = 0,
  onOpenApprovalModal
}) => {
  const [showPreviewDropdown, setShowPreviewDropdown] = useState(false);
  const isStudent = currentUser.role === 'STUDENT';
  const isAdmin = currentUser.role === 'ADMIN';
  const isPreviewing = Boolean(adminSession && adminSession.id !== currentUser.id);

  // Real database users (excluding admins) + admitted students
  const dbUsers: UserSession[] = registeredUsers
    .filter(u => u.role !== 'ADMIN')
    .map(u => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      studentDetails:
        u.role === 'STUDENT'
          ? {
              rollNo: u.id.toUpperCase().slice(0, 12),
              grade: 'Registered Student',
              ipAddress: '127.0.0.1'
            }
          : undefined
    }));

  const registeredEmails = new Set(registeredUsers.map(u => u.email.trim().toLowerCase()));
  const admittedStudentUsers: UserSession[] = leads
    .filter(lead => !lead.email || !registeredEmails.has(lead.email.trim().toLowerCase()))
    .map(lead => ({
      id: `lead-user-${lead.id}`,
      name: lead.studentName,
      email: lead.email || `${lead.studentName.toLowerCase().replace(/\s+/g, '.')}@student.sriyam`,
      role: 'STUDENT',
      studentDetails: {
        rollNo: lead.id.toUpperCase(),
        grade: lead.gradeApplying,
        ipAddress: '127.0.0.1'
      }
    }));

  const previewableUsers: UserSession[] = [...dbUsers, ...admittedStudentUsers];

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200/80 shadow-sm backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        {/* Left: Brand / Logo */}
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-white p-1 border border-slate-200 shadow-sm flex items-center justify-center overflow-hidden ring-1 ring-emerald-500/20">
            <img src="/sriyam-logo.jpg" alt="Sriyam Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 tracking-tight text-base leading-none">SRIYAM</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wider">
                Safe
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium hidden sm:block">
              Course Material Safe & Admissions
            </p>
          </div>
        </div>

        {/* Center: Main Navigation Tabs */}
        <nav className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80">
          {!isStudent && (
            <button
              onClick={() => onSelectTab('admissions')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                currentTab === 'admissions'
                  ? 'bg-white text-slate-900 shadow-sm font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 text-emerald-600" />
              <span>Admissions</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  currentTab === 'admissions' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {activeLeadsCount}
              </span>
            </button>
          )}

          <button
            onClick={() => onSelectTab('courses')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              currentTab === 'courses'
                ? 'bg-white text-slate-900 shadow-sm font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
            <span>{isStudent ? 'My Courses' : 'Courses & Safe'}</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                currentTab === 'courses' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
              }`}
            >
              {coursesCount}
            </span>
          </button>
        </nav>

        {/* Right: Pending Approvals + Admin User Preview + Profile Menu */}
        <div className="flex items-center space-x-2.5">
          {isAdmin && pendingSignupCount > 0 && onOpenApprovalModal && (
            <button
              onClick={onOpenApprovalModal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold transition animate-pulse"
              title="Review Pending Account Sign-Ups"
            >
              <BellRing className="w-3.5 h-3.5 text-amber-600" />
              <span className="hidden sm:inline">Approvals</span>
              <span className="px-1.5 py-0.2 rounded-full bg-amber-600 text-white text-[10px] font-bold">
                {pendingSignupCount}
              </span>
            </button>
          )}

          {isPreviewing && onExitPreview && (
            <button
              onClick={onExitPreview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 border border-purple-300 text-purple-800 text-xs font-bold transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Admin</span>
            </button>
          )}

          {isAdmin && previewableUsers.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setShowPreviewDropdown(!showPreviewDropdown)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition"
                title="Preview Student or Faculty View"
              >
                <span className="text-slate-500">Preview User</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {showPreviewDropdown && (
                <div
                  className="absolute right-0 mt-2 w-72 rounded-xl bg-white shadow-xl border border-slate-200 py-2 z-40 animate-in fade-in slide-in-from-top-1 max-h-80 overflow-y-auto"
                  onMouseLeave={() => setShowPreviewDropdown(false)}
                >
                  <div className="px-3 py-1.5 border-b border-slate-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Preview Database User View
                    </span>
                  </div>

                  <div className="py-1">
                    {previewableUsers.map((user) => (
                      <button
                        key={user.id}
                        onClick={() => {
                          onPreviewUser(user);
                          setShowPreviewDropdown(false);
                        }}
                        className="w-full text-left px-3 py-2 flex items-center justify-between text-xs hover:bg-slate-50 transition text-slate-700"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {getInitials(user.name)}
                          </div>
                          <div>
                            <div className="font-medium text-slate-900">{user.name}</div>
                            <div className="text-[10px] text-slate-400 truncate max-w-[140px]">
                              {user.role === 'STUDENT' ? user.studentDetails?.grade || user.email : user.email}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            user.role === 'TEACHER'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {user.role === 'TEACHER' ? 'FACULTY' : user.role}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Profile & Logout */}
          <div className="flex items-center space-x-2 pl-2 border-l border-slate-200">
            <div className="w-8 h-8 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center border border-emerald-200">
              {getInitials(currentUser.name)}
            </div>
            <div className="hidden lg:block text-left">
              <div className="text-xs font-bold text-slate-900 leading-tight">{currentUser.name}</div>
              <div className="text-[10px] text-slate-500">
                {isStudent
                  ? currentUser.studentDetails?.rollNo
                  : currentUser.role === 'TEACHER'
                    ? 'FACULTY'
                    : currentUser.role}
              </div>
            </div>

            {onLogout && (
              <button
                onClick={onLogout}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition ml-1"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
