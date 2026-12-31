import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  MAX_FILE_BYTES,
  detectMagicMimeType,
  isAuthorizedEmail,
  resolveSafeStoragePath,
  sanitizeDisplayFilename,
  scanPdfForActiveContent,
  validateUploadedFile,
} from './fileValidator.ts';

const VALID_PDF = Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF');
const MALICIOUS_PDF = Buffer.from(
  '%PDF-1.7\n1 0 obj\n<< /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >>\nendobj\n'
);
const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const VALID_WEBP = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
const FAKE_SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

test('detectMagicMimeType identifies PDF, PNG, JPEG, and WEBP signatures', () => {
  assert.equal(detectMagicMimeType(VALID_PDF), 'application/pdf');
  assert.equal(detectMagicMimeType(VALID_PNG), 'image/png');
  assert.equal(detectMagicMimeType(VALID_JPEG), 'image/jpeg');
  assert.equal(detectMagicMimeType(VALID_WEBP), 'image/webp');
  assert.equal(detectMagicMimeType(FAKE_SVG), null);
});

test('validateUploadedFile accepts valid documents and returns SHA-256 fingerprint', () => {
  const result = validateUploadedFile({
    buffer: VALID_PDF,
    originalName: 'passport-scan.pdf',
    declaredMime: 'application/pdf',
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.mimeType, 'application/pdf');
    assert.equal(result.safeExt, '.pdf');
    assert.equal(result.sha256.length, 64);
    assert.equal(result.displayName, 'passport-scan.pdf');
  }
});

test('validateUploadedFile rejects spoofed extension and SVG content', () => {
  const svgAsPng = validateUploadedFile({
    buffer: FAKE_SVG,
    originalName: 'id.png',
    declaredMime: 'image/png',
  });
  assert.equal(svgAsPng.ok, false);

  const pdfAsJpg = validateUploadedFile({
    buffer: VALID_PDF,
    originalName: 'passport.jpg',
    declaredMime: 'image/jpeg',
  });
  assert.equal(pdfAsJpg.ok, false);
});

test('validateUploadedFile rejects double dangerous extensions', () => {
  const doubleExt = validateUploadedFile({
    buffer: VALID_JPEG,
    originalName: 'shell.php.jpg',
    declaredMime: 'image/jpeg',
  });
  assert.equal(doubleExt.ok, false);
});

test('scanPdfForActiveContent rejects PDFs with JavaScript or OpenAction', () => {
  assert.equal(scanPdfForActiveContent(VALID_PDF), false);
  assert.equal(scanPdfForActiveContent(MALICIOUS_PDF), true);

  const blocked = validateUploadedFile({
    buffer: MALICIOUS_PDF,
    originalName: 'bad.pdf',
    declaredMime: 'application/pdf',
  });
  assert.equal(blocked.ok, false);
});

test('validateUploadedFile rejects empty and oversized buffers', () => {
  const empty = validateUploadedFile({ buffer: Buffer.alloc(0), originalName: 'a.pdf' });
  assert.equal(empty.ok, false);

  const oversized = validateUploadedFile({
    buffer: Buffer.alloc(MAX_FILE_BYTES + 1, 0x25),
    originalName: 'big.pdf',
  });
  assert.equal(oversized.ok, false);
});

test('sanitizeDisplayFilename strips path traversal and control characters', () => {
  assert.equal(sanitizeDisplayFilename('../../etc/passwd.pdf'), 'passwd.pdf');
  assert.equal(sanitizeDisplayFilename('..\\..\\id\u0000card.png'), 'idcard.png');
});

test('resolveSafeStoragePath confines files to storage directory', () => {
  const base = '/tmp/clearpass-uploads';
  const goodName = '123e4567-e89b-12d3-a456-426614174000.pdf';
  assert.equal(resolveSafeStoragePath(base, goodName), path.resolve(base, goodName));
  assert.throws(() => resolveSafeStoragePath(base, '../secret.pdf'));
  assert.throws(() => resolveSafeStoragePath(base, 'not-a-uuid.pdf'));
});

test('isAuthorizedEmail requires verified email in allowlist', () => {
  const allow = new Set(['admin@example.com']);
  assert.equal(isAuthorizedEmail('admin@example.com', true, allow), true);
  assert.equal(isAuthorizedEmail('admin@example.com', false, allow), false);
  assert.equal(isAuthorizedEmail('user@example.com', true, allow), false);
});
