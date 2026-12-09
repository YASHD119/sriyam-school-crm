import { Lead, PaymentStatus } from '../types';

export interface CountdownBreakdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMsRemaining: number;
  percentRemaining: number;
}

export interface AccessValidity {
  paymentStatus: PaymentStatus;
  paidDate?: string;
  hasPaid: boolean;
  isExpired: boolean;
  isActive: boolean;
  daysRemaining: number;
  expiryDateString: string;
  formattedPaidDate: string;
  countdown: CountdownBreakdown;
}

export const ONE_MONTH_DAYS = 30;
const ONE_MONTH_MS = ONE_MONTH_DAYS * 24 * 60 * 60 * 1000;

/**
 * Calculates 1-month access validity and live countdown breakdown based on paidDate and paymentStatus.
 */
export function checkCourseAccess(
  paymentStatus: PaymentStatus,
  paidDate?: string,
  nowMs: number = Date.now()
): AccessValidity {
  if (paymentStatus !== 'PAID' || !paidDate) {
    return {
      paymentStatus: 'UNPAID',
      paidDate,
      hasPaid: false,
      isExpired: false,
      isActive: false,
      daysRemaining: 0,
      expiryDateString: 'N/A (Payment Required)',
      formattedPaidDate: 'Not Paid',
      countdown: {
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0,
        totalMsRemaining: 0,
        percentRemaining: 0
      }
    };
  }

  // Anchor paidDate at end-of-day local time if YYYY-MM-DD so marking PAID today gives a full 30-day window
  const parsedPaidDate = paidDate.includes('T') ? new Date(paidDate) : new Date(`${paidDate}T23:59:59`);
  const paidDateTime = Number.isNaN(parsedPaidDate.getTime()) ? nowMs : parsedPaidDate.getTime();
  const expiryDateTime = paidDateTime + ONE_MONTH_MS;
  const msRemaining = Math.max(0, expiryDateTime - nowMs);
  const daysRemaining = Math.ceil(msRemaining / (1000 * 60 * 60 * 24));
  const isExpired = msRemaining <= 0;

  const days = Math.floor(msRemaining / (1000 * 60 * 60 * 24));
  const hours = Math.floor((msRemaining % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((msRemaining % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((msRemaining % (1000 * 60)) / 1000);
  const percentRemaining = Math.max(0, Math.min(100, Math.round((msRemaining / ONE_MONTH_MS) * 100)));

  const expiryDateObj = new Date(expiryDateTime);
  const expiryDateString = expiryDateObj.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const paidDateDisplayObj = new Date(paidDate.includes('T') ? paidDate : `${paidDate}T00:00:00`);
  const formattedPaidDate = Number.isNaN(paidDateDisplayObj.getTime())
    ? paidDate
    : paidDateDisplayObj.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });

  return {
    paymentStatus: 'PAID',
    paidDate,
    hasPaid: true,
    isExpired,
    isActive: !isExpired,
    daysRemaining: isExpired ? 0 : daysRemaining,
    expiryDateString,
    formattedPaidDate,
    countdown: {
      days,
      hours,
      minutes,
      seconds,
      totalMsRemaining: msRemaining,
      percentRemaining
    }
  };
}

/**
 * Finds matching admission record for a student strictly by email or name.
 */
export function findStudentAdmission(leads: Lead[], studentEmail?: string, studentName?: string): Lead | undefined {
  if (!leads || leads.length === 0) return undefined;

  if (studentEmail) {
    const normalizedEmail = studentEmail.trim().toLowerCase();
    const matchByEmail = leads.find(
      l => l.email && l.email.trim().toLowerCase() === normalizedEmail
    );
    if (matchByEmail) return matchByEmail;
  }

  if (studentName) {
    const normalizedName = studentName.trim().toLowerCase();
    const matchByName = leads.find(
      l => l.studentName.trim().toLowerCase() === normalizedName
    );
    if (matchByName) return matchByName;
  }

  return undefined;
}
