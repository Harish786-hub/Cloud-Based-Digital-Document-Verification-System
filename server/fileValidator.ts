import crypto from 'node:crypto';
import path from 'node:path';

export const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB

export type AllowedMimeType =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp';

export type SafeExtension = '.pdf' | '.jpg' | '.png' | '.webp';

const MIME_TO_EXT: Record<AllowedMimeType, SafeExtension> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const EXT_TO_ALLOWED_MIMES: Record<string, AllowedMimeType> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const DANGEROUS_EMBEDDED_EXTENSIONS = /\.(php|phtml|phar|exe|dll|bat|cmd|sh|bash|zsh|ps1|js|mjs|cjs|ts|html|htm|svg|xml|jsp|asp|aspx|cgi|py|rb|pl|jar)\./i;

// Active content tokens in PDFs that can execute scripts or launch external payloads
const PDF_ACTIVE_CONTENT_PATTERN =
  /(?:\/JavaScript|\/JS|\/Launch|\/OpenAction|\/EmbeddedFile)(?![a-zA-Z0-9])/;

const SAFE_STORED_NAME_PATTERN = /^[a-f0-9-]{36}\.(pdf|jpg|png|webp)$/;

export function detectMagicMimeType(buffer: Buffer): AllowedMimeType | null {
  if (buffer.length < 8) return null;

  // PDF: "%PDF-"
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // WEBP: "RIFF"...."WEBP"
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export function scanPdfForActiveContent(buffer: Buffer): boolean {
  // Scan ASCII/latin1 view of PDF stream to catch script/launch/embedded action tokens
  const latin1 = buffer.toString('latin1');
  return PDF_ACTIVE_CONTENT_PATTERN.test(latin1);
}

export function sanitizeDisplayFilename(rawName: string): string {
  const base = path.basename(String(rawName || 'document').replace(/\\/g, '/'));
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'document';
  if (cleaned.length <= 120) return cleaned;

  const ext = path.extname(cleaned).slice(0, 10);
  const stem = cleaned.slice(0, 120 - ext.length).trim();
  return `${stem}${ext}`;
}

export type FileValidationResult =
  | {
      ok: true;
      mimeType: AllowedMimeType;
      safeExt: SafeExtension;
      displayName: string;
      sizeBytes: number;
      sha256: string;
    }
  | {
      ok: false;
      error: string;
    };

export function validateUploadedFile(input: {
  buffer: Buffer;
  originalName: string;
  declaredMime?: string;
}): FileValidationResult {
  const { buffer, originalName, declaredMime } = input;

  if (!buffer || buffer.length === 0) {
    return { ok: false, error: 'The uploaded file is empty.' };
  }

  if (buffer.length > MAX_FILE_BYTES) {
    return {
      ok: false,
      error: 'File exceeds the 8 MB maximum upload size.',
    };
  }

  const displayName = sanitizeDisplayFilename(originalName);
  if (DANGEROUS_EMBEDDED_EXTENSIONS.test(displayName)) {
    return {
      ok: false,
      error: 'File name contains a disallowed embedded extension.',
    };
  }

  const ext = path.extname(displayName).toLowerCase();
  const expectedMimeFromExt = EXT_TO_ALLOWED_MIMES[ext];
  if (!expectedMimeFromExt) {
    return {
      ok: false,
      error: 'Only PDF, JPG, PNG, and WEBP files are accepted.',
    };
  }

  const detectedMime = detectMagicMimeType(buffer);
  if (!detectedMime) {
    return {
      ok: false,
      error: 'File contents do not match a valid PDF, JPG, PNG, or WEBP signature.',
    };
  }

  if (detectedMime !== expectedMimeFromExt) {
    return {
      ok: false,
      error: 'File extension does not match the actual file format.',
    };
  }

  if (
    declaredMime &&
    declaredMime !== 'application/octet-stream' &&
    declaredMime !== detectedMime &&
    !(declaredMime === 'image/jpg' && detectedMime === 'image/jpeg')
  ) {
    return {
      ok: false,
      error: 'Declared file type does not match the actual file format.',
    };
  }

  if (detectedMime === 'application/pdf' && scanPdfForActiveContent(buffer)) {
    return {
      ok: false,
      error: 'This PDF contains active scripts or embedded actions and was rejected for safety.',
    };
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  return {
    ok: true,
    mimeType: detectedMime,
    safeExt: MIME_TO_EXT[detectedMime],
    displayName,
    sizeBytes: buffer.length,
    sha256,
  };
}

export function resolveSafeStoragePath(baseDir: string, storedName: string): string {
  if (!SAFE_STORED_NAME_PATTERN.test(storedName)) {
    throw new Error('Invalid stored filename.');
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, storedName);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Path traversal attempt blocked.');
  }
  return resolvedTarget;
}

export function isAuthorizedEmail(
  email: string | undefined,
  emailVerified: boolean | undefined,
  allowlist: ReadonlySet<string>
): boolean {
  if (!emailVerified || !email) return false;
  return allowlist.has(email.trim().toLowerCase());
}
