# Frontend module and workflow audit

Audit baseline: `AurqythGuard-Frontend/main` at `bd540cd8568d9c7d760f7e2b3752dada6fe1b322`, checked against `AurqythGuard-backend/main` at `791cca2e3df85f9153de7a50daed9468f86a6ff3`.

This document separates navigation metadata, a real specialist screen, a generic endpoint workspace and a complete end-to-end workflow. A menu label alone is not implementation evidence.

## Module delivery states

- **Connected specialist workflow** — a dedicated page calls a domain API and handles loading/error/empty states.
- **Connected generic workspace** — a generic data workspace calls an existing API. It may provide read-only list behavior; it is not equivalent to full lifecycle management.
- **Backend foundation only** — an API or employee workflow exists, but a complete company-admin/reviewer interface is not established.
- **Unavailable** — no matching backend endpoint or complete workflow is currently wired. The UI must keep an explicit unavailable state and must not display fabricated data.

## Connected specialist workflows

| Navigation area | Frontend implementation | Backend/API contract | Boundary |
|---|---|---|---|
| Live operations | `LiveOperationsPage` | `GET /locations/live`, `GET /locations/heatmap` | Current GPS attendance snapshot and rounded aggregates; not a continuous device-tracking stream. |
| Attendance review | `AttendanceManagementPage` | `GET /attendance`, correction and exception APIs | Backend permission and branch scope remain authoritative. |
| Schedules, shifts and exceptions | `ScheduleManagementPage` | `/schedules`, `/schedule-exceptions` | Review requires the separate `schedule.review` permission. |
| Company policies | `ScheduleManagementPage` work-mode tab | `GET/POST /work-mode-policies` | Work-mode policies are connected; there is no general-purpose company policy catalogue. |
| CRM leads | `LeadManagementPage` | `/leads`, follow-ups and status | Does not imply a complete CRM customer master. |
| Campaigns | `CampaignManagementPage` | `/crm/campaigns` and campaign lifecycle routes | Campaign lifecycle and recipients are API-backed; full marketing automation/attribution is not claimed. |
| Routes and territories | `RouteTerritoryManagementPage` | `/routes`, `/territories`, stops | CRUD/state workflows exist; no route optimizer or map matching. |
| Customer portal | `CustomerPortal` | `/customer/*`, visit verification/response routes | Customer-owned view; email possession and QR challenges are not legal identity proof. |
| Customer support | `CustomerSupportPage` | `POST /support/tickets`, `GET /support/tickets/me`, `GET /support/tickets/{id}`, `POST /support/tickets/{id}/messages` | Requester-only customer workflow; branch is derived from the active customer record; no staff queue/assignment/investigation access. |
| Customer QR issuer | `CustomerQrIssuerPage` | `GET /customers`, `POST /customers/{id}/verification/qr` | Issues a payload; this frontend does not yet render a QR image because no QR encoder dependency is present. |
| Investigation centre | `InvestigationCentrePage` | `/support/investigations/*`, findings, evidence custody, appeals and decisions | Human-reviewed governance; no automatic scoring or disciplinary action. |
| Independent HR reviews | `InvestigationDecisionReviewsPage` | pending queue, verified evidence download and one-time decision review | Dedicated `investigation.decisions.review`; self-review and out-of-scope branches are rejected server-side. |
| Compliance evidence | `ComplianceEvidencePage` | `/compliance/controls`, `/compliance/evidence` | Internal evidence submission and integrity tracking; not certification. |
| Platform security/compliance | `PlatformSecurityCompliancePage` | `/platform/security/*`, `/platform/compliance/*` | Platform-admin only; query feed is not a SIEM. |
| Platform announcements | `PlatformAnnouncementsPage` | `/platform/announcements`, `/announcements` | Draft/publish/archive and tenant/user acknowledgement. |
| Platform subscriptions and billing | `PlatformSubscriptionsPage`, `PlatformBillingInvoicesPage`, `TenantBillingInvoicesPage` | `/platform/tenants/*/subscription`, platform billing and tenant invoice routes | Razorpay provider acceptance remains separate. |
| Platform overview and usage | `PlatformPortal` | `/platform/tenants`, `/platform/usage` | Depends on platform-admin Entra allowlist. |
| Platform support | `PlatformSupportDeskPage` | platform support APIs | Platform support view; not a general tenant ticket API. |
| Tenant support | `SupportDeskPage` | `/support/tickets/*` | Manager/admin ticket queue; employee self-service tickets remain in employee workspace. |
| HR and payroll | `HRManagementPage`, `DocumentsPayrollPage` | employee lifecycle, payroll structures/tax, publish, documents/templates/assignments/retention | Internal payroll calculator is not a statutory payroll engine; acknowledgement is not qualified signing. |
| Reports and exports | `ReportsAnalyticsPage` | `/reports/*`, `/exports/{dataset}.{format}` | Permission-scoped reports and CSV/XLSX outputs; advanced predictive analytics are not implied. |
| Notifications | `NotificationInboxPage` | `/notifications/inbox`, preferences and acknowledgement routes | Inbox works; actual FCM/APNs/email/SMS delivery requires provider configuration. |
| Devices and sessions | `DeviceManagementPage` | `/devices`, identity session APIs | Device attestation is not implemented. |
| Employee self-service | `EmployeeSelfServicePage` | attendance, requests, payslips, documents and support APIs | Employee-owned data and server-side resource checks. |

