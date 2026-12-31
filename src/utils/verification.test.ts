import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_UPLOAD_BYTES,
  computeSummaryMetrics,
  filterVerifications,
  formatBytes,
  generateReferenceCode,
  getStatusStepIndex,
  validateAdminDecision,
  validateClientFile,
  validateSubmissionForm,
  type VerificationRecord,
} from './verification';

const makeRecord = (overrides: Partial<VerificationRecord>): VerificationRecord => ({
  id: 'ver-1',
  referenceCode: 'CP-2026-AB12CD',
  userId: 'user-1',
  applicantName: 'Maya Patel',
  applicantEmail: 'maya@example.com',
  documentType: 'Passport',
  documentId: '123e4567-e89b-12d3-a456-426614174000',
  documentName: 'maya-passport.pdf',
  documentMimeType: 'application/pdf',
  documentSizeBytes: 245000,
  documentSha256: 'a'.repeat(64),
  applicantNotes: '',
  status: 'Pending',
  adminRemarks: '',
  reviewedByEmail: '',
  submittedAt: new Date('2026-12-01T10:00:00Z'),
  updatedAt: new Date('2026-12-01T10:00:00Z'),
  reviewedAt: null,
  ...overrides,
});

test('generateReferenceCode matches blueprint pattern', () => {
  const code = generateReferenceCode(2026, new Uint8Array([0, 1, 2, 3, 4, 5]));
  assert.match(code, /^CP-[0-9]{4}-[A-Z0-9]{6}$/);
});

test('computeSummaryMetrics counts each status accurately', () => {
  const records = [
    makeRecord({ id: '1', status: 'Pending' }),
    makeRecord({ id: '2', status: 'Under Review' }),
    makeRecord({ id: '3', status: 'Approved' }),
    makeRecord({ id: '4', status: 'Approved' }),
    makeRecord({ id: '5', status: 'Rejected' }),
  ];
  assert.deepEqual(computeSummaryMetrics(records), {
    total: 5,
    pending: 1,
    underReview: 1,
    approved: 2,
    rejected: 1,
  });
});

test('filterVerifications filters by status and search text', () => {
  const records = [
    makeRecord({ id: '1', applicantName: 'Maya Patel', status: 'Pending' }),
    makeRecord({ id: '2', applicantName: 'Liam Chen', status: 'Approved', documentType: 'Driver License' }),
  ];
  assert.equal(filterVerifications(records, 'Approved', '').length, 1);
  assert.equal(filterVerifications(records, 'All', 'driver').length, 1);
  assert.equal(filterVerifications(records, 'Pending', 'liam').length, 0);
});

test('validateClientFile checks size and allowed extensions', () => {
  assert.equal(validateClientFile({ name: 'id.pdf', size: 1024, type: 'application/pdf' }).ok, true);
  assert.equal(validateClientFile({ name: 'id.svg', size: 1024, type: 'image/svg+xml' }).ok, false);
  assert.equal(validateClientFile({ name: 'id.png', size: MAX_UPLOAD_BYTES + 1, type: 'image/png' }).ok, false);
});

test('validateSubmissionForm enforces required fields and length bounds', () => {
  assert.equal(
    validateSubmissionForm({
      applicantName: 'Maya Patel',
      documentType: 'Passport',
      applicantNotes: '',
      hasFile: true,
    }).ok,
    true
  );
  assert.equal(
    validateSubmissionForm({
      applicantName: 'A',
      documentType: 'Passport',
      applicantNotes: '',
      hasFile: true,
    }).ok,
    false
  );
  assert.equal(
    validateSubmissionForm({
      applicantName: 'Maya Patel',
      documentType: 'Passport',
      applicantNotes: '',
      hasFile: false,
    }).ok,
    false
  );
});

test('validateAdminDecision requires note when rejecting', () => {
  assert.equal(validateAdminDecision({ status: 'Approved', remarks: '' }).ok, true);
  assert.equal(validateAdminDecision({ status: 'Rejected', remarks: '' }).ok, false);
  assert.equal(
    validateAdminDecision({ status: 'Rejected', remarks: 'Document photo is blurry.' }).ok,
    true
  );
});

test('formatBytes and getStatusStepIndex return expected outputs', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(getStatusStepIndex('Pending'), 0);
  assert.equal(getStatusStepIndex('Under Review'), 1);
  assert.equal(getStatusStepIndex('Approved'), 2);
});
