# Security Specification — SIGNATURE QR GENERATOR

## 1. Data Invariants
1. **Strict Signature Privacy (Split Collection):** Raw signature images (`signatureDataUrl`) reside exclusively in `/signatures/{signatureId}` which requires active admin authorization (`isAdmin()`). Public QR verification tokens in `/verifications/{token}` contain zero signature images and zero emails/phone numbers.
2. **No Token Enumeration:** `/verifications/{token}` permits `get` by exact unguessable ID (for mobile QR scanning), while `list` is restricted strictly to `isAdmin()`.
3. **Verified Identity Mandate:** All write operations require `request.auth != null && request.auth.token.email_verified == true`.
4. **Bootstrapped Super Admin:** Only verified `dmkepegasuhanasrama@gmail.com` or an active `super_admin` record in `/admins/{uid}` may manage operator roles, delete signatures, or update institution settings.
5. **Immutable Audit Trail:** `/auditLogs/{logId}` supports `create` and `read` for active admins, and strictly forbids `update` and `delete`.
6. **Atomic Creation Sync:** Creating `/signatures/{signatureId}` enforces `existsAfter(/verifications/{token})` in the same write batch so no orphaned signature lacks a verification token.
7. **Temporal Integrity:** All `createdAt`, `issuedAt`, and `updatedAt` timestamps must equal `request.time`.
8. **Size & Type Hardening:** Every string field enforces `.size()` limits verbatim matching `firebase-blueprint.json`, and every document ID path variable enforces `isValidId()`.

## 2. Dirty Dozen Malicious Payloads (All MUST return PERMISSION_DENIED)
1. **Unauthenticated read of signature image:** `GET /signatures/sig-001` with `auth = null`.
2. **Non-admin authenticated user listing signatures:** `LIST /signatures` with `email_verified = true`, not in `/admins`.
3. **Email spoofing without verification:** `CREATE /signatures/sig-002` with `email = "dmkepegasuhanasrama@gmail.com"`, `email_verified = false`.
4. **Public scraping of QR tokens:** `LIST /verifications` with `auth = null`.
5. **Shadow field injection:** `CREATE /verifications/tok-123` containing extra field `{ isVerified: true, role: "super_admin" }`.
6. **Identity spoofing on create:** `CREATE /signatures/sig-003` with `ownerId: "victim-uid"` when `request.auth.uid == "attacker-uid"`.
7. **Orphaned signature write (missing verification batch):** `CREATE /signatures/sig-004` without creating matching `/verifications/{token}` in the same batch.
8. **Tampering with immutable audit logs:** `UPDATE /auditLogs/log-001` or `DELETE /auditLogs/log-001` by an operator or super admin.
9. **Operator privilege escalation:** `UPDATE /admins/op-001` changing `role` from `"operator"` to `"super_admin"` by a non-super-admin.
10. **Client-forged timestamp:** `CREATE /auditLogs/log-002` with `createdAt` set to a past date instead of `request.time`.
11. **Value/resource poisoning on ID and signatureDataUrl:** `CREATE /signatures/<1500-char-id>` or `signatureDataUrl` exceeding `200000` characters.
12. **Status poisoning / invalid enum:** `UPDATE /verifications/tok-123` setting `status: "SUPER_VALID"` instead of `'active' | 'inactive'`.