## Generic API-backed workspaces

The `moduleRegistry` has 57 module definitions. Fourteen entries currently declare a generic endpoint; generic workspaces are deliberately limited and should not replace the specialist screens above.

| Generic module | Endpoint | Capability exposed |
|---|---|---|
| Employees | `/employees` | Employee list and create form; full HR lifecycle is in the HR specialist page. |
| Attendance | `/attendance` | Read listing; review actions are in the attendance specialist page. |
| Schedules & shifts | `/schedules` | Read listing; schedule/exception operations are in the specialist page. |
| Customers & visits | `/visits` | Read listing; customer portal and visit lifecycle use specialist flows. |
| Tasks & campaigns | `/tasks` | Task listing/create; campaign lifecycle is in the CRM campaign page. |
| Expenses & incentives | `/expenses` | Expense listing; incentive calculations are not implied. |
| Audit log / Activity log | `/audit` | Tenant audit listing subject to backend permissions. |
| Branches | `/branches` | Branch list/create; no generic edit form. |
| Employee devices | `/devices` | Device list; lifecycle actions are in device specialist UI. |
| Leave & breaks | `/leave` | Leave review queue; employee requests are in self-service. |
| Geofences | `/geofences` | Read listing; policies/alerts are handled in dedicated workflows. |
| Visit lifecycle | `/visits` | Read listing; employee visit actions use the field/mobile contract. |
| Reimbursements | `/expenses` | Expense list; reimbursement eligibility/status remains backend-controlled. |

The generic workspace currently provides no edit action in the registry. Only Employees, Tasks & campaigns and Branches declare generic create forms. The dedicated specialist pages are the supported workflow surfaces for operations requiring lifecycle transitions or additional authorization.

## Navigation wired to specialist screens by this change

- **Risk & investigations** now opens the existing Investigation Centre instead of the blank generic module workspace.
- **Company policies** now opens Schedule Management on its Work Mode Policies tab.
- **Help & support** now opens the tenant Support Desk; Field Employees are routed to their own ticket tab rather than an administrative queue.

These route changes reuse the existing components and API contracts. They do not grant permissions; backend endpoint authorization remains the security boundary.

## Remaining unavailable or narrower-than-label areas

| Module label | Current limitation |
|---|---|
| Global search | Search shortcut exists, but there is no cross-domain search endpoint or real result page. |
| Departments | No department CRUD/API contract is present. |
| Roles & permissions | No complete role/permission administration workflow is wired in the frontend. |
| General Settings | No general tenant settings catalogue/API is present. |
| General policy catalogue | Work-mode policy CRUD exists; a unified attendance/visit/expense/privacy policy engine is not exposed as one complete workflow. |
| Activity timeline | Current location API exposes recent attendance GPS points and rounded heatmaps; it does not classify trips, stops or travel patterns. |
| Verification administration | Customer portal verification and QR issuance exist; there is no complete central dynamic-verification administration/review console. |
| Visit evidence administration | Employee visit evidence upload/download exists; a full reviewer queue and retention/legal-hold console is not established. |
| Customer discovery administration | Employee workspace records exist; a complete company-side duplicate-review/approval workflow is not established. |
| Fraud rules | No configurable rule-authoring/evaluation engine is present. |
| Device integrity | No server-verified device attestation or device-risk signal service is present. |
| Identity verification | Email possession challenge is available; legal identity/liveness verification is not. |
| Collusion patterns | No automated relationship/collusion analysis engine is present. |
| Risk scoring | Human-reviewed risk signals exist; automated risk scoring is not present. |
| Incentives | No verified commission/incentive calculator and attribution lifecycle is present. |

These items must remain explicitly unavailable until a real backend contract, authorization model, persistence/migration, tests and specialist UI are implemented. Do not attach generic CRUD forms to unrelated endpoints merely to make a navigation item appear functional.

## Validation status and release gate

- Mainline frontend CI: TypeScript typecheck, Vitest, production bundle, production container smoke test and onboarding Playwright E2E passed on the audited baseline.
- Security/compliance/investigation browser E2E is present in the repository; the latest workflow evidence should be checked for the exact test jobs on each changed PR.
- The backend mainline CI applies migrations 001–041 and passes Release build, full unit/integration suite, PostgreSQL RLS/grant checks, backup/restore and container/Compose validation.
- Authenticated paired workflow testing against an isolated staging database is not evidenced by these CI jobs and remains required.
- Accessibility, viewport, real user-role and production browser acceptance must be completed against the deployed staging frontend.

