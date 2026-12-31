import { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { Check, Copy, Eye, X } from 'lucide-react';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  formatBytes,
  formatDateTime,
  truncateHash,
  type VerificationEventRecord,
  type VerificationRecord,
} from '../utils/verification';
import { DocumentViewer } from './DocumentViewer';
import { StatusIndicator, VerificationStepper } from './StatusIndicator';

interface RequestDetailModalProps {
  record: VerificationRecord;
  onClose: () => void;
}

export function RequestDetailModal({ record, onClose }: RequestDetailModalProps) {
  const [events, setEvents] = useState<VerificationEventRecord[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [showPreview, setShowPreview] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => {
    let active = true;
    const eventsPath = `verifications/${record.id}/events`;
    setLoadingEvents(true);

    const q = query(
      collection(db, eventsPath),
      orderBy('createdAt', 'desc'),
      limit(30)
    );

    getDocs(q)
      .then((snap) => {
        if (!active) return;
        const list: VerificationEventRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            verificationId: String(data.verificationId || record.id),
            actorUid: String(data.actorUid || ''),
            actorEmail: String(data.actorEmail || ''),
            actorRole: data.actorRole === 'admin' ? 'admin' : 'user',
            fromStatus: (data.fromStatus || 'None') as VerificationEventRecord['fromStatus'],
            toStatus: (data.toStatus || 'Pending') as VerificationEventRecord['toStatus'],
            note: String(data.note || ''),
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : null,
          };
        });
        setEvents(list);
        setLoadingEvents(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadingEvents(false);
        handleFirestoreError(err, OperationType.LIST, eventsPath);
      });

    return () => {
      active = false;
    };
  }, [record.id]);

  const handleCopyHash = async () => {
    try {
      await navigator.clipboard.writeText(record.documentSha256);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      setCopiedHash(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-white rounded-xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-xs text-slate-500 tabular-nums">{record.referenceCode}</p>
            <h2 id="detail-modal-title" className="text-lg font-semibold text-slate-900 truncate">
              {record.documentType} verification
            </h2>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <StatusIndicator status={record.status} size="md" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details dialog"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          <VerificationStepper status={record.status} />

          {/* Admin Remarks */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <p className="text-xs font-semibold text-slate-700">Reviewer remarks</p>
            <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">
              {record.adminRemarks ||
                'Your submission is in the queue. Remarks from the reviewing admin will appear here.'}
            </p>
            {record.reviewedByEmail && (
              <p className="mt-2 text-xs text-slate-500">
                Updated {formatDateTime(record.reviewedAt)} · {record.reviewedByEmail}
              </p>
            )}
          </div>

          {/* Metadata table */}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm border-y border-slate-200 py-5">
            <div>
              <dt className="text-xs text-slate-500">Applicant name</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{record.applicantName}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Submitted</dt>
              <dd className="mt-0.5 font-mono text-xs text-slate-900 tabular-nums">
                {formatDateTime(record.submittedAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Uploaded file</dt>
              <dd className="mt-0.5 font-medium text-slate-900 truncate">
                {record.documentName} ·{' '}
                <span className="font-mono text-xs text-slate-600 tabular-nums">
                  {formatBytes(record.documentSizeBytes)}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">SHA-256 fingerprint</dt>
              <dd className="mt-0.5 flex items-center gap-2">
                <span className="font-mono text-xs text-slate-700">
                  {truncateHash(record.documentSha256)}
                </span>
                <button
                  type="button"
                  onClick={handleCopyHash}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                  aria-label="Copy SHA-256 fingerprint"
                >
                  {copiedHash ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </dd>
            </div>
            {record.applicantNotes && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Your submission note</dt>
                <dd className="mt-0.5 text-slate-800">{record.applicantNotes}</dd>
              </div>
            )}
          </dl>

          {/* Toggle Document Preview */}
          <div>
            <button
              type="button"
              onClick={() => setShowPreview((prev) => !prev)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>{showPreview ? 'Hide uploaded document' : 'Open uploaded document'}</span>
            </button>

            {showPreview && (
              <div className="mt-4">
                <DocumentViewer
                  documentId={record.documentId}
                  documentName={record.documentName}
                  mimeType={record.documentMimeType}
                />
              </div>
            )}
          </div>

          {/* Audit timeline */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Activity history</h3>
            {loadingEvents ? (
              <p className="text-xs text-slate-500">Loading timeline...</p>
            ) : events.length === 0 ? (
              <p className="text-xs text-slate-500">No activity entries recorded yet.</p>
            ) : (
              <ol className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {events.map((ev) => (
                  <li key={ev.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-slate-900">
                        {ev.fromStatus === 'None'
                          ? `Submitted as ${ev.toStatus}`
                          : `${ev.fromStatus} → ${ev.toStatus}`}
                      </p>
                      {ev.note && <p className="mt-0.5 text-slate-600">{ev.note}</p>}
                    </div>
                    <div className="text-slate-500 sm:text-right shrink-0">
                      <p className="font-mono tabular-nums">{formatDateTime(ev.createdAt)}</p>
                      <p>{ev.actorRole === 'admin' ? 'Admin reviewer' : 'Applicant'}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
