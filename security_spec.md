# ADEN PORT INTELLIGENCE — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data & RBAC Invariants

1. **Zero-Trust Default Deny**: Every unmatched path is denied (`allow read, write: if false`).
2. **Server-Side Identity & No Client Claims**: Roles are never trusted from client claims (`request.auth.token.role`). Every role check reads `/users/$(request.auth.uid)` or verifies the verified bootstrapped admin email (`baderomar1989@gmail.com` with `email_verified == true`).
3. **Trader Row-Level Isolation (`trader_importer`)**:
   - Traders can ONLY read/list `shipments`, `cargoItems`, `containers`, `documents`, and `clearanceWorkflows` where `resource.data.consigneeOrgId == userOrgId` (or `organizationId == userOrgId` / `shipperOrgId == userOrgId`).
   - Traders can ONLY read their own `organizations/{orgId}` document where `orgId == userOrgId`.
   - Traders cannot modify vessel schedules, berths, clearance approvals, or other traders' records.
4. **Public Visitor Isolation (`public_visitor` / unauthenticated)**:
   - Public visitors can ONLY read `publicTracking` records where `resource.data.publicTrackingApproved == true` (zero PII: no consignee names, values, emails, or holds).
   - Public visitors can ONLY read `vessels`, `voyages`, `portCalls`, `terminals`, and `berths` where `resource.data.isPublicSchedule == true`.
   - Public visitors are strictly denied access to `shipments`, `manifests`, `cargoItems`, `containers`, `documents`, `clearanceWorkflows`, `warehouses`, `organizations`, `users`, and `auditLogs`.
5. **Append-Only Audit Logs**: `auditLogs` allows `create` by verified internal staff (with `actorUserId == request.auth.uid` and `timestamp == request.time`), `read` only by `super_admin` and `port_admin`, and strictly denies all `update` and `delete`.
6. **PII Isolation & Privilege Escalation Guard**: `users/{userId}` can only be read by the document owner (`request.auth.uid == userId`) or `super_admin` / `port_admin`. Users cannot modify their own `role`, `organizationId`, or `isActive` fields.
7. **Terminal State Locking**: Departed `portCalls` (`status == 'departed'`), released `clearanceWorkflows` (`status == 'released'`), and archived `manifests` (`status == 'archived'`) cannot be modified by non-admin staff.
8. **Payload & Schema Integrity**: Every write runs `isValid[Entity]()` checking required keys (`hasAll`), allowed keys (`hasOnly`), string `.size()` bounds, ID regex (`^[a-zA-Z0-9_\-]+$`), and immutable fields (`createdAt`, `createdBy`).

---

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Collection | Expected Outcome |
| --- | --- | --- | --- |
| 1 | **Privilege Escalation**: Non-admin user updates `users/{uid}` setting `role: "super_admin"` | `users` | `PERMISSION_DENIED` |
| 2 | **Unverified Admin Email Spoof**: User with `email: "baderomar1989@gmail.com"` and `email_verified: false` tries admin write | `systemMeta` | `PERMISSION_DENIED` |
| 3 | **Cross-Tenant Shipment Read**: `trader_importer` (org `org-redsea`) queries `shipments` without `consigneeOrgId == 'org-redsea'` or reads `org-alrashed` shipment | `shipments` | `PERMISSION_DENIED` |
| 4 | **Cross-Tenant Document Upload**: `trader_importer` (org `org-redsea`) creates a `documents` record with `organizationId: "org-alrashed"` | `documents` | `PERMISSION_DENIED` |
| 5 | **Public Visitor PII Scraping**: Unauthenticated/public user lists `containers` or `shipments` or reads unapproved `publicTracking` (`publicTrackingApproved: false`) | `shipments` / `publicTracking` | `PERMISSION_DENIED` |
| 6 | **Shadow Field Injection**: `cargo_ops` creates or updates a `containers` doc adding ghost field `customsBypass: true` | `containers` | `PERMISSION_DENIED` |
| 7 | **ID Poisoning**: Creating a document with a 200-char or slash-injected ID (`../admin`) | `vessels` | `PERMISSION_DENIED` |
| 8 | **Value Poisoning**: Updating `berths` status with a 5KB string or wrong type (`maxDraftMeters: "deep"`) | `berths` | `PERMISSION_DENIED` |
| 9 | **Audit Log Tampering**: Even `super_admin` attempts to `update` or `delete` an existing `auditLogs` document | `auditLogs` | `PERMISSION_DENIED` |
| 10 | **Terminal State Bypass**: `clearance_officer` attempts to modify a `clearanceWorkflows` document after `status == 'released'` | `clearanceWorkflows` | `PERMISSION_DENIED` |
| 11 | **Client Timestamp Forgery**: Creating a `vessels` doc with `createdAt` forged 5 years in the past instead of `request.time` | `vessels` | `PERMISSION_DENIED` |
| 12 | **Role Boundary Violation**: `vessel_ops` attempts to approve `clearanceWorkflows` or mutate `organizations` credit limits | `clearanceWorkflows` / `organizations` | `PERMISSION_DENIED` |
