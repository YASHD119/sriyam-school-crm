import React, { useEffect, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  BookOpen,
  Search,
  Plus,
  X,
  FileText,
  ShieldCheck,
  Lock,
  Unlock,
  Download,
  UploadCloud,
  Eye,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Trash2,
  AlertTriangle,
  Clock
} from 'lucide-react';
import { Course, CourseMaterial, Lead, ProtectedDocument, UserSession } from '../types';
import { checkCourseAccess, findStudentAdmission } from '../utils/accessControl';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface CoursesViewProps {
  courses: Course[];
  leads: Lead[];
  currentUser: UserSession;
  documents: ProtectedDocument[];
  onOpenDocument: (doc: ProtectedDocument) => void;
  onCreateCourseWithPdf: (params: {
    title: string;
    code: string;
    department: string;
    semester: string;
    instructor: string;
    description: string;
    pdfTitle: string;
    totalPages: number;
    file: File;
  }) => Promise<string>;
  onDeleteCourse?: (courseId: string) => Promise<void> | void;
  onDeleteMaterial?: (materialId: string) => Promise<void> | void;
  onUploadMaterialToCourse: (params: {
    courseId: string;
    title: string;
    totalPages: number;
    file: File;
  }) => Promise<void>;
  onLogSecurityEvent?: (log: any) => void;
}

