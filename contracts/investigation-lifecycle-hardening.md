# Investigation lifecycle extension — UI contract

This extension uses the existing Investigation Centre and lifecycle panel. It does not create a second investigation module.

## Manager controls
- Cancel a pending employee explanation or customer confirmation with a required reason.
- Close an investigation with a required disposition and rationale.
- Reopen a closed investigation with a required rationale.
- Show the outstanding-request count and block the close action until all requests and submitted appeals are resolved or cancelled.
- Show closure actor/time and rationale in the investigation record.

## Status semantics
A risk signal is a factual human-reviewed indicator, not proof of fraud. Employee or customer non-response/expiry is not a negative confirmation. Closure records administrative disposition only and does not generate a disciplinary outcome.

## API
- `POST /support/investigation-explanations/{requestId}/cancel` accepts `{ reason }`.
- `POST /support/investigation-confirmations/{requestId}/cancel` accepts `{ reason }`.
- `PATCH /support/investigations/{investigationId}/close` accepts `{ disposition, rationale }`.
- `PATCH /support/investigations/{investigationId}/reopen` accepts `{ rationale }`.

## Evidence integrity and decision governance
- Evidence uploaded after migration 040 is represented by a separate metadata record with file size, content type, SHA-256 digest and `Verified` integrity status.
- The detail view shows integrity status and the append-only custody trail. Every new download is verified by the server; a digest mismatch blocks the response.
- Pre-migration evidence is explicitly labelled `LegacyUnverified`. The UI does not display it as cryptographically verified; authorized users must re-upload it to establish a digest.
- A Finding entry must select a subject employee. The backend verifies the employee belongs to the same tenant and branch as the investigation.
- Recommendations must reference a finding linked to the same employee. An independent HR administrator must accept/reject the recommendation with a required rationale. The recommender cannot review their own recommendation.
- Investigation close controls remain disabled while any recommendation is awaiting HR review. Backend enforcement is authoritative.


## Dedicated reviewer permission

The HR pending-review workspace is gated by `investigation.decisions.review`, not `hr.manage`. This lets an explicitly assigned reviewer see pending recommendation context and evidence within their authorized branches without receiving payroll, employee lifecycle or general investigation permissions. The review route's permission is separate from the `support.investigate` permission used to operate the investigation itself.
