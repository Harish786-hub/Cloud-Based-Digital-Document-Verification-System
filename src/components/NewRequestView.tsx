import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { ArrowLeft, FileText, Loader2, UploadCloud, X } from 'lucide-react';
import { uploadDocumentFile } from '../lib/api';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  DOCUMENT_TYPES,
  formatBytes,
  generateReferenceCode,
  validateClientFile,
  validateSubmissionForm,
  type DocumentType,
} from '../utils/verification';

interface NewRequestViewProps {
  userId: string;
  userEmail: string;
  defaultName: string;
  onBack: () => void;
  onSubmitted: (referenceCode: string) => void;
}

export function NewRequestView({
  userId,
  userEmail,
  defaultName,
  onBack,
  onSubmitted,
}: NewRequestViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [applicantName, setApplicantName] = useState(defaultName);
  const [documentType, setDocumentType] = useState<DocumentType>('Passport');
  const [applicantNotes, setApplicantNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stage, setStage] = useState<string>('');

  const handleFileChosen = (file: File | null) => {
    setError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const check = validateClientFile({
      name: file.name,
      size: file.size,
      type: file.type,
    });
    if (!check.ok) {
      setSelectedFile(null);
      setError(check.error);
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0] || null;
    handleFileChosen(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const formCheck = validateSubmissionForm({
      applicantName,
      documentType,
      applicantNotes,
      hasFile: Boolean(selectedFile),
    });
    if (!formCheck.ok) {
      setError(formCheck.error);
      return;
    }
    if (!selectedFile) return;

    setSubmitting(true);
    try {
      setStage('Validating and uploading document...');
      const uploaded = await uploadDocumentFile(selectedFile);

      setStage('Creating verification record...');
      const verificationId = crypto.randomUUID();
      const eventId = crypto.randomUUID();
      const referenceCode = generateReferenceCode(new Date().getFullYear());

      const batch = writeBatch(db);
      const verificationRef = doc(db, 'verifications', verificationId);
      const eventRef = doc(db, 'verifications', verificationId, 'events', eventId);

      batch.set(verificationRef, {
        id: verificationId,
        referenceCode,
        userId,
        applicantName: applicantName.trim(),
        applicantEmail: userEmail,
        documentType,
        documentId: uploaded.docId,
        documentName: uploaded.displayName,
        documentMimeType: uploaded.mimeType,
        documentSizeBytes: uploaded.sizeBytes,
        documentSha256: uploaded.sha256,
        applicantNotes: applicantNotes.trim(),
        status: 'Pending',
        adminRemarks: '',
        reviewedByEmail: '',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(eventRef, {
        id: eventId,
        verificationId,
        actorUid: userId,
        actorEmail: userEmail,
        actorRole: 'user',
        fromStatus: 'None',
        toStatus: 'Pending',
        note: 'Identity document uploaded and submitted for review.',
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (firestoreErr) {
        handleFirestoreError(firestoreErr, OperationType.WRITE, `verifications/${verificationId}`);
      }

      onSubmitted(referenceCode);
    } catch (err) {
      let msg = 'Could not submit your verification request. Please try again.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          msg = parsed.error || msg;
        } catch {
          msg = err.message;
        }
      }
      setError(msg);
      setSubmitting(false);
      setStage('');
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-6 lg:px-10 py-8 lg:py-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to dashboard</span>
      </button>

      <div className="mt-5">
        <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
          Submit identity verification
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Upload a clear scan or photo of a valid government-issued ID. Files are checked automatically before storage.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-7 bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-6"
        noValidate
      >
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="applicant-name"
              className="block text-sm font-medium text-slate-900 mb-1.5"
            >
              Full legal name
            </label>
            <input
              id="applicant-name"
              type="text"
              required
              maxLength={100}
              value={applicantName}
              onChange={(e) => setApplicantName(e.target.value)}
              placeholder="As shown on your ID"
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="document-type"
              className="block text-sm font-medium text-slate-900 mb-1.5"
            >
              Document type
            </label>
            <select
              id="document-type"
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value as DocumentType)}
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            >
              {DOCUMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="id-file-input"
            className="block text-sm font-medium text-slate-900 mb-1.5"
          >
            Identity document file
          </label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`rounded-xl border border-dashed px-6 py-8 text-center transition-colors ${
              dragActive
                ? 'border-blue-600 bg-blue-50/60'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <input
              ref={fileInputRef}
              id="id-file-input"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => handleFileChosen(e.target.files?.[0] || null)}
              className="sr-only"
            />

            {!selectedFile ? (
              <div>
                <UploadCloud className="mx-auto h-8 w-8 text-blue-700" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-slate-900">
                  Drag and drop your ID document here
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  PDF, JPG, PNG, or WEBP · Maximum 8 MB
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 inline-flex items-center px-4 py-2 text-xs font-semibold text-blue-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  Browse files
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg px-4 py-3 text-left">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {formatBytes(selectedFile.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Remove selected file"
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="applicant-notes"
            className="block text-sm font-medium text-slate-900 mb-1.5"
          >
            Additional notes (optional)
          </label>
          <textarea
            id="applicant-notes"
            rows={3}
            maxLength={500}
            value={applicantNotes}
            onChange={(e) => setApplicantNotes(e.target.value)}
            placeholder="Share context for the reviewer, such as a recent name change or document renewal."
            className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 resize-none"
          />
          <p className="mt-1 text-right text-xs text-slate-500 font-mono tabular-nums">
            {applicantNotes.length}/500
          </p>
        </div>

        <div className="pt-2 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            disabled={submitting}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{submitting ? stage || 'Submitting...' : 'Submit Verification'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
