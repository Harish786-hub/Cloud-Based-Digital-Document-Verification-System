# ClearPass ID Security Specification

## 1. Data Invariants
1. **Identity Isolation**: User profile documents in `/users/{userId}` contain PII (`email`, `displayName`) and are readable only by the owning user or a verified admin.
2. **No Self-Assigned Admin Roles**: Users cannot create or mutate `/admins/{userId}` documents or attach role/admin fields to `/users/{userId}`.
3. **Bootstrapped Admin Verification**: The bootstrapped admin check (`jharish78611@gmail.com`) requires `request.auth.token.email_verified == true`.
4. **Submission Integrity**: A user creating a verification request must set `userId == request.auth.uid`, `status == 'Pending'`, empty `adminRemarks` and `reviewedByEmail`, server timestamps matching `request.time`, and valid file metadata (`documentMimeType` allowlist, size `<= 8388608` bytes, 64-char hex `documentSha256`).
5. **Immutable User Submissions**: After creation, non-admin users cannot edit `status`, `adminRemarks`, `reviewedByEmail`, `reviewedAt`, `userId`, `documentId`, or `submittedAt`.
6. **Master Gate on Events**: Audit timeline events under `/verifications/{verificationId}/events/{eventId}` are immutable (`update`/`delete` denied) and require parent verification ownership or admin status.
7. **Strict Query Scoping**: `allow list` on `/users` requires `isAdmin()`; `allow list` on `/verifications` enforces `resource.data.userId == request.auth.uid || isAdmin()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Promote Admin**: Non-admin writes `/admins/{uid}` -> DENIED.
2. **Shadow Field on User Profile**: User writes `/users/{uid}` with `isAdmin: true` -> DENIED (`hasOnly`).
3. **Cross-User Profile Read**: User A reads `/users/{userB}` -> DENIED.
4. **Email Spoofing**: Caller with matching admin email but `email_verified: false` reads all verifications -> DENIED.
5. **Forged Owner UID**: User A creates `/verifications/{id}` with `userId: userB` -> DENIED.
6. **Pre-Approved Creation**: User creates `/verifications/{id}` with `status: 'Approved'` -> DENIED.
7. **Spoofed Admin Remarks on Create**: User creates `/verifications/{id}` with `adminRemarks: 'Verified!'` -> DENIED.
8. **User Self-Approval Update**: User updates own `/verifications/{id}` to `status: 'Approved'` -> DENIED.
9. **Value Poisoning**: Admin updates `status` to `'SuperApproved'` or `adminRemarks` to a 10KB string -> DENIED.
10. **Client Timestamp Forgery**: User creates `/verifications/{id}` with backdated `submittedAt` -> DENIED (`== request.time`).
11. **Path ID Poisoning**: User creates `/verifications/../../bad_id` or 200-char ID -> DENIED (`isValidId`).
12. **Blanket List Scraping**: Non-admin runs unfiltered `list` on `/verifications` or `/users` -> DENIED.
