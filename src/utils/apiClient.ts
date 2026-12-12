import {
  Course,
  Lead,
  PaymentStatus,
  ProtectedDocument,
  RegisteredUser,
  SecurityAuditLog,
  SignupRequest,
  UserSession,
  UserRole
} from '../types';

export interface BootstrapPayload {
  leads: Lead[];
  courses: Course[];
  documents: ProtectedDocument[];
  signupRequests: SignupRequest[];
  registeredUsers: RegisteredUser[];
}

const API_BASE = '/api/index.php';

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Unexpected server response (${res.status})`);
  }
}

export async function fetchBootstrapState(): Promise<BootstrapPayload> {
  const res = await fetch(`${API_BASE}?action=bootstrap`, {
    method: 'GET',
    headers: { Accept: 'application/json' }
  });
  const json = await parseJson<{ ok: boolean; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) {
    throw new Error(json.message || 'Failed to load CRM database state');
  }
  return json.data;
}

export async function apiLogin(
  username: string,
  password: string
): Promise<{ ok: boolean; user?: UserSession; message?: string }> {
  const res = await fetch(`${API_BASE}?action=login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  return parseJson(res);
}

export async function apiGoogleSignIn(
  email: string
): Promise<{ ok: boolean; user?: UserSession; message?: string }> {
  const res = await fetch(`${API_BASE}?action=google_signin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  });
  return parseJson(res);
}

export async function apiSubmitSignup(
  payload: Omit<SignupRequest, 'id' | 'status' | 'requestedAt'>
): Promise<{ ok: boolean; message: string; request?: SignupRequest }> {
  const res = await fetch(`${API_BASE}?action=signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return parseJson(res);
}

export async function apiApproveSignup(
  id: string,
  role: 'STUDENT' | 'TEACHER',
  addStudentToAdmissions: boolean
): Promise<BootstrapPayload> {
  const res = await fetch(`${API_BASE}?action=signup_approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, role, addStudentToAdmissions })
  });
  const json = await parseJson<{ ok: boolean; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) throw new Error(json.message || 'Failed to approve user');
  return json.data;
}

export async function apiRejectSignup(id: string): Promise<BootstrapPayload> {
  const res = await fetch(`${API_BASE}?action=signup_reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id })
  });
  const json = await parseJson<{ ok: boolean; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) throw new Error(json.message || 'Failed to reject request');
  return json.data;
}

export async function apiAddLead(lead: Omit<Lead, 'id' | 'createdAt'>): Promise<BootstrapPayload> {
  const res = await fetch(`${API_BASE}?action=lead_add`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(lead)
  });
  const json = await parseJson<{ ok: boolean; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) throw new Error(json.message || 'Failed to add admission');
  return json.data;
}

export async function apiBulkAddLeads(leads: Omit<Lead, 'id' | 'createdAt'>[]): Promise<BootstrapPayload> {
  const res = await fetch(`${API_BASE}?action=leads_bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ leads })
  });
  const json = await parseJson<{ ok: boolean; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) throw new Error(json.message || 'Failed to import Excel admissions');
  return json.data;
}

export async function apiUpdateLeadStatus(id: string, status: Lead['status']): Promise<BootstrapPayload> {
  const res = await fetch(`${API_BASE}?action=lead_status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, status })
  });
  const json = await parseJson<{ ok: boolean; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) throw new Error(json.message || 'Failed to update status');
  return json.data;
}

export async function apiUpdateLeadPayment(
  id: string,
  paymentStatus: PaymentStatus,
  paidDate?: string,
  assignedCourseId?: string
): Promise<BootstrapPayload> {
  const res = await fetch(`${API_BASE}?action=lead_payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, paymentStatus, paidDate, assignedCourseId })
  });
  const json = await parseJson<{ ok: boolean; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) throw new Error(json.message || 'Failed to update payment');
  return json.data;
}

export async function apiDeleteLead(id: string, actorRole: UserRole): Promise<BootstrapPayload> {
  const res = await fetch(`${API_BASE}?action=lead_delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, actorRole })
  });
  const json = await parseJson<{ ok: boolean; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) throw new Error(json.message || 'Failed to delete admission');
  return json.data;
}

export async function apiCreateCourseWithPdf(params: {
  title: string;
  code: string;
  department: string;
  semester: string;
  instructor: string;
  description: string;
  pdfTitle: string;
  totalPages: number;
  file: File;
}): Promise<{ courseId: string; data: BootstrapPayload }> {
  const fd = new FormData();
  fd.append('title', params.title);
  fd.append('code', params.code);
  fd.append('department', params.department);
  fd.append('semester', params.semester);
  fd.append('instructor', params.instructor);
  fd.append('description', params.description);
  fd.append('pdfTitle', params.pdfTitle);
  fd.append('totalPages', String(params.totalPages));
  fd.append('file', params.file);

  const res = await fetch(`${API_BASE}?action=course_create`, {
    method: 'POST',
    body: fd
  });
  const json = await parseJson<{ ok: boolean; courseId?: string; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) throw new Error(json.message || 'Failed to upload course PDF');
  return { courseId: json.courseId || '', data: json.data };
}

export async function apiAddMaterialToCourse(params: {
  courseId: string;
  title: string;
  totalPages: number;
  file: File;
}): Promise<BootstrapPayload> {
  const fd = new FormData();
  fd.append('courseId', params.courseId);
  fd.append('title', params.title);
  fd.append('totalPages', String(params.totalPages));
  fd.append('file', params.file);

  const res = await fetch(`${API_BASE}?action=material_add`, {
    method: 'POST',
    body: fd
  });
  const json = await parseJson<{ ok: boolean; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) throw new Error(json.message || 'Failed to upload PDF');
  return json.data;
}

export async function apiDeleteCourse(id: string): Promise<BootstrapPayload> {
  const res = await fetch(`${API_BASE}?action=course_delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id })
  });
  const json = await parseJson<{ ok: boolean; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) throw new Error(json.message || 'Failed to delete course');
  return json.data;
}

export async function apiDeleteMaterial(id: string): Promise<BootstrapPayload> {
  const res = await fetch(`${API_BASE}?action=material_delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id })
  });
  const json = await parseJson<{ ok: boolean; data?: BootstrapPayload; message?: string }>(res);
  if (!json.ok || !json.data) throw new Error(json.message || 'Failed to delete study PDF');
  return json.data;
}

export async function apiLogAuditEvent(event: Omit<SecurityAuditLog, 'id'>): Promise<void> {
  try {
    await fetch(`${API_BASE}?action=audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event)
    });
  } catch {}
}
