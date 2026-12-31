import { useMemo, useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { CheckCircle2, FileSearch, Loader2, Search, ShieldCheck, Users, X } from 'lucide-react';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  ADMIN_DECISION_STATUSES,
  VERIFICATION_STATUSES,
  computeSummaryMetrics,
  filterVerifications,
  formatBytes,
  formatDateShort,
  formatDateTime,
  validateAdminDecision,
  type UserDirectoryEntry,
  type VerificationRecord,
  type VerificationStatus,
} from '../utils/verification';
import { DocumentViewer } from './DocumentViewer';
import { StatusIndicator } from './StatusIndicator';

interface AdminViewProps {
  records: VerificationRecord[];
  users: UserDirectoryEntry[];
  adminUid: string;
  adminEmail: string;
  serverAdminAuthorized: boolean;
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
}

const FILTER_OPTIONS: Array<'All' | VerificationStatus> = [
  'All',
  ...VERIFICATION_STATUSES,
];

export function AdminView({
  records,
  users,
  adminUid,
  adminEmail,
  serverAdminAuthorized,
  loading,
  error,
  onRefresh,
}: AdminViewProps) {
  const [activeTab, setActiveTab] = useState<'requests' | 'users'>('requests');
  const [statusFilter, setStatusFilter] = useState<'All' | VerificationStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [userSearch, setUserSearch] = useState('');

  // Active review drawer state
  const [reviewing, setReviewing] = useState<VerificationRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<Exclude<VerificationStatus, 'Pending'>>('Under Review');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const metrics = useMemo(() => computeSummaryMetrics(records), [records]);

  const filteredRecords = useMemo(
    () => filterVerifications(records, statusFilter, searchQuery),
    [records, statusFilter, searchQuery]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter(
      (u) =>
        !q ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const countsByUser = useMemo(() => {
    const map = new Map<string, { total: number; approved: number }>();
    for (const r of records) {
      const entry = map.get(r.userId) ?? { total: 0, approved: 0 };
      entry.total += 1;
      if (r.status === 'Approved') entry.approved += 1;
      map.set(r.userId, entry);
    }
    return map;
  }, [records]);

  const openReview = (record: VerificationRecord) => {
    setReviewing(record);
    setNextStatus(
      record.status === 'Pending' ? 'Under Review' : record.status
    );
    setRemarks(record.adminRemarks || '');
    setFormError(null);
  };

  const handleSaveDecision = async () => {
    if (!reviewing) return;
    setFormError(null);

    const check = validateAdminDecision({ status: nextStatus, remarks });
    if (!check.ok) {
      setFormError(check.error);
      return;
    }

    setSaving(true);
    try {
      const batch = writeBatch(db);
      const verificationRef = doc(db, 'verifications', reviewing.id);
      const eventId = crypto.randomUUID();
      const eventRef = doc(db, 'verifications', reviewing.id, 'events', eventId);

      batch.update(verificationRef, {
        status: nextStatus,
        adminRemarks: remarks.trim(),
        reviewedByEmail: adminEmail,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(eventRef, {
        id: eventId,
        verificationId: reviewing.id,
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: 'admin',
        fromStatus: reviewing.status,
        toStatus: nextStatus,
        note: remarks.trim() || `Status updated to ${nextStatus}.`,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.UPDATE, `verifications/${reviewing.id}`);
      }

      const updatedRef = reviewing.referenceCode;
      setReviewing(null);
      setFeedbackBanner(`Updated ${updatedRef} to ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      let msg = 'Could not save decision. Please try again.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          msg = parsed.error || msg;
        } catch {
          msg = err.message;
        }
      }
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 lg:px-10 py-8 lg:py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 flex items-center gap-1.5 mb-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Protected reviewer area</span>
          </p>
          <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
            Admin verification console
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect submitted ID documents, update request statuses with notes, and view registered applicants.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto" role="tablist" aria-label="Admin sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'requests'}
            onClick={() => setActiveTab('requests')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Review Queue ({records.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'users'}
            onClick={() => setActiveTab('users')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'users'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Users ({users.length})</span>
          </button>
        </div>
      </div>

      {!serverAdminAuthorized && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your account has Firestore admin access, but your email is not listed in the server <code className="font-mono text-xs">ADMIN_EMAILS</code> variable for opening other users&apos; files. Add your email in environment settings to preview documents.
        </div>
      )}

      {feedbackBanner && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            {feedbackBanner}
          </span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            aria-label="Dismiss notification"
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total requests</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {metrics.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Awaiting decision</p>
          <p className="mt-2 text-3xl font-semibold text-amber-700 font-mono tabular-nums">
            {metrics.pending + metrics.underReview}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Approved</p>
          <p className="mt-2 text-3xl font-semibold text-emerald-700 font-mono tabular-nums">
            {metrics.approved}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Registered users</p>
          <p className="mt-2 text-3xl font-semibold text-blue-700 font-mono tabular-nums">
            {users.length}
          </p>
        </div>
      </div>

      {activeTab === 'requests' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto" role="tablist" aria-label="Filter queue by status">
              {FILTER_OPTIONS.map((option) => {
                const active = statusFilter === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(option)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-72">
              <label htmlFor="admin-search" className="sr-only">
                Search verification requests
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="admin-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search applicant, email, reference..."
                className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="m-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-medium text-slate-900">No verification requests match this view</p>
              <p className="mt-1 text-xs text-slate-500">New submissions from users will appear here immediately after refresh.</p>
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-5">Reference</th>
                      <th className="py-3 px-4">Applicant</th>
                      <th className="py-3 px-4">Document</th>
                      <th className="py-3 px-4">Submitted</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap tabular-nums">
                          {rec.referenceCode}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-slate-900">{rec.applicantName}</p>
                          <p className="text-xs text-slate-500 truncate max-w-[210px]">{rec.applicantEmail}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-slate-900">{rec.documentType}</p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            {formatBytes(rec.documentSizeBytes)}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDateShort(rec.submittedAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusIndicator status={rec.status} />
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => openReview(rec)}
                            className="px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                            aria-label={`Review request ${rec.referenceCode}`}
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="md:hidden divide-y divide-slate-200">
                {filteredRecords.map((rec) => (
                  <li key={rec.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-slate-500 tabular-nums">{rec.referenceCode}</p>
                        <p className="text-sm font-semibold text-slate-900 truncate">{rec.applicantName}</p>
                        <p className="text-xs text-slate-500 truncate">{rec.applicantEmail}</p>
                      </div>
                      <StatusIndicator status={rec.status} />
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-slate-600">
                        {rec.documentType} · {formatDateShort(rec.submittedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openReview(rec)}
                        className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                      >
                        Review
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Registered users directory</h2>
            <div className="relative w-full sm:w-72">
              <label htmlFor="admin-user-search" className="sr-only">
                Search users
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="admin-user-search"
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name or email..."
                className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-600">
              No users found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">User</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Joined</th>
                    <th className="py-3 px-4 text-right">Requests</th>
                    <th className="py-3 px-5 text-right">Approved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredUsers.map((entry) => {
                    const stats = countsByUser.get(entry.uid) ?? { total: 0, approved: 0 };
                    return (
                      <tr key={entry.uid} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-5 font-medium text-slate-900">
                          {entry.displayName}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{entry.email}</td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDateShort(entry.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-900 tabular-nums">
                          {stats.total}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono text-xs text-emerald-700 tabular-nums">
                          {stats.approved}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Split-Pane Admin Review Modal */}
      {reviewing && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setReviewing(null);
          }}
        >
          <div className="w-full max-w-6xl bg-white rounded-xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  {reviewing.referenceCode} · Submitted {formatDateTime(reviewing.submittedAt)}
                </p>
                <h2 id="review-modal-title" className="text-lg font-semibold text-slate-900 truncate">
                  Review submission for {reviewing.applicantName}
                </h2>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setReviewing(null)}
                aria-label="Close review dialog"
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left pane: Live document viewer */}
              <div className="lg:col-span-7 min-h-[380px]">
                <DocumentViewer
                  documentId={reviewing.documentId}
                  documentName={reviewing.documentName}
                  mimeType={reviewing.documentMimeType}
                />
              </div>

              {/* Right pane: Decision form */}
              <div className="lg:col-span-5 flex flex-col gap-5">
                <dl className="divide-y divide-slate-200 border-y border-slate-200 text-sm">
                  <div className="py-2.5 flex justify-between gap-3">
                    <dt className="text-slate-500">Current status</dt>
                    <dd><StatusIndicator status={reviewing.status} /></dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <dt className="text-slate-500">Applicant email</dt>
                    <dd className="text-slate-900 truncate">{reviewing.applicantEmail}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <dt className="text-slate-500">Document type</dt>
                    <dd className="text-slate-900 font-medium">{reviewing.documentType}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <dt className="text-slate-500">File size</dt>
                    <dd className="text-slate-900 font-mono text-xs tabular-nums self-center">
                      {formatBytes(reviewing.documentSizeBytes)}
                    </dd>
                  </div>
                </dl>

                {reviewing.applicantNotes && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs">
                    <p className="font-semibold text-slate-700">Applicant note</p>
                    <p className="mt-1 text-slate-800 leading-relaxed">{reviewing.applicantNotes}</p>
                  </div>
                )}

                {formError && (
                  <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                    {formError}
                  </div>
                )}

                <fieldset>
                  <legend className="text-sm font-medium text-slate-900 mb-2">
                    Update status
                  </legend>
                  <div className="grid grid-cols-3 gap-2">
                    {ADMIN_DECISION_STATUSES.map((statusOption) => {
                      const active = nextStatus === statusOption;
                      let activeClass = 'bg-blue-700 text-white border-blue-700';
                      if (statusOption === 'Approved') {
                        activeClass = 'bg-emerald-700 text-white border-emerald-700';
                      } else if (statusOption === 'Rejected') {
                        activeClass = 'bg-red-700 text-white border-red-700';
                      }
                      return (
                        <button
                          key={statusOption}
                          type="button"
                          onClick={() => setNextStatus(statusOption)}
                          className={`px-2 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? activeClass
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {statusOption}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div>
                  <label
                    htmlFor="admin-remarks-input"
                    className="block text-sm font-medium text-slate-900 mb-1.5"
                  >
                    Reviewer note {nextStatus === 'Rejected' && <span className="text-red-700">*</span>}
                  </label>
                  <textarea
                    id="admin-remarks-input"
                    rows={4}
                    maxLength={500}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder={
                      nextStatus === 'Rejected'
                        ? 'Explain clearly what needs to be re-uploaded (e.g., cropped corners, glare, expired ID).'
                        : 'Optional remark visible to the applicant on their dashboard.'
                    }
                    className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 resize-none"
                  />
                  <p className="mt-1 text-right text-xs text-slate-500 font-mono tabular-nums">
                    {remarks.length}/500
                  </p>
                </div>

                <div className="mt-auto pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setReviewing(null)}
                    className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveDecision}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span>{saving ? 'Saving...' : 'Save Decision'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
