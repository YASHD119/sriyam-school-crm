import React from 'react';
import { LogOut, UserPlus, BookOpen, BellRing } from 'lucide-react';
import { UserSession, TabType } from '../types';

interface NavbarProps {
  currentUser: UserSession;
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
  onLogout?: () => void;
  activeLeadsCount?: number;
  coursesCount?: number;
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
  currentTab,
  onSelectTab,
  onLogout,
  activeLeadsCount = 0,
  coursesCount = 0,
  pendingSignupCount = 0,
  onOpenApprovalModal
}) => {
  const isStudent = currentUser.role === 'STUDENT';
  const isAdmin = currentUser.role === 'ADMIN';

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

        {/* Right: Pending Approvals + Profile Menu */}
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
