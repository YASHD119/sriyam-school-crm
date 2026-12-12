import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import {
  UserPlus,
  Search,
  Plus,
  CheckCircle2,
  X,
  CreditCard,
  Lock,
  Unlock,
  AlertCircle,
  Layers,
  BookOpen,
  FileSpreadsheet,
  Download,
  UploadCloud,
  Trash2,
  AlertTriangle
} from 'lucide-react';
import { Lead, PaymentStatus, Course } from '../types';
import { checkCourseAccess } from '../utils/accessControl';

interface LeadPipelineViewProps {
  leads: Lead[];
  courses: Course[];
  isAdmin?: boolean;
  onAddLead: (lead: Omit<Lead, 'id' | 'createdAt'>) => void;
  onBulkAddLeads?: (leads: Omit<Lead, 'id' | 'createdAt'>[]) => void;
  onUpdateLeadStatus: (leadId: string, nextStatus: Lead['status']) => void;
  onUpdateLeadPayment: (leadId: string, paymentStatus: PaymentStatus, paidDate?: string, assignedCourseId?: string) => void;
  onDeleteLead?: (leadId: string) => Promise<void> | void;
}

const STAGES: { id: Lead['status']; title: string; color: string }[] = [
  { id: 'NEW_INQUIRY', title: 'New Inquiries', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  { id: 'CAMPUS_TOUR', title: 'Counseling', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  { id: 'TEST_SCHEDULED', title: 'Evaluation', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  { id: 'OFFER_MADE', title: 'Offer Sent', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { id: 'ENROLLED', title: 'Enrolled', color: 'bg-teal-50 text-teal-800 border-teal-200' }
];

function formatExcelDate(val: unknown, fallbackDate: string): string {
  if (!val) return fallbackDate;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const yyyy = val.getFullYear();
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const dd = String(val.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }
  return fallbackDate;
}

function getCol(row: Record<string, unknown>, candidates: string[]): string {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const found = entries.find(([k]) => k.toLowerCase().replace(/[^a-z0-9]/g, '') === cand);
    if (found && found[1] !== undefined && found[1] !== null && String(found[1]).trim() !== '') {
      return String(found[1]).trim();
    }
  }
  return '';
}

export const LeadPipelineView: React.FC<LeadPipelineViewProps> = ({
  leads,
  courses,
  isAdmin = false,
  onAddLead,
  onBulkAddLeads,
  onUpdateLeadStatus,
  onUpdateLeadPayment,
  onDeleteLead
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTrack, setSelectedTrack] = useState<string>('ALL');
  const [selectedPaymentFilter, setSelectedPaymentFilter] = useState<'ALL' | 'PAID_ACTIVE' | 'PAID_EXPIRED' | 'UNPAID'>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'pipeline'>('table');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [leadToDelete, setLeadToDelete] = useState<Lead | null>(null);

  // Excel import state
  const [excelFileName, setExcelFileName] = useState<string>('');
  const [excelPreviewRows, setExcelPreviewRows] = useState<Omit<Lead, 'id' | 'createdAt'>[]>([]);
  const [excelError, setExcelError] = useState<string | null>(null);

  const todayStr = new Date().toISOString().split('T')[0];

  const [formData, setFormData] = useState({
    studentName: '',
    guardianName: '',
    email: '',
    phone: '',
    gradeApplying: courses[0]?.semester || '',
    status: 'ENROLLED' as Lead['status'],
    source: 'WEBSITE' as Lead['source'],
    lastContacted: 'Today',
    notes: '',
    priority: 'HIGH' as Lead['priority'],
    paymentStatus: 'PAID' as PaymentStatus,
    paidDate: todayStr,
    assignedCourseId: courses[0]?.id || ''
  });

  // Summary KPIs
  const summary = leads.reduce(
    (acc, lead) => {
      acc.total++;
      const access = checkCourseAccess(lead.paymentStatus, lead.paidDate);
      if (lead.paymentStatus === 'PAID') {
        if (access.isActive) acc.paidActive++;
        else acc.paidExpired++;
      } else {
        acc.unpaid++;
      }
      return acc;
    },
    { total: 0, paidActive: 0, paidExpired: 0, unpaid: 0 }
  );

  const availableTracks = Array.from(new Set(leads.map(l => l.gradeApplying).filter(Boolean)));

  const filteredLeads = leads.filter(l => {
    const matchesSearch =
      l.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.guardianName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.phone.includes(searchTerm);
    const matchesTrack = selectedTrack === 'ALL' || l.gradeApplying === selectedTrack;

    const access = checkCourseAccess(l.paymentStatus, l.paidDate);
    let matchesPayment = true;
    if (selectedPaymentFilter === 'PAID_ACTIVE') {
      matchesPayment = l.paymentStatus === 'PAID' && access.isActive;
    } else if (selectedPaymentFilter === 'PAID_EXPIRED') {
      matchesPayment = l.paymentStatus === 'PAID' && access.isExpired;
    } else if (selectedPaymentFilter === 'UNPAID') {
      matchesPayment = l.paymentStatus === 'UNPAID';
    }

    return matchesSearch && matchesTrack && matchesPayment;
  });

  const handleSubmitNewLead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.studentName || !formData.phone) return;
    onAddLead({
      ...formData,
      paidDate: formData.paymentStatus === 'PAID' ? formData.paidDate || todayStr : undefined
    });
    setIsAddModalOpen(false);
    setFormData({
      studentName: '',
      guardianName: '',
      email: '',
      phone: '',
      gradeApplying: courses[0]?.semester || '',
      status: 'ENROLLED',
      source: 'WEBSITE',
      lastContacted: 'Today',
      notes: '',
      priority: 'HIGH',
      paymentStatus: 'PAID',
      paidDate: todayStr,
      assignedCourseId: courses[0]?.id || ''
    });
  };

  const handleInlinePaymentChange = (leadId: string, newStatus: PaymentStatus, currentPaidDate?: string) => {
    const updatedDate = newStatus === 'PAID' ? currentPaidDate || todayStr : undefined;
    onUpdateLeadPayment(leadId, newStatus, updatedDate);
  };

  const handleInlineDateChange = (leadId: string, newDate: string, currentStatus: PaymentStatus) => {
    onUpdateLeadPayment(leadId, currentStatus, newDate);
  };

  // Download sample Excel (.xlsx) template
  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        'Student Name': '',
        'Guardian Name': '',
        Phone: '',
        Email: '',
        'Batch / Level': courses[0]?.semester || '',
        'Course Code': courses[0]?.code || '',
        'Payment Status': 'PAID',
        'Payment Date': todayStr,
        Notes: ''
      }
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Admissions');
    XLSX.writeFile(wb, 'Sriyam_Admissions_Template.xlsx');
  };

  // Parse uploaded Excel/CSV sheet
  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setExcelError(null);
    setExcelFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setExcelError('The Excel file does not contain any worksheets.');
        setExcelPreviewRows([]);
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

      if (rawRows.length === 0) {
        setExcelError('No admission rows were found in the uploaded sheet.');
        setExcelPreviewRows([]);
        return;
      }

      const parsed: Omit<Lead, 'id' | 'createdAt'>[] = [];

      for (const row of rawRows) {
        const studentName = getCol(row, ['studentname', 'name', 'fullname', 'student', 'candidate']);
        if (!studentName) continue;

        const guardianName = getCol(row, ['guardianname', 'guardian', 'parentname', 'parent', 'contactname']);
        const phone = getCol(row, ['phone', 'phonenumber', 'mobile', 'mobilenumber', 'contact']) || 'Not provided';
        const email = getCol(row, ['email', 'emailaddress', 'mail']);
        const gradeApplying =
          getCol(row, ['batchlevel', 'batch', 'level', 'track', 'grade', 'gradeapplying', 'course']) ||
          courses[0]?.semester ||
          '';
        const courseCode = getCol(row, ['coursecode', 'code']);
        const matchedCourse =
          courses.find(c => c.code.toLowerCase() === courseCode.toLowerCase()) || courses[0];

        const rawPay = getCol(row, ['paymentstatus', 'payment', 'status', 'feestatus']).toUpperCase();
        const paymentStatus: PaymentStatus = rawPay === 'PAID' || rawPay === 'YES' ? 'PAID' : 'UNPAID';

        const rawDateEntry = Object.entries(row).find(([k]) =>
          ['paymentdate', 'paiddate', 'datepaid', 'date'].includes(k.toLowerCase().replace(/[^a-z0-9]/g, ''))
        );
        const paidDate = paymentStatus === 'PAID' ? formatExcelDate(rawDateEntry?.[1], todayStr) : undefined;
        const notes = getCol(row, ['notes', 'remarks', 'comment']) || `Imported via ${file.name}`;

        parsed.push({
          studentName,
          guardianName,
          email,
          phone,
          gradeApplying,
          status: 'ENROLLED',
          source: 'WEBSITE',
          lastContacted: 'Today',
          notes,
          priority: 'HIGH',
          paymentStatus,
          paidDate,
          assignedCourseId: matchedCourse?.id || ''
        });
      }

      if (parsed.length === 0) {
        setExcelError('Could not detect any rows with a "Student Name" or "Name" column.');
        setExcelPreviewRows([]);
        return;
      }

      setExcelPreviewRows(parsed);
    } catch (err: any) {
      console.error('Excel parse error:', err);
      setExcelError(err?.message || 'Failed to read Excel file. Please ensure it is a valid .xlsx, .xls, or .csv.');
      setExcelPreviewRows([]);
    }
  };

  const handleConfirmExcelImport = async () => {
    if (excelPreviewRows.length === 0) return;
    if (onBulkAddLeads) {
      await onBulkAddLeads(excelPreviewRows);
    } else {
      for (const item of excelPreviewRows) {
        await onAddLead(item);
      }
    }
    setIsExcelModalOpen(false);
    setExcelFileName('');
    setExcelPreviewRows([]);
    setExcelError(null);
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Admissions & Enrollment</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage student admissions individually or via Excel, and control 1-month course material safe access.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Table View
            </button>
            <button
              onClick={() => setViewMode('pipeline')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                viewMode === 'pipeline' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pipeline Board
            </button>
          </div>

          <button
            onClick={() => {
              setExcelFileName('');
              setExcelPreviewRows([]);
              setExcelError(null);
              setIsExcelModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-semibold rounded-lg shadow-2xs transition"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Import Excel</span>
          </button>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>New Admission</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          onClick={() => setSelectedPaymentFilter('ALL')}
          className={`cursor-pointer p-4 rounded-xl border bg-white transition hover:shadow-xs ${
            selectedPaymentFilter === 'ALL' ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Total Admissions</span>
            <Layers className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{summary.total}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">All registered students</div>
        </div>

        <div
          onClick={() => setSelectedPaymentFilter('PAID_ACTIVE')}
          className={`cursor-pointer p-4 rounded-xl border bg-white transition hover:shadow-xs ${
            selectedPaymentFilter === 'PAID_ACTIVE' ? 'border-emerald-500 ring-1 ring-emerald-500 bg-emerald-50/20' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-emerald-700 font-medium mb-1">
            <span>Paid (Safe Active)</span>
            <Unlock className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700">{summary.paidActive}</div>
          <div className="text-[11px] text-emerald-600/80 mt-0.5">Active &lt; 30-day window</div>
        </div>

        <div
          onClick={() => setSelectedPaymentFilter('PAID_EXPIRED')}
          className={`cursor-pointer p-4 rounded-xl border bg-white transition hover:shadow-xs ${
            selectedPaymentFilter === 'PAID_EXPIRED' ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/20' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-rose-700 font-medium mb-1">
            <span>Timeframe Expired</span>
            <Lock className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-700">{summary.paidExpired}</div>
          <div className="text-[11px] text-rose-600/80 mt-0.5">&gt; 30 days since payment</div>
        </div>

        <div
          onClick={() => setSelectedPaymentFilter('UNPAID')}
          className={`cursor-pointer p-4 rounded-xl border bg-white transition hover:shadow-xs ${
            selectedPaymentFilter === 'UNPAID' ? 'border-amber-500 ring-1 ring-amber-500 bg-amber-50/20' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-amber-800 font-medium mb-1">
            <span>Unpaid / Locked</span>
            <AlertCircle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-800">{summary.unpaid}</div>
          <div className="text-[11px] text-amber-700/80 mt-0.5">Awaiting fee receipt</div>
        </div>
      </div>

      {/* Search and Filters Bar */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search student, guardian, email, phone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="flex items-center gap-1">
            <span className="text-xs text-slate-400 mr-1 hidden sm:inline">Status:</span>
            {(['ALL', 'PAID_ACTIVE', 'PAID_EXPIRED', 'UNPAID'] as const).map(filter => (
              <button
                key={filter}
                onClick={() => setSelectedPaymentFilter(filter)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                  selectedPaymentFilter === filter ? 'bg-slate-900 text-white font-semibold' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {filter === 'ALL' ? 'All' : filter === 'PAID_ACTIVE' ? 'Active' : filter === 'PAID_EXPIRED' ? 'Expired' : 'Unpaid'}
              </button>
            ))}
          </div>

          <div className="h-4 w-px bg-slate-200 mx-1 hidden sm:block" />

          <select
            value={selectedTrack}
            onChange={(e) => setSelectedTrack(e.target.value)}
            className="bg-slate-50 border border-slate-200 text-slate-700 text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="ALL">All Tracks</option>
            {availableTracks.map(track => (
              <option key={track} value={track}>
                {track}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Table View */}
      {viewMode === 'table' ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-3">Student & Contact</th>
                  <th className="py-3 px-3">Assigned Course</th>
                  <th className="py-3 px-3">Stage</th>
                  <th className="py-3 px-3">Payment Status</th>
                  <th className="py-3 px-3">Payment Date</th>
                  <th className="py-3 px-3">1-Month Safe Timer</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      {leads.length === 0 ? (
                        <div className="space-y-3">
                          <p>No admissions recorded yet. Add manually or import an Excel sheet.</p>
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => setIsExcelModalOpen(true)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-semibold transition"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Import from Excel</span>
                            </button>
                            <button
                              onClick={() => setIsAddModalOpen(true)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add First Admission</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        'No admission records match your search filters.'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => {
                    const access = checkCourseAccess(lead.paymentStatus, lead.paidDate);
                    const assignedCourse = courses.find(c => c.id === lead.assignedCourseId) || courses[0];

                    return (
                      <tr key={lead.id} className="hover:bg-slate-50/60 transition">
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900 text-xs">{lead.studentName}</div>
                          {lead.guardianName && (
                            <div className="text-[11px] text-slate-500 mt-0.5">Guardian: {lead.guardianName}</div>
                          )}
                          <div className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
                            <span>{lead.phone}</span>
                            {lead.email && (
                              <>
                                <span>•</span>
                                <span className="truncate max-w-[140px]">{lead.email}</span>
                              </>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="text-slate-800 font-medium">{lead.gradeApplying}</div>
                          {assignedCourse && (
                            <div className="inline-flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/50 mt-1">
                              <BookOpen className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[170px]">{assignedCourse.title}</span>
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <span
                            className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                              lead.status === 'ENROLLED'
                                ? 'bg-teal-50 text-teal-800 border-teal-200'
                                : lead.status === 'OFFER_MADE'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : lead.status === 'TEST_SCHEDULED'
                                    ? 'bg-purple-50 text-purple-800 border-purple-200'
                                    : 'bg-blue-50 text-blue-800 border-blue-200'
                            }`}
                          >
                            {lead.status.replace('_', ' ')}
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          <select
                            value={lead.paymentStatus}
                            onChange={(e) => handleInlinePaymentChange(lead.id, e.target.value as PaymentStatus, lead.paidDate)}
                            className={`text-xs font-semibold rounded-lg px-2 py-1.5 border transition cursor-pointer focus:outline-none focus:ring-2 ${
                              lead.paymentStatus === 'PAID'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 focus:ring-emerald-400'
                                : 'bg-slate-50 text-slate-700 border-slate-300 focus:ring-slate-400'
                            }`}
                          >
                            <option value="PAID">✓ PAID</option>
                            <option value="UNPAID">✕ UNPAID</option>
                          </select>
                        </td>

                        <td className="py-3 px-3">
                          {lead.paymentStatus === 'PAID' ? (
                            <input
                              type="date"
                              value={lead.paidDate || todayStr}
                              onChange={(e) => handleInlineDateChange(lead.id, e.target.value, lead.paymentStatus)}
                              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-700 font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                            />
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">—</span>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          {lead.paymentStatus === 'PAID' ? (
                            access.isActive ? (
                              <div className="space-y-0.5">
                                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  <Unlock className="w-3 h-3 text-emerald-600" />
                                  <span>{access.daysRemaining} days left</span>
                                </div>
                                <div className="text-[10px] text-slate-400">Expires {access.expiryDateString}</div>
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-200">
                                  <Lock className="w-3 h-3 text-rose-600" />
                                  <span>Access Expired</span>
                                </div>
                                <div className="text-[10px] text-rose-500">Ended {access.expiryDateString}</div>
                              </div>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] text-slate-500 bg-slate-100">
                              <Lock className="w-3 h-3 text-slate-400" />
                              <span>Safe Locked</span>
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <button
                              onClick={() => setSelectedLead(lead)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition"
                            >
                              Details
                            </button>
                            {isAdmin && (
                              <button
                                onClick={() => setLeadToDelete(lead)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition"
                                title="Delete Admission (Admin Only)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Kanban Pipeline Board */
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {STAGES.map((stage) => {
            const stageLeads = filteredLeads.filter(l => l.status === stage.id);

            return (
              <div key={stage.id} className="flex flex-col bg-slate-100/70 rounded-xl p-3 border border-slate-200 min-h-[500px]">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 mb-2.5 px-1">
                  <span className="text-xs font-bold text-slate-700">{stage.title}</span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white text-slate-600 shadow-2xs border border-slate-200">
                    {stageLeads.length}
                  </span>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto">
                  {stageLeads.length === 0 ? (
                    <div className="h-28 border border-dashed border-slate-200 rounded-lg flex items-center justify-center text-slate-400 text-xs">
                      No candidates
                    </div>
                  ) : (
                    stageLeads.map((lead) => {
                      const access = checkCourseAccess(lead.paymentStatus, lead.paidDate);

                      return (
                        <div
                          key={lead.id}
                          onClick={() => setSelectedLead(lead)}
                          className="bg-white rounded-lg p-3 border border-slate-200 hover:border-emerald-400 shadow-2xs hover:shadow-xs transition cursor-pointer group"
                        >
                          <div className="flex items-center justify-between gap-1 mb-1.5">
                            <span className="text-[10px] font-semibold text-slate-500 truncate">{lead.gradeApplying}</span>
                            <div className="flex items-center gap-1">
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                  lead.priority === 'HIGH' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {lead.priority}
                              </span>
                              {isAdmin && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLeadToDelete(lead);
                                  }}
                                  className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition"
                                  title="Delete Admission"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <h4 className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 transition">
                            {lead.studentName}
                          </h4>
                          {lead.guardianName && (
                            <p className="text-[11px] text-slate-500 mb-2">Guardian: {lead.guardianName}</p>
                          )}

                          <div
                            className="pt-2 border-t border-slate-100 flex items-center justify-between"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="text-[10px] text-slate-400">Payment:</span>
                            <select
                              value={lead.paymentStatus}
                              onChange={(e) => handleInlinePaymentChange(lead.id, e.target.value as PaymentStatus, lead.paidDate)}
                              className={`text-[10px] font-bold rounded px-1.5 py-0.5 border ${
                                lead.paymentStatus === 'PAID'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                  : 'bg-slate-50 text-slate-700 border-slate-300'
                              }`}
                            >
                              <option value="PAID">PAID</option>
                              <option value="UNPAID">UNPAID</option>
                            </select>
                          </div>

                          <div className="mt-1.5">
                            {lead.paymentStatus === 'PAID' ? (
                              access.isActive ? (
                                <div className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded flex items-center gap-1">
                                  <Unlock className="w-2.5 h-2.5" />
                                  <span>Safe: {access.daysRemaining}d left</span>
                                </div>
                              ) : (
                                <div className="text-[10px] font-medium text-rose-700 bg-rose-50 px-2 py-0.5 rounded flex items-center gap-1">
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>Expired</span>
                                </div>
                              )
                            ) : (
                              <div className="text-[10px] text-slate-400 bg-slate-50 px-2 py-0.5 rounded flex items-center gap-1">
                                <Lock className="w-2.5 h-2.5" />
                                <span>Locked</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Import Excel Modal */}
      {isExcelModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Import Admissions from Excel Sheet</h3>
                  <p className="text-[11px] text-slate-500">Supports .xlsx, .xls, and .csv spreadsheets</p>
                </div>
              </div>
              <button onClick={() => setIsExcelModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto flex-1 pr-1">
              <div className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-emerald-950">
                  <div className="font-bold">Need the exact spreadsheet format?</div>
                  <div className="text-[11px] text-emerald-800/80 mt-0.5">
                    Columns: Student Name, Guardian Name, Phone, Email, Batch / Level, Course Code, Payment Status (PAID/UNPAID), Payment Date
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-semibold shrink-0 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Sample (.xlsx)</span>
                </button>
              </div>

              <label className="block p-6 border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-xl bg-slate-50/70 hover:bg-emerald-50/30 transition cursor-pointer text-center">
                <UploadCloud className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                <div className="text-xs font-bold text-slate-800">
                  {excelFileName ? `Selected: ${excelFileName}` : 'Click to upload Excel / CSV file'}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">.xlsx, .xls, or .csv accepted</div>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelFileChange}
                  className="hidden"
                />
              </label>

              {excelError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{excelError}</span>
                </div>
              )}

              {excelPreviewRows.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
                    <span>Preview Parsed Admissions ({excelPreviewRows.length} ready)</span>
                    <span className="text-[11px] text-emerald-700 font-semibold">1-Month timers calculated automatically</span>
                  </div>
                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold sticky top-0">
                        <tr>
                          <th className="py-2 px-3">Student</th>
                          <th className="py-2 px-3">Phone</th>
                          <th className="py-2 px-3">Email</th>
                          <th className="py-2 px-3">Payment</th>
                          <th className="py-2 px-3">Date Paid</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {excelPreviewRows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-semibold text-slate-900">{row.studentName}</td>
                            <td className="py-2 px-3 font-mono text-slate-600">{row.phone}</td>
                            <td className="py-2 px-3 text-slate-600">{row.email || '—'}</td>
                            <td className="py-2 px-3">
                              <span
                                className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                                  row.paymentStatus === 'PAID'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {row.paymentStatus}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-600">{row.paidDate || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-4 mt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsExcelModalOpen(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={excelPreviewRows.length === 0}
                onClick={handleConfirmExcelImport}
                className="px-4 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg shadow-xs transition"
              >
                Import {excelPreviewRows.length > 0 ? `${excelPreviewRows.length} ` : ''}Admissions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add New Admission Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-600" />
                <span>New Student Admission</span>
              </h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitNewLead} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Student Full Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.studentName}
                    onChange={(e) => setFormData({ ...formData, studentName: e.target.value })}
                    placeholder="Enter student name"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Guardian / Contact Name</label>
                  <input
                    type="text"
                    value={formData.guardianName}
                    onChange={(e) => setFormData({ ...formData, guardianName: e.target.value })}
                    placeholder="Optional"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+91 98000 00000"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Email Address</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="student@example.com"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Batch / Level</label>
                  <input
                    type="text"
                    value={formData.gradeApplying}
                    onChange={(e) => setFormData({ ...formData, gradeApplying: e.target.value })}
                    placeholder="Enter batch or level"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Attach Course Safe</label>
                  <select
                    value={formData.assignedCourseId}
                    onChange={(e) => setFormData({ ...formData, assignedCourseId: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                  >
                    {courses.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Payment Section */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Admission Payment & 1-Month Safe Access</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Payment Status *</label>
                    <select
                      value={formData.paymentStatus}
                      onChange={(e) => setFormData({ ...formData, paymentStatus: e.target.value as PaymentStatus })}
                      className="w-full text-xs font-semibold px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                    >
                      <option value="PAID">PAID (Grant 1-Month Access)</option>
                      <option value="UNPAID">UNPAID (Keep Safe Locked)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Payment Date</label>
                    <input
                      type="date"
                      disabled={formData.paymentStatus !== 'PAID'}
                      value={formData.paidDate}
                      onChange={(e) => setFormData({ ...formData, paidDate: e.target.value })}
                      className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 font-mono"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Admission Notes</label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Counseling or batch notes..."
                  className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs transition"
                >
                  Save Admission
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lead Detail Modal */}
      {selectedLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                  {selectedLead.gradeApplying}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">{selectedLead.studentName}</h3>
              </div>
              <button onClick={() => setSelectedLead(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs text-slate-600">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Guardian:</span>
                  <span className="font-semibold text-slate-800">{selectedLead.guardianName || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Phone:</span>
                  <span className="font-semibold text-slate-800">{selectedLead.phone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Email:</span>
                  <span className="font-semibold text-slate-800">{selectedLead.email || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Stage:</span>
                  <span className="font-bold text-emerald-700">{selectedLead.status}</span>
                </div>
              </div>

              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-950">Payment Status:</span>
                  <select
                    value={selectedLead.paymentStatus}
                    onChange={(e) => {
                      const newStatus = e.target.value as PaymentStatus;
                      handleInlinePaymentChange(selectedLead.id, newStatus, selectedLead.paidDate);
                      setSelectedLead({
                        ...selectedLead,
                        paymentStatus: newStatus,
                        paidDate: newStatus === 'PAID' ? selectedLead.paidDate || todayStr : undefined
                      });
                    }}
                    className="text-xs font-bold rounded-lg px-2 py-1 bg-white border border-emerald-300"
                  >
                    <option value="PAID">PAID</option>
                    <option value="UNPAID">UNPAID</option>
                  </select>
                </div>

                {selectedLead.paymentStatus === 'PAID' ? (
                  <div className="space-y-1 pt-1.5 border-t border-emerald-200">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Date Paid:</span>
                      <input
                        type="date"
                        value={selectedLead.paidDate || todayStr}
                        onChange={(e) => {
                          handleInlineDateChange(selectedLead.id, e.target.value, selectedLead.paymentStatus);
                          setSelectedLead({ ...selectedLead, paidDate: e.target.value });
                        }}
                        className="text-xs px-2 py-0.5 border border-emerald-300 rounded font-mono bg-white"
                      />
                    </div>
                    {(() => {
                      const acc = checkCourseAccess(selectedLead.paymentStatus, selectedLead.paidDate);
                      return acc.isActive ? (
                        <div className="p-2 bg-emerald-100 rounded text-emerald-900 font-medium text-[11px] flex items-center gap-1.5">
                          <Unlock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span>
                            Safe Access Active: {acc.daysRemaining} days left (Expires {acc.expiryDateString})
                          </span>
                        </div>
                      ) : (
                        <div className="p-2 bg-rose-100 rounded text-rose-900 font-medium text-[11px] flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                          <span>Access Expired: Ended on {acc.expiryDateString}</span>
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="p-2 bg-slate-100 rounded text-slate-700 text-[11px] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Safe Locked. Change to PAID above to unlock 1 month of study materials.</span>
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-bold text-slate-800 mb-1">Notes</h4>
                <p className="p-2.5 bg-amber-50/60 border border-amber-200/60 rounded-xl text-slate-700 leading-relaxed text-xs">
                  {selectedLead.notes || 'No notes recorded yet.'}
                </p>
              </div>

              {(isAdmin || selectedLead.status !== 'ENROLLED') && (
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    {isAdmin && (
                      <button
                        onClick={() => {
                          const target = selectedLead;
                          setSelectedLead(null);
                          setLeadToDelete(target);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 font-semibold rounded-lg text-xs transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Admission</span>
                      </button>
                    )}
                  </div>
                  {selectedLead.status !== 'ENROLLED' && (
                    <button
                      onClick={() => {
                        onUpdateLeadStatus(selectedLead.id, 'ENROLLED');
                        setSelectedLead(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs shadow-xs transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Confirm Enrollment</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Admission Confirmation Modal (Admin Only) */}
      {isAdmin && leadToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Admission</h3>
                <p className="text-xs text-slate-500">This action cannot be undone.</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Are you sure you want to permanently delete the admission record for{' '}
              <strong className="text-slate-900">{leadToDelete.studentName}</strong>
              {leadToDelete.email ? ` (${leadToDelete.email})` : ''}?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setLeadToDelete(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (onDeleteLead) await onDeleteLead(leadToDelete.id);
                  setLeadToDelete(null);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition"
              >
                Delete Admission
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