export const CoursesView: React.FC<CoursesViewProps> = ({
  courses,
  leads,
  currentUser,
  documents,
  onOpenDocument,
  onCreateCourseWithPdf,
  onDeleteCourse,
  onDeleteMaterial,
  onUploadMaterialToCourse,
  onLogSecurityEvent
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(courses[0]?.id || null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Modals
  const [isAddCourseModalOpen, setIsAddCourseModalOpen] = useState(false);
  const [selectedCourseForMaterial, setSelectedCourseForMaterial] = useState<Course | null>(null);
  const [courseToDelete, setCourseToDelete] = useState<Course | null>(null);
  const [materialToDelete, setMaterialToDelete] = useState<{ course: Course; material: CourseMaterial } | null>(null);

  const isAdmin = currentUser.role === 'ADMIN';
  const isTeacher = currentUser.role === 'TEACHER';
  const isStudent = currentUser.role === 'STUDENT';

  // Live 1-second ticker for the student "Days Remaining" countdown timer
  useEffect(() => {
    if (!isStudent) return;
    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [isStudent]);

  // Find admission record for current user if student
  const studentLead = findStudentAdmission(leads, currentUser.email, currentUser.name);
  const studentAccess = checkCourseAccess(
    studentLead?.paymentStatus || (isAdmin ? 'PAID' : 'UNPAID'),
    studentLead?.paidDate || (isAdmin ? new Date().toISOString().split('T')[0] : undefined),
    nowMs
  );

  // Form for New Course with Encrypted PDF
  const [newCourseForm, setNewCourseForm] = useState({
    title: '',
    code: '',
    department: '',
    semester: '',
    instructor: currentUser.name,
    description: '',
    pdfTitle: '',
    pdfFileName: '',
    pdfFileSize: '',
    pdfTotalPages: 1,
    pdfFile: null as File | null
  });

  // Form for adding material to existing course
  const [materialForm, setMaterialForm] = useState({
    title: '',
    fileName: '',
    fileSize: '',
    totalPages: 1,
    pdfFile: null as File | null
  });

  const [encryptionStatus, setEncryptionStatus] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const availableDepartments = Array.from(new Set(courses.map(c => c.department).filter(Boolean)));

  const filteredCourses = courses.filter(c => {
    const matchesSearch =
      c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.instructor.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDept = deptFilter === 'ALL' || c.department === deptFilter;
    return matchesSearch && matchesDept;
  });

  // Read real PDF file, detect page count & prepare server upload
  const handlePdfFileSelect = async (e: React.ChangeEvent<HTMLInputElement>, isNewCourse: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const sizeMb = (file.size / (1024 * 1024)).toFixed(1) + ' MB';
    setEncryptionStatus('Analyzing PDF & preparing AES-256-GCM server safe upload...');

    let pageCount = 1;
    try {
      const buffer = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: buffer });
      const pdf = await loadingTask.promise;
      pageCount = pdf.numPages;
      await loadingTask.destroy();
    } catch (err) {
      console.warn('Could not inspect PDF page count, defaulting to 1.', err);
    }

    setEncryptionStatus(`Ready for Safe Upload (${pageCount} pages, ${sizeMb})`);

    if (isNewCourse) {
      setNewCourseForm(prev => ({
        ...prev,
        pdfTitle: prev.pdfTitle || file.name.replace(/\.[^/.]+$/, ''),
        pdfFileName: file.name,
        pdfFileSize: sizeMb,
        pdfTotalPages: pageCount,
        pdfFile: file
      }));
    } else {
      setMaterialForm(prev => ({
        ...prev,
        title: prev.title || file.name.replace(/\.[^/.]+$/, ''),
        fileName: file.name,
        fileSize: sizeMb,
        totalPages: pageCount,
        pdfFile: file
      }));
    }
  };

  const handleCreateCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseForm.title || !newCourseForm.code || !newCourseForm.pdfFile) return;

    setIsUploading(true);
    setEncryptionStatus('Uploading PDF to server safe & registering in database...');
    try {
      const courseId = await onCreateCourseWithPdf({
        title: newCourseForm.title,
        code: newCourseForm.code,
        department: newCourseForm.department,
        semester: newCourseForm.semester,
        instructor: newCourseForm.instructor || currentUser.name,
        description: newCourseForm.description || 'Protected course material safe.',
        pdfTitle: newCourseForm.pdfTitle || newCourseForm.pdfFileName,
        totalPages: newCourseForm.pdfTotalPages,
        file: newCourseForm.pdfFile
      });
      setIsAddCourseModalOpen(false);
      setEncryptionStatus(null);
      if (courseId) setExpandedCourseId(courseId);
      setNewCourseForm({
        title: '',
        code: '',
        department: '',
        semester: '',
        instructor: currentUser.name,
        description: '',
        pdfTitle: '',
        pdfFileName: '',
        pdfFileSize: '',
        pdfTotalPages: 1,
        pdfFile: null
      });
    } catch (err: any) {
      setEncryptionStatus(`Upload failed: ${err?.message || 'Server error'}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddMaterialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseForMaterial || !materialForm.title || !materialForm.pdfFile) return;

    setIsUploading(true);
    setEncryptionStatus('Uploading PDF to server safe & saving in database...');
    try {
      await onUploadMaterialToCourse({
        courseId: selectedCourseForMaterial.id,
        title: materialForm.title,
        totalPages: materialForm.totalPages,
        file: materialForm.pdfFile
      });
      setSelectedCourseForMaterial(null);
      setEncryptionStatus(null);
      setMaterialForm({
        title: '',
        fileName: '',
        fileSize: '',
        totalPages: 1,
        pdfFile: null
      });
    } catch (err: any) {
      setEncryptionStatus(`Upload failed: ${err?.message || 'Server error'}`);
    } finally {
      setIsUploading(false);
    }
  };

  // Open Document Viewer
  const handleOpenMaterial = (course: Course, material: CourseMaterial) => {
    if (isStudent && !studentAccess.isActive) {
      if (onLogSecurityEvent) {
        onLogSecurityEvent({
          timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
          actorName: `${currentUser.name} (${currentUser.studentDetails?.rollNo || 'STUDENT'})`,
          actorRole: currentUser.role,
          action: 'ACCESS_EXPIRED_BLOCKED',
          documentTitle: material.title,
          ipAddress: currentUser.studentDetails?.ipAddress?.split(' ')[0] || '127.0.0.1',
          status: 'BLOCKED',
          details: 'Blocked attempt to access course material. 1-month payment window expired or unpaid.'
        });
      }
      return;
    }

    const matchedDoc = documents.find(d => d.id === material.documentRefId);
    onOpenDocument({
      id: matchedDoc?.id || material.documentRefId || material.id,
      title: material.title,
      subject: matchedDoc?.subject || course.title,
      grade: matchedDoc?.grade || course.semester,
      uploadedBy: matchedDoc?.uploadedBy || course.instructor,
      uploadedAt: material.uploadedAt,
      type: matchedDoc?.type || 'CURRICULUM_NOTES',
      classification: matchedDoc?.classification || 'CONFIDENTIAL',
      totalPages: material.totalPages,
      viewsCount: matchedDoc?.viewsCount || 0,
      fileSize: material.fileSize,
      fileName: material.fileName,
      pdfUrl: material.pdfUrl || matchedDoc?.pdfUrl,
      storageKey: material.storageKey || matchedDoc?.storageKey
    });
  };

  // Admin-only download handler (explicitly blocks Faculty & Students)
  const handleAdminDownloadDecrypted = (e: React.MouseEvent, material: CourseMaterial) => {
    e.stopPropagation();
    if (!isAdmin) return;

    const href = material.pdfUrl ? encodeURI(material.pdfUrl) : material.downloadUrl ? encodeURI(material.downloadUrl) : null;
    if (!href) return;

    if (onLogSecurityEvent) {
      onLogSecurityEvent({
        timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
        actorName: `${currentUser.name} (Admin Safe Authority)`,
        actorRole: 'ADMIN',
        action: 'ADMIN_DECRYPT_DOWNLOAD',
        documentTitle: material.title,
        ipAddress: '127.0.0.1',
        status: 'LOGGED',
        details: 'Original PDF downloaded by Administrator.'
      });
    }

    const element = document.createElement('a');
    element.href = href;
    element.download = material.fileName.endsWith('.pdf') ? material.fileName : `${material.fileName}.pdf`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const pad2 = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Course Materials & Encryption Safe</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
              AES-256 DRM Active
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Encrypted course library. 1-Month access granted upon confirmed payment. Downloads strictly Admin-only.
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={() => {
              setEncryptionStatus(null);
              setIsAddCourseModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Course (with PDF)</span>
          </button>
        )}
      </div>

      {/* Faculty Read-Only Advisory */}
      {isTeacher && (
        <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/70 text-blue-950 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-xs font-medium">
              Faculty View Mode: You can view all course materials in the protected canvas reader. Downloading PDFs is restricted to Administrators only.
            </span>
          </div>
          <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-[10px] font-bold text-blue-700 shrink-0">
            DOWNLOAD DISABLED
          </span>
        </div>
      )}

      {/* Live Days Remaining Timer Banner for Student */}
      {isStudent && (
        <div
          className={`p-5 rounded-2xl border shadow-xs transition ${
            studentAccess.isActive
              ? 'bg-gradient-to-r from-emerald-50 via-white to-teal-50 border-emerald-300 text-emerald-950'
              : studentAccess.isExpired
                ? 'bg-rose-50/80 border-rose-300 text-rose-950'
                : 'bg-amber-50/80 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`p-2.5 rounded-xl shrink-0 ${
                  studentAccess.isActive ? 'bg-emerald-600 text-white shadow-sm' : 'bg-rose-600 text-white'
                }`}
              >
                {studentAccess.isActive ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-extrabold">
                    {studentAccess.isActive
                      ? `Safe Access Active • ${studentAccess.daysRemaining} Days Remaining`
                      : studentAccess.isExpired
                        ? 'Safe Access Expired • 0 Days Remaining'
                        : 'Safe Locked • Admission Payment Required'}
                  </h3>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/80 border border-slate-200 text-slate-600">
                    {currentUser.name}
                  </span>
                </div>
                <p className="text-xs opacity-85">
                  {studentAccess.isActive ? (
                    <span>
                      Payment verified on <strong>{studentAccess.formattedPaidDate}</strong>. Course materials automatically lock after{' '}
                      <strong>{studentAccess.expiryDateString}</strong>.
                    </span>
                  ) : studentAccess.isExpired ? (
                    <span>
                      Your 1-month access window ended on <strong>{studentAccess.expiryDateString}</strong>. Contact the administrator to renew access.
                    </span>
                  ) : (
                    <span>
                      No active PAID admission found for <strong>{currentUser.name}</strong>. Access unlocks for 30 days once fee is marked PAID.
                    </span>
                  )}
                </p>

                {/* 30-day Remaining Progress Bar */}
                {studentAccess.isActive && (
                  <div className="pt-1.5 max-w-md">
                    <div className="w-full h-2 bg-emerald-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          studentAccess.daysRemaining <= 5 ? 'bg-amber-500' : 'bg-emerald-600'
                        }`}
                        style={{ width: `${studentAccess.countdown.percentRemaining}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Live Ticking Days Remaining Clock */}
            {studentAccess.isActive ? (
              <div className="flex flex-col items-start lg:items-end shrink-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1 mb-1.5">
                  <Clock className="w-3 h-3" />
                  <span>Time Remaining Until Material Lock</span>
                </span>
                <div className="flex items-center gap-1.5 font-mono">
                  <div className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg text-center min-w-[54px] shadow-2xs">
                    <div className="text-base font-extrabold text-emerald-800 leading-none">
                      {pad2(studentAccess.countdown.days)}
                    </div>
                    <div className="text-[9px] font-semibold text-slate-400 uppercase mt-0.5">Days</div>
                  </div>
                  <span className="text-emerald-600 font-bold">:</span>
                  <div className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg text-center min-w-[50px] shadow-2xs">
                    <div className="text-base font-extrabold text-emerald-800 leading-none">
                      {pad2(studentAccess.countdown.hours)}
                    </div>
                    <div className="text-[9px] font-semibold text-slate-400 uppercase mt-0.5">Hrs</div>
                  </div>
                  <span className="text-emerald-600 font-bold">:</span>
                  <div className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg text-center min-w-[50px] shadow-2xs">
                    <div className="text-base font-extrabold text-emerald-800 leading-none">
                      {pad2(studentAccess.countdown.minutes)}
                    </div>
                    <div className="text-[9px] font-semibold text-slate-400 uppercase mt-0.5">Min</div>
                  </div>
                  <span className="text-emerald-600 font-bold">:</span>
                  <div className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg text-center min-w-[50px] shadow-2xs">
                    <div className="text-base font-extrabold text-emerald-600 leading-none">
                      {pad2(studentAccess.countdown.seconds)}
                    </div>
                    <div className="text-[9px] font-semibold text-slate-400 uppercase mt-0.5">Sec</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="px-3.5 py-2 rounded-xl bg-white/80 border border-rose-200 text-rose-700 text-xs font-mono font-bold shrink-0 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>0 Days Remaining</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Search and Department Filter */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search course title, code, material..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs text-slate-400">Category:</span>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 text-slate-700 text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="ALL">All Categories</option>
            {availableDepartments.map(dept => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Course Cards */}
      <div className="space-y-3.5">
        {filteredCourses.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-xl border border-slate-200 text-slate-400 text-xs space-y-2">
            <p>No courses found in the safe.</p>
            {isAdmin && (
              <button
                onClick={() => setIsAddCourseModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Course with PDF</span>
              </button>
            )}
          </div>
        ) : (
          filteredCourses.map((course) => {
            const isExpanded = expandedCourseId === course.id;

            return (
              <div key={course.id} className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden transition">
                {/* Course Bar Header */}
                <div
                  onClick={() => setExpandedCourseId(isExpanded ? null : course.id)}
                  className="p-4 cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                        {course.code}
                      </span>
                      <span className="text-xs text-emerald-700 font-medium">
                        {course.department} • {course.semester}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900">{course.title}</h3>

                    <p className="text-xs text-slate-500 line-clamp-1 max-w-2xl">{course.description}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isAdmin && (
                      <>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEncryptionStatus(null);
                            setSelectedCourseForMaterial(course);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-md text-xs font-semibold transition"
                        >
                          <Plus className="w-3 h-3 text-emerald-600" />
                          <span>Upload PDF</span>
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setCourseToDelete(course);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md text-xs font-medium transition"
                          title="Delete Course"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Delete</span>
                        </button>
                      </>
                    )}

                    <div className="p-1 text-slate-400">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </div>
                </div>

                {/* Expanded Materials List */}
                {isExpanded && (
                  <div className="p-4 pt-1 border-t border-slate-100 bg-slate-50/50">
                    <div className="text-[11px] font-semibold text-slate-500 mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Protected PDFs in Safe ({course.materials?.length || 0})</span>
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">AES-256-GCM encrypted canvas stream</span>
                    </div>

                    <div className="space-y-2">
                      {!course.materials || course.materials.length === 0 ? (
                        <div className="p-4 bg-white rounded-lg border border-dashed border-slate-200 text-center text-xs text-slate-400">
                          No course PDFs uploaded yet.
                        </div>
                      ) : (
                        course.materials.map((mat) => {
                          const canAccess = isAdmin || (isStudent && studentAccess.isActive) || isTeacher;

                          return (
                            <div
                              key={mat.id}
                              className="p-3 bg-white rounded-lg border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs hover:border-slate-300 transition"
                            >
                              <div className="flex items-center gap-3">
                                <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg shrink-0">
                                  <FileText className="w-4 h-4" />
                                </div>
                                <div>
                                  <div className="text-xs font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                                    <span>{mat.title}</span>
                                    <span className="text-[9px] font-mono px-1.5 py-0.2 bg-slate-100 rounded text-slate-600 border">
                                      {mat.encryptionAlgorithm}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2">
                                    <span>{mat.fileName}</span>
                                    <span>•</span>
                                    <span>{mat.fileSize}</span>
                                    <span>•</span>
                                    <span>{mat.totalPages} pages</span>
                                  </div>
                                </div>
                              </div>

                              {/* Material Actions */}
                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                {isStudent && studentAccess.isActive && (
                                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-mono font-semibold">
                                    <Clock className="w-3 h-3 text-emerald-600" />
                                    <span>
                                      {studentAccess.countdown.days}d {pad2(studentAccess.countdown.hours)}h left
                                    </span>
                                  </span>
                                )}

                                {canAccess ? (
                                  <button
                                    onClick={() => handleOpenMaterial(course, mat)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg shadow-xs transition"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>View Material</span>
                                  </button>
                                ) : (
                                  <div className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-400 text-xs rounded-lg border border-slate-200 cursor-not-allowed">
                                    <Lock className="w-3 h-3" />
                                    <span>Locked ({studentAccess.isExpired ? 'Expired' : 'Unpaid'})</span>
                                  </div>
                                )}

                                {/* Admin Decrypted Download & Delete (Strictly Admin Only - Hidden from Faculty & Students) */}
                                {isAdmin && (
                                  <>
                                    <button
                                      onClick={(e) => handleAdminDownloadDecrypted(e, mat)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-emerald-400 text-xs font-medium rounded-lg transition"
                                      title="Administrator Decrypted Download"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>Download PDF</span>
                                    </button>

                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setMaterialToDelete({ course, material: mat });
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-xs font-medium rounded-lg transition"
                                      title="Delete Study PDF"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span className="hidden sm:inline">Delete</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Add Course Modal */}
      {isAddCourseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-600" />
                <span>Create Course & Upload Protected PDF</span>
              </h3>
              <button onClick={() => setIsAddCourseModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCourseSubmit} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Course Title *</label>
                  <input
                    type="text"
                    required
                    value={newCourseForm.title}
                    onChange={(e) => setNewCourseForm({ ...newCourseForm, title: e.target.value })}
                    placeholder="Enter course title"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Code *</label>
                  <input
                    type="text"
                    required
                    value={newCourseForm.code}
                    onChange={(e) => setNewCourseForm({ ...newCourseForm, code: e.target.value })}
                    placeholder="Course code"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
                  <input
                    type="text"
                    value={newCourseForm.department}
                    onChange={(e) => setNewCourseForm({ ...newCourseForm, department: e.target.value })}
                    placeholder="Enter category"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Level / Track</label>
                  <input
                    type="text"
                    value={newCourseForm.semester}
                    onChange={(e) => setNewCourseForm({ ...newCourseForm, semester: e.target.value })}
                    placeholder="Enter batch / level"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Description</label>
                <input
                  type="text"
                  value={newCourseForm.description}
                  onChange={(e) => setNewCourseForm({ ...newCourseForm, description: e.target.value })}
                  placeholder="Brief course summary"
                  className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                />
              </div>

              {/* Upload Initial PDF Material */}
              <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Upload Course PDF File *</span>
                  </span>
                  <span className="text-[10px] font-mono text-emerald-700 font-bold">AES-256-GCM Safe</span>
                </div>

                <div className="space-y-2">
                  <input
                    type="file"
                    accept=".pdf"
                    required
                    onChange={(e) => handlePdfFileSelect(e, true)}
                    className="w-full text-xs file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-emerald-600 file:text-white hover:file:bg-emerald-700 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={newCourseForm.pdfTitle}
                    onChange={(e) => setNewCourseForm({ ...newCourseForm, pdfTitle: e.target.value })}
                    placeholder="Material Title (e.g. Studio 4 — Elegance in Motion)"
                    className="w-full text-xs px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white"
                  />
                </div>

                {encryptionStatus && (
                  <div className="text-[11px] text-emerald-800 font-mono flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-emerald-600" />
                    <span>{encryptionStatus}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddCourseModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newCourseForm.pdfFile || isUploading}
                  className="px-4 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg shadow-xs transition"
                >
                  {isUploading ? 'Uploading...' : 'Save & Lock in Safe'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Material to Existing Course Modal */}
      {selectedCourseForMaterial && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <UploadCloud className="w-4 h-4 text-emerald-600" />
                <span>Upload PDF to {selectedCourseForMaterial.code}</span>
              </h3>
              <button onClick={() => setSelectedCourseForMaterial(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddMaterialSubmit} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  value={materialForm.title}
                  onChange={(e) => setMaterialForm({ ...materialForm, title: e.target.value })}
                  placeholder="e.g. Studio 4 — Elegance in Motion"
                  className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Select PDF File *</label>
                <input
                  type="file"
                  accept=".pdf"
                  required
                  onChange={(e) => handlePdfFileSelect(e, false)}
                  className="w-full text-xs file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-emerald-600 file:text-white hover:file:bg-emerald-700 cursor-pointer"
                />
              </div>

              {encryptionStatus && (
                <div className="text-[11px] text-emerald-800 font-mono flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-emerald-600" />
                  <span>{encryptionStatus}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedCourseForMaterial(null)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!materialForm.pdfFile || isUploading}
                  className="px-4 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg shadow-xs transition"
                >
                  {isUploading ? 'Uploading...' : 'Encrypt & Add'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Course Confirmation Modal */}
      {courseToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Course</h3>
                <p className="text-xs text-slate-500">This action cannot be undone.</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Are you sure you want to delete <strong className="text-slate-900">{courseToDelete.title} ({courseToDelete.code})</strong> and its {courseToDelete.materials?.length || 0} protected safe files?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setCourseToDelete(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (onDeleteCourse) onDeleteCourse(courseToDelete.id);
                  setCourseToDelete(null);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition"
              >
                Delete Course
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Individual Study PDF Confirmation Modal */}
      {materialToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Study PDF</h3>
                <p className="text-xs text-slate-500">This action cannot be undone.</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Are you sure you want to delete <strong className="text-slate-900">{materialToDelete.material.title}</strong> ({materialToDelete.material.fileName}) from <strong className="text-slate-800">{materialToDelete.course.title}</strong>?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setMaterialToDelete(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (onDeleteMaterial) await onDeleteMaterial(materialToDelete.material.id);
                  setMaterialToDelete(null);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition"
              >
                Delete PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
