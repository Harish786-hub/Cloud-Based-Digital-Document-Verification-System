import { auth } from './firebase';
import type { AllowedMimeType } from '../utils/verification';

export interface UploadedDocumentResponse {
  docId: string;
  displayName: string;
  mimeType: AllowedMimeType;
  sizeBytes: number;
  sha256: string;
}

export interface ServerSessionInfo {
  uid: string;
  email: string;
  isAdmin: boolean;
}

async function getBearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function fetchServerSession(): Promise<ServerSessionInfo> {
  const headers = await getBearerHeader();
  const res = await fetch('/api/session', { headers });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || 'Could not verify your session.');
  }
  return (await res.json()) as ServerSessionInfo;
}

export async function uploadDocumentFile(file: File): Promise<UploadedDocumentResponse> {
  const headers = await getBearerHeader();
  const formData = new FormData();
  formData.append('document', file);

  const res = await fetch('/api/documents', {
    method: 'POST',
    headers,
    body: formData,
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || 'Document upload failed.');
  }

  return (await res.json()) as UploadedDocumentResponse;
}

export async function fetchDocumentBlob(
  docId: string,
  download = false
): Promise<{ blob: Blob; contentType: string }> {
  const headers = await getBearerHeader();
  const url = `/api/documents/${encodeURIComponent(docId)}${download ? '?download=1' : ''}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || 'Unable to open this document.');
  }
  const blob = await res.blob();
  const contentType = res.headers.get('content-type') || blob.type || 'application/octet-stream';
  return { blob, contentType };
}
