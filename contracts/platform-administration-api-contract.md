# Platform administration API contract (frontend Stage 7)

All routes are relative to `/api/v1` and require an authenticated `FieldGuard Super Admin` session. The backend MUST enforce platform-level authorization server-side; hiding navigation is not an authorization boundary. Tenant identifiers and cross-tenant access must be validated by the backend.

## Tenant management

- `GET /platform/tenants` — paginated tenant list; supports `search`, `status`, `region`, `page`, `pageSize`.
- `POST /platform/tenants` — register tenant: `{ name, slug, adminEmail, region }`.
- `PATCH /platform/tenants/{tenantId}/status` — `{ status: "active" | "suspended" }`; require reason, audit event and safe lifecycle transition server-side.


## Company onboarding review

- GET /platform/onboarding/applications — paginated platform-admin queue. Rows include company and owner details, plan and billing cycle, ownerVerified, status and creation time.
- POST /platform/onboarding/applications/{applicationId}/approve — { tenantCode, branchName, branchCode, timeZoneId, employeeCode }. Backend must require verified Entra owner identity and atomically create tenant, branch, owner identity binding, owner role/permissions and subscription.
- POST /platform/onboarding/applications/{applicationId}/reject — { reason }. Backend must allow only pending applications and audit the decision.

Approval is disabled in the browser until ownerVerified === true; this is a usability cue only. The backend must enforce the identity and platform-admin checks independently.

## Plans and entitlements

- `GET /platform/plans` — list plans and feature entitlements.
- `POST /platform/plans` — `{ name, code, currency, monthlyPrice, employeeLimit, features: string[] }`.
- `PUT /platform/plans/{planId}` — update plan metadata; existing subscriptions must retain immutable historical price/entitlement snapshots.

## Subscriptions

- `GET /platform/subscriptions` — list tenant subscriptions and renewal status.
- `POST /platform/subscriptions` — `{ tenantId, planId, billingCycle, startAt, renewalAt }`.
- `PATCH /platform/subscriptions/{subscriptionId}/status` — `{ status: "active" | "paused" }`; enforce valid transitions, grace periods, billing state and audit history.

## Read-only platform workspaces

- `GET /platform/usage` — tenant/service usage and configured limits.
- `GET /platform/invoices` — invoice history, currency, totals, due dates and payment status.
- `GET /platform/security/events` and `GET /platform/security/summary` — platform-admin-only authentication/session security event feed and summaries with filters and bounded date ranges. Event details are privacy-minimised and do not contain credentials, raw tokens, email addresses or raw IP addresses.
- `GET /platform/audit` — immutable platform and tenant administration audit events.
- `GET /platform/support/tickets` — platform support queue.
- `GET /platform/compliance/controls` and `POST /platform/compliance/controls` — internal control catalogue inventory and creation.
- `POST /platform/compliance/controls/{controlId}/deactivate` — deactivate an internal control.
- `GET /platform/compliance/evidence` — tenant submissions across the platform.
- `POST /platform/compliance/evidence/{evidenceId}/review` — one-time accept/reject review with required rationale.
- `GET /platform/compliance/evidence/{evidenceId}/download` — download after SHA-256 verification.

## Announcements

- `GET /platform/announcements` — announcement list.
- `POST /platform/announcements` — `{ title, body, audience, publishAt? }`; backend must validate audience scope, sanitize content, schedule publication and audit changes.

## Common response and security requirements

List endpoints should return `{ items: [], page, pageSize, total }` (the frontend also tolerates a bare array or `{ data: [] }`). Mutations should return the persisted server representation and a stable identifier. Use RFC 7807-style problem responses with safe user-facing detail and a trace/correlation identifier.

Every write must be audited with actor, action, target, timestamp, outcome and correlation ID. Enforce optimistic concurrency for mutable tenant, plan and subscription records. Never trust tenant IDs, plan prices, entitlement values, invoice totals, roles or status transitions supplied by the browser. Billing amounts and invoice states must be calculated/owned by the billing service; this frontend does not initiate payments or generate statutory invoices.

The frontend intentionally displays an unavailable/error state when an endpoint is absent or unreachable. No sample tenant, subscription, usage, invoice or security data is fabricated.


## Security and compliance administration

- Platform security event filters support `eventType`, `outcome`, `severity`, `source`, `tenantId`, `entraObjectId` and a bounded date range of at most 90 days. Event details intentionally exclude credentials, raw tokens, user email and raw IP address.
- Platform administrators can list, create and deactivate internal compliance controls through `/platform/compliance/controls` and `/platform/compliance/controls/{controlId}/deactivate`.
- Platform administrators can review tenant-submitted control evidence once, with a mandatory rationale, and download the evidence only after the backend verifies its SHA-256 digest.
- The compliance catalogue remains an internal control/evidence register; it does not issue a legal or industry certification.
