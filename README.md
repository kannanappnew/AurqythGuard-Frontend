# AurqythGuard Frontend

React + TypeScript web client for the AurqythGuard workforce platform.

## Connected web workflows

The current web application integrates with the backend for:
- Authentication, MFA, browser refresh-cookie sessions, session revocation and registered-device management.
- Company onboarding, tenant/branch/employee administration and permission-aware navigation.
- Attendance recording and review, correction/exception queues, schedules, leave and work-mode policies.
- Geofences, alert policy, branch-scoped alert acknowledgement/resolution, live location snapshots and aggregated heatmaps.
- Tasks, visits, expenses, CRM leads/campaigns, territories and route/stop planning.
- Customer portal, visit OTP/QR verification, feedback and customer confirmations.
- Support tickets and human-reviewed investigation workflows, including risk-signal review, employee explanations, customer confirmations, appeals, employee-linked findings, SHA-256 evidence custody and independent HR decisions.
- Tenant compliance control evidence submission, malware-scanned file storage, integrity verification and platform-admin review.
- Platform authentication/session security-event feed and summary, separate from administrative audit history.
- Employee self-service, payroll records, document upload/download, templates, acknowledgements and retention workflows.
- Notification inbox/preferences/acknowledgements, reporting, CSV/XLSX exports, and platform tenant/subscription/billing/support/audit/announcements surfaces.

A visible navigation entry is not proof of a complete workflow. The frontend uses unavailable states where a route or external capability is not implemented/configured. The backend remains authoritative for identity, tenant isolation, branch scope and permissions.

## Known end-to-end limitations

The current release is not a claim of full production completion. Important outstanding capabilities and acceptance gates include:
- Qualified electronic signatures, controlled signature evidence and legally governed letter issuance. A document acknowledgement is not a qualified e-signature.
- Qualified electronic signatures, legally governed signing and certificate validation. Acknowledgement and internal decision records are not qualified electronic signatures.
- SIEM export/real-time alerting, formal security incident response automation and target-environment event retention/KMS validation. The current platform security feed is an API review surface, not a SIEM.
- External FCM/APNs/email/SMS adapters and credentials, plus provider delivery acceptance tests.
- Real Microsoft Entra owner-verification/platform-admin acceptance in the target tenant and approved public client configuration.
- Razorpay test-mode paired API/webhook acceptance using configured secrets; production payment activation is separate.
- Azure private document storage, malware scanning, production Data Protection keys, database role separation, HTTPS/CORS/proxy configuration and backup/restore drills in the target environment.
- Full paired frontend/backend E2E, performance, accessibility and security acceptance against an isolated staging environment.

See the `contracts/` directory for frontend/backend route contracts and workflow boundaries. The compliance control register is internal and does not confer ISO/SOC or other certification; platform evidence acceptance is not an external audit opinion. See the backend security, deployment and provider runbooks before configuring a real environment.

## Authentication providers

- Company Owner, Company Admin, HR Admin and FieldGuard Super Admin sign in through Microsoft Entra ID (MSAL). Configure `VITE_ENTRA_TENANT_ID`, `VITE_ENTRA_CLIENT_ID` and `VITE_ENTRA_API_SCOPE` (for example `api://<api-application-id>/access_as_user`). The SPA scope must be exposed by the backend API app registration.
- Other supported workforce and customer roles use tenant-code/email/password authentication where enabled by the backend.
- Never treat client navigation as an authorization boundary; the backend verifies the token and permission on every protected request.

## Technology

- React 19, TypeScript and Vite
- React Router and TanStack Query
- Axios API client and Zod validation
- Recharts, Framer Motion and Lucide
- Responsive installable PWA shell

## Local development

```bash
npm install
cp .env.example .env
npm run dev
```

Set `VITE_API_BASE_URL` to the backend API base URL (default: `/api/v1`). Configure an approved map tile provider for production map rendering.

## Validation

```bash
npm run typecheck
npm run test
npm run build
```

CI also builds and smoke-tests the production container and runs Playwright browser acceptance for company onboarding, independent HR decision review, compliance evidence submission/download and employee-linked investigation workflows. A green frontend build does not prove external providers, a deployed API or target-environment configuration are operational.

## Container deployment

Build the static web image:

```bash
docker build --pull \
  --build-arg VITE_API_BASE_URL=https://api.example.com/api/v1 \
  -t aurqythguard-web:local .
docker run --rm -p 8080:8080 aurqythguard-web:local
```

The production image serves the PWA with unprivileged Nginx on port `8080`, provides `/healthz`, uses SPA route fallback and applies browser security/cache headers. Only public Vite values may be supplied at build time. Never pass database, JWT, bootstrap, payment, webhook, SMTP or provider secrets to the frontend image.

## Security boundaries

- Access tokens are held in memory; browser refresh tokens use HttpOnly cookies.
- Backend authorization and tenant/branch isolation remain authoritative.
- Employee location must be limited to disclosed and authorized work activity.
- Authenticated API responses are excluded from PWA caching.
- Production frontend and API must both use HTTPS with an exact CORS origin and persistent secure Data Protection keys.

## Mobile application boundary

The separate Flutter employee application is not part of this repository's web implementation and is not modified by this work.
