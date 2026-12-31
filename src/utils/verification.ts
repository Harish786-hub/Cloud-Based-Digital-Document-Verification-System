export type VerificationStatus =
  | 'Pending'
  | 'Under Review'
  | 'Approved'
  | 'Rejected';

export type DocumentType =
  | 'Passport'
  | 'Driver License'
  | 'National ID'
  | 'Residence Permit';

export type AllowedMimeType =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp';

export const DOCUMENT_TYPES: DocumentType[] = [
  'Passport',
  'Driver License',
  'National ID',
  'Residence Permit',
];

export const VERIFICATION_STATUSES: VerificationStatus[] = [
  'Pending',
  'Under Review',
  'Approved',
  'Rejected',
];

export const ADMIN_DECISION_STATUSES: Exclude<VerificationStatus, 'Pending'>[] = [
  'Under Review',
  'Approved',
  'Rejected',
];

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const BOOTSTRAPPED_ADMIN_EMAIL = 'jharish78611@gmail.com';

export interface VerificationRecord {
  id: string;
  referenceCode: string;
  userId: string;
  applicantName: string;
  applicantEmail: string;
  documentType: DocumentType;
  documentId: string;
  documentName: string;
  documentMimeType: AllowedMimeType;
  documentSizeBytes: number;
  documentSha256: string;
  applicantNotes: string;
  status: VerificationStatus;
  adminRemarks: string;
  reviewedByEmail: string;
  submittedAt: Date | null;
  updatedAt: Date | null;
  reviewedAt: Date | null;
}

export interface VerificationEventRecord {
  id: string;
  verificationId: string;
  actorUid: string;
  actorEmail: string;
  actorRole: 'user' | 'admin';
  fromStatus: 'None' | VerificationStatus;
  toStatus: VerificationStatus;
  note: string;
  createdAt: Date | null;
}

export interface UserDirectoryEntry {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface SummaryMetrics {
  total: number;
  pending: number;
  underReview: number;
  approved: number;
  rejected: number;
}

const REFERENCE_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateReferenceCode(year: number, randomBytes?: Uint8Array): string {
  const bytes =
    randomBytes ??
    (() => {
      const arr = new Uint8Array(6);
      if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
        globalThis.crypto.getRandomValues(arr);
      } else {
        for (let i = 0; i < arr.length; i += 1) {
          arr[i] = Math.floor(Math.random() * 256);
        }
      }
      return arr;
    })();

  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += REFERENCE_CODE_CHARS[bytes[i] % REFERENCE_CODE_CHARS.length];
  }
  return `CP-${year}-${suffix}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateShort(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return 'Pending sync';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return 'Pending sync';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function computeSummaryMetrics(records: VerificationRecord[]): SummaryMetrics {
  const summary: SummaryMetrics = {
    total: records.length,
    pending: 0,
    underReview: 0,
    approved: 0,
    rejected: 0,
  };

  for (const rec of records) {
    if (rec.status === 'Pending') summary.pending += 1;
    else if (rec.status === 'Under Review') summary.underReview += 1;
    else if (rec.status === 'Approved') summary.approved += 1;
    else if (rec.status === 'Rejected') summary.rejected += 1;
  }

  return summary;
}

export function filterVerifications(
  records: VerificationRecord[],
  statusFilter: 'All' | VerificationStatus,
  searchQuery: string
): VerificationRecord[] {
  const q = searchQuery.trim().toLowerCase();
  return records.filter((rec) => {
    if (statusFilter !== 'All' && rec.status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      rec.referenceCode.toLowerCase().includes(q) ||
      rec.applicantName.toLowerCase().includes(q) ||
      rec.applicantEmail.toLowerCase().includes(q) ||
      rec.documentType.toLowerCase().includes(q) ||
      rec.documentName.toLowerCase().includes(q) ||
      rec.adminRemarks.toLowerCase().includes(q)
    );
  });
}

export function validateClientFile(file: {
  name: string;
  size: number;
  type: string;
}): { ok: true } | { ok: false; error: string } {
  if (file.size <= 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'File must be 8 MB or smaller.' };
  }
  const lower = file.name.toLowerCase();
  const hasAllowedExt =
    lower.endsWith('.pdf') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp');
  if (!hasAllowedExt) {
    return {
      ok: false,
      error: 'Please choose a PDF, JPG, PNG, or WEBP document.',
    };
  }
  return { ok: true };
}

export function validateSubmissionForm(input: {
  applicantName: string;
  documentType: string;
  applicantNotes: string;
  hasFile: boolean;
}): { ok: true } | { ok: false; error: string } {
  const name = input.applicantName.trim();
  if (name.length < 2 || name.length > 100) {
    return {
      ok: false,
      error: 'Enter your full legal name (2 to 100 characters).',
    };
  }
  if (!DOCUMENT_TYPES.includes(input.documentType as DocumentType)) {
    return {
      ok: false,
      error: 'Select a valid identity document type.',
    };
  }
  if (input.applicantNotes.trim().length > 500) {
    return {
      ok: false,
      error: 'Notes must be 500 characters or fewer.',
    };
  }
  if (!input.hasFile) {
    return {
      ok: false,
      error: 'Upload an ID document file (PDF, JPG, PNG, or WEBP).',
    };
  }
  return { ok: true };
}

export function validateAdminDecision(input: {
  status: string;
  remarks: string;
}): { ok: true } | { ok: false; error: string } {
  if (
    !ADMIN_DECISION_STATUSES.includes(
      input.status as Exclude<VerificationStatus, 'Pending'>
    )
  ) {
    return {
      ok: false,
      error: 'Select Under Review, Approved, or Rejected.',
    };
  }
  const remarks = input.remarks.trim();
  if (remarks.length > 500) {
    return {
      ok: false,
      error: 'Remarks must be 500 characters or fewer.',
    };
  }
  if (input.status === 'Rejected' && remarks.length < 4) {
    return {
      ok: false,
      error: 'Add a short note explaining why the request is rejected.',
    };
  }
  return { ok: true };
}

export function getStatusStepIndex(status: VerificationStatus): number {
  switch (status) {
    case 'Pending':
      return 0;
    case 'Under Review':
      return 1;
    case 'Approved':
    case 'Rejected':
      return 2;
  }
}

export function truncateHash(hash: string): string {
  if (!hash || hash.length < 16) return hash || '';
  return `${hash.slice(0, 10)}...${hash.slice(-8)}`;
}
