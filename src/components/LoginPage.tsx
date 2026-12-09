import React, { useState } from 'react';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  BookOpen,
  Building2,
  Mail,
  Phone,
  CheckCircle2,
  UserPlus,
  X
} from 'lucide-react';
import { Lead, RegisteredUser, SignupRequest, UserSession } from '../types';
import { SYSTEM_USERS } from '../data/initialData';

interface LoginPageProps {
  leads?: Lead[];
  registeredUsers?: RegisteredUser[];
  signupRequests?: SignupRequest[];
  onSubmitSignupRequest: (req: Omit<SignupRequest, 'id' | 'status' | 'requestedAt'>) => { ok: boolean; message: string };
  onLoginSuccess: (user: UserSession) => void;
}

const GoogleIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
    />
  </svg>
);

export const LoginPage: React.FC<LoginPageProps> = ({
  leads = [],
  registeredUsers = [],
  signupRequests = [],
  onSubmitSignupRequest,
  onLoginSuccess
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');

  // Sign In State
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Manual Sign Up State
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupPassword, setSignupPassword] = useState('');

  // Google Modal State (for Google Sign-Up or Google Sign-In)
  const [googleDialogMode, setGoogleDialogMode] = useState<'signup' | 'signin' | null>(null);
  const [googleName, setGoogleName] = useState('');
  const [googleEmail, setGoogleEmail] = useState('');
  const [googlePhone, setGooglePhone] = useState('');

  // Status feedback
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsLoading(true);

    setTimeout(() => {
      const trimmedUser = username.trim().toLowerCase();
      const trimmedPass = password.trim();

      // 1. Admin login: username "admin", password "admin123"
      if (trimmedUser === 'admin' && trimmedPass === 'admin123') {
        setIsLoading(false);
        onLoginSuccess(SYSTEM_USERS[0]);
        return;
      }

      // 2. Faculty/Teacher login: username "teacher" or "faculty", password "teacher123"
      if (
        (trimmedUser === 'teacher' || trimmedUser === 'faculty') &&
        (trimmedPass === 'teacher123' || trimmedPass === 'admin123')
      ) {
        setIsLoading(false);
        onLoginSuccess(SYSTEM_USERS[1]);
        return;
      }

      // 3. Approved registered user login (Manual or Google)
      const matchedRegistered = registeredUsers.find(
        u =>
          u.email.trim().toLowerCase() === trimmedUser ||
          u.name.trim().toLowerCase() === trimmedUser
      );
      if (matchedRegistered) {
        const isValidPass =
          matchedRegistered.authProvider === 'GOOGLE'
            ? true
            : matchedRegistered.password === trimmedPass;

        if (isValidPass) {
          setIsLoading(false);
          onLoginSuccess({
            id: matchedRegistered.id,
            name: matchedRegistered.name,
            email: matchedRegistered.email,
            role: matchedRegistered.role,
            studentDetails:
              matchedRegistered.role === 'STUDENT'
                ? {
                    rollNo: matchedRegistered.id.toUpperCase().slice(0, 12),
                    grade: 'Registered Student',
                    ipAddress: '127.0.0.1'
                  }
                : undefined
          });
          return;
        }
      }

      // 4. Admitted student login by registered email or full name
      const matchedLead = leads.find(
        l =>
          (l.email && l.email.trim().toLowerCase() === trimmedUser) ||
          l.studentName.trim().toLowerCase() === trimmedUser
      );
      if (matchedLead && (trimmedPass === 'student123' || trimmedPass === 'admin123')) {
        setIsLoading(false);
        onLoginSuccess({
          id: `lead-user-${matchedLead.id}`,
          name: matchedLead.studentName,
          email: matchedLead.email || `${matchedLead.studentName.toLowerCase().replace(/\s+/g, '.')}@student.sriyam`,
          role: 'STUDENT',
          studentDetails: {
            rollNo: matchedLead.id.toUpperCase(),
            grade: matchedLead.gradeApplying,
            ipAddress: '127.0.0.1'
          }
        });
        return;
      }

      // 5. Generic student account login
      if (trimmedUser === 'student' && (trimmedPass === 'student123' || trimmedPass === 'admin123')) {
        setIsLoading(false);
        onLoginSuccess(SYSTEM_USERS[2]);
        return;
      }

      // 6. Check if user is waiting on Admin approval or was rejected
      const pendingOrRejected = signupRequests.find(
        r =>
          r.email.trim().toLowerCase() === trimmedUser ||
          r.name.trim().toLowerCase() === trimmedUser
      );
      if (pendingOrRejected) {
        setIsLoading(false);
        if (pendingOrRejected.status === 'PENDING') {
          setErrorMessage('Your account sign-up is pending Administrator approval. Please wait for Admin confirmation.');
        } else if (pendingOrRejected.status === 'REJECTED') {
          setErrorMessage('Your sign-up request was declined by the Administrator.');
        } else {
          setErrorMessage('Invalid password for this approved account.');
        }
        return;
      }

      setIsLoading(false);
      setErrorMessage('Invalid username or password. Please verify your credentials or sign up.');
    }, 300);
  };

  const handleManualSignupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!signupName.trim() || !signupEmail.trim() || !signupPassword.trim()) {
      setErrorMessage('Please fill in all required sign-up fields.');
      return;
    }

    const res = onSubmitSignupRequest({
      name: signupName.trim(),
      email: signupEmail.trim(),
      phone: signupPhone.trim() || 'Not provided',
      password: signupPassword.trim(),
      authProvider: 'MANUAL'
    });

    if (!res.ok) {
      setErrorMessage(res.message);
      return;
    }

    setSuccessMessage(res.message);
    setSignupName('');
    setSignupEmail('');
    setSignupPhone('');
    setSignupPassword('');
  };

  const handleGoogleDialogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const normalizedEmail = googleEmail.trim().toLowerCase();
    if (!normalizedEmail) return;

    if (googleDialogMode === 'signup') {
      if (!googleName.trim()) {
        setErrorMessage('Please enter your Google account full name.');
        return;
      }
      const res = onSubmitSignupRequest({
        name: googleName.trim(),
        email: googleEmail.trim(),
        phone: googlePhone.trim() || 'Google Verified',
        authProvider: 'GOOGLE'
      });
      setGoogleDialogMode(null);
      setGoogleName('');
      setGoogleEmail('');
      setGooglePhone('');

      if (!res.ok) {
        setErrorMessage(res.message);
      } else {
        setSuccessMessage(res.message);
      }
      return;
    }

    if (googleDialogMode === 'signin') {
      const approvedGoogleUser = registeredUsers.find(
        u => u.email.trim().toLowerCase() === normalizedEmail
      );
      setGoogleDialogMode(null);
      setGoogleEmail('');

      if (approvedGoogleUser) {
        onLoginSuccess({
          id: approvedGoogleUser.id,
          name: approvedGoogleUser.name,
          email: approvedGoogleUser.email,
          role: approvedGoogleUser.role,
          studentDetails:
            approvedGoogleUser.role === 'STUDENT'
              ? {
                  rollNo: approvedGoogleUser.id.toUpperCase().slice(0, 12),
                  grade: 'Google Registered Student',
                  ipAddress: '127.0.0.1'
                }
              : undefined
        });
        return;
      }

      const pendingReq = signupRequests.find(r => r.email.trim().toLowerCase() === normalizedEmail);
      if (pendingReq?.status === 'PENDING') {
        setErrorMessage('Your Google sign-up request is still pending Administrator approval.');
      } else if (pendingReq?.status === 'REJECTED') {
        setErrorMessage('Your Google sign-up request was declined by the Administrator.');
      } else {
        setErrorMessage('No approved Google account found with that email. Please sign up first.');
      }
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row font-sans bg-slate-50">
      {/* Left Column: Institutional Showcase */}
      <div className="lg:w-1/2 bg-gradient-to-br from-emerald-900 via-emerald-950 to-slate-950 p-8 sm:p-12 lg:p-16 flex flex-col justify-between text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(#15803d_1px,transparent_1px)] [background-size:28px_28px] opacity-20 pointer-events-none" />
        <div className="absolute -top-32 -left-32 w-80 h-80 bg-emerald-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-80 h-80 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex items-center space-x-4 mb-8">
            <div className="w-14 h-14 rounded-2xl bg-white p-1.5 shadow-xl shadow-emerald-950/40 ring-4 ring-emerald-400/20 flex items-center justify-center overflow-hidden">
              <img src="/sriyam-logo.jpg" alt="Sriyam School Logo" className="w-full h-full object-contain" />
            </div>
            <div>
              <span className="font-extrabold text-white tracking-wider text-xl leading-none block">SRIYAM</span>
              <span className="text-xs text-emerald-300 font-semibold tracking-widest uppercase">
                Online Bridge for Creators
              </span>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-800/40 border border-emerald-500/30 text-xs font-semibold text-emerald-300 mb-6">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Authorized Portal & Material Safe</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight leading-tight mb-4">
            Creative Mastery,<br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-teal-100">
              Protected Delivery.
            </span>
          </h2>

          <p className="text-sm text-slate-300 max-w-lg leading-relaxed">
            Welcome to Sriyam School. Manage student admissions, track 1-month course access countdowns, and deliver encrypted PDF study studios inside a protected DRM safe.
          </p>
        </div>

        <div className="relative z-10 my-8 space-y-4 max-w-md">
          <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-white">Encrypted Course Material Safe</h4>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Study PDFs stream onto a protected canvas with dynamic forensic watermarks. Downloads are strictly Admin-only.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-white">Admin-Approved Onboarding</h4>
              <p className="text-[11px] text-slate-300 mt-0.5">
                New users can sign up manually or via Google; Admin reviews and assigns Student or Faculty role instantly.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 pt-6 border-t border-emerald-800/60 flex items-center justify-between text-xs text-slate-400">
          <span>Sriyam School • Course Safe & Admissions</span>
          <span>AES-256 DRM Protected</span>
        </div>
      </div>

      {/* Right Column: Sign In / Sign Up Panel */}
      <div className="lg:w-1/2 flex items-center justify-center p-8 sm:p-12 lg:p-16 bg-white">
        <div className="w-full max-w-md space-y-6">
          <div>
            <div className="flex items-center space-x-3 mb-5">
              <div className="w-12 h-12 rounded-2xl bg-white p-1 border border-slate-200 shadow-sm flex items-center justify-center overflow-hidden">
                <img src="/sriyam-logo.jpg" alt="Sriyam Logo" className="w-full h-full object-contain" />
              </div>
              <div>
                <span className="font-extrabold text-slate-900 tracking-tight text-lg leading-none block">
                  SRIYAM SCHOOL
                </span>
                <span className="text-[11px] text-slate-500 font-medium">Course Safe & Admissions</span>
              </div>
            </div>

            {/* Auth Mode Switcher: Sign In vs Sign Up */}
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200 mb-5">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold transition ${
                  authMode === 'signin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  authMode === 'signup'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Sign Up</span>
              </button>
            </div>

            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              {authMode === 'signin' ? 'Sign In to Sriyam Portal' : 'Create New Account'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {authMode === 'signin'
                ? 'Enter your credentials below to access your account.'
                : 'Register manually or with Google. An Administrator will approve your role.'}
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              aria-live="polite"
              className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="font-medium">{errorMessage}</div>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              aria-live="polite"
              className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5 animate-in fade-in"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="font-medium leading-relaxed">{successMessage}</div>
            </div>
          )}

          {authMode === 'signin' ? (
            <div className="space-y-4">
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="username" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Username or Email
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      id="username"
                      name="username"
                      type="text"
                      required
                      autoFocus
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter your username or email"
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="password" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-11 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-semibold text-sm shadow-md shadow-emerald-700/20 flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
                >
                  {isLoading ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">or</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setSuccessMessage(null);
                  setGoogleDialogMode('signin');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs sm:text-sm shadow-2xs flex items-center justify-center gap-2.5 transition"
              >
                <GoogleIcon />
                <span>Sign in with Google Account</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Google Account Sign-Up */}
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setSuccessMessage(null);
                  setGoogleDialogMode('signup');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-xs sm:text-sm shadow-2xs flex items-center justify-center gap-2.5 transition"
              >
                <GoogleIcon />
                <span>Sign up with Google Account</span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  or fill manually
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <form onSubmit={handleManualSignupSubmit} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={signupName}
                      onChange={(e) => setSignupName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Email *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Phone Number *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="tel"
                        required
                        value={signupPhone}
                        onChange={(e) => setSignupPhone(e.target.value)}
                        placeholder="+91 98000 00000"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Create Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Choose a password"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-md shadow-emerald-700/20 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Submit Sign-Up Request</span>
                </button>
              </form>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-500 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Admin Approval & Safe Policy</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500">
                New sign-ups require Administrator confirmation to assign Student or Faculty role. Student access remains active for 30 days from fee payment.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Google Account Prompt Modal */}
      {googleDialogMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2.5">
                <GoogleIcon />
                <h3 className="text-sm font-bold text-slate-900">
                  {googleDialogMode === 'signup' ? 'Sign Up with Google Account' : 'Sign In with Google Account'}
                </h3>
              </div>
              <button onClick={() => setGoogleDialogMode(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleGoogleDialogSubmit} className="space-y-3">
              {googleDialogMode === 'signup' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Google Account Name *</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={googleName}
                    onChange={(e) => setGoogleName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Google Email Address *</label>
                <input
                  type="email"
                  required
                  autoFocus={googleDialogMode === 'signin'}
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                />
              </div>

              {googleDialogMode === 'signup' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Phone Number (Optional)</label>
                  <input
                    type="tel"
                    value={googlePhone}
                    onChange={(e) => setGooglePhone(e.target.value)}
                    placeholder="+91 98000 00000"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setGoogleDialogMode(null)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs transition"
                >
                  {googleDialogMode === 'signup' ? 'Continue with Google' : 'Sign In'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
