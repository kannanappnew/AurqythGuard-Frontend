import { expect, test } from "@playwright/test";

const tenantId = "00000000-0000-4000-8000-000000000100";
const branchId = "00000000-0000-4000-8000-000000000101";
const userId = "00000000-0000-4000-8000-000000000102";
const employeeId = "00000000-0000-4000-8000-000000000103";
const controlId = "00000000-0000-4000-8000-000000000104";
const investigationId = "00000000-0000-4000-8000-000000000105";
const findingId = "00000000-0000-4000-8000-000000000106";
const decisionId = "00000000-0000-4000-8000-000000000107";
const evidenceEntryId = "00000000-0000-4000-8000-000000000108";

function response(route: import("@playwright/test").Route, body: unknown, status = 200) {
  return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

async function signInThroughApi(
  page: import("@playwright/test").Page,
  role: "HR Admin" | "Company Owner",
  permissions: string[],
) {
  await page.route("**/api/v1/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/identity/me")) {
      await response(route, {
        id: userId, displayName: "Taylor Morgan", email: "taylor@example.test",
        role, tenantId, branchName: "North", permissions,
      });
      return;
    }
    if (url.pathname.endsWith("/identity/me/navigation")) {
      await response(route, { items: [], version: "test-role-fallback" });
      return;
    }
    if (url.pathname.endsWith("/dashboard/overview")) {
      await response(route, { totalVisits: 0, changePercent: 0, teamPulse: null, activity: [], attention: { count: 0, items: [] } });
      return;
    }
    await response(route, { title: "Unexpected API request", path: url.pathname }, 404);
  });
  await page.goto("/");
  await expect(page.getByText("Taylor Morgan").first()).toBeVisible();
}

test("HR Admin reviews a pending investigation without investigator access", async ({ page }) => {
  const pending = [{
    id: decisionId, investigationId, title: "Attendance investigation",
    branchId, employeeId, employeeName: "Alex Employee",
    findingEntryId: findingId, findingBody: "Attendance record differs from approved schedule.",
    recommendation: "FurtherReview",
    rationale: "The source records conflict and need independent HR review.",
    recommendedByUserId: "00000000-0000-4000-8000-000000000201",
    createdAt: "2026-12-29T10:00:00Z",
    evidence: [{
      entryId: evidenceEntryId, fileName: "access-review.pdf", contentType: "application/pdf",
      sizeBytes: 1024, sha256: "A".repeat(64), integrityStatus: "Verified", createdAt: "2026-12-29T09:00:00Z",
    }],
  }];
  let reviewPayload: Record<string, unknown> | undefined;
  const calls: string[] = [];

  await page.route("**/api/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    calls.push(`${request.method()} ${url.pathname}`);

    if (url.pathname.endsWith("/identity/me")) {
      await response(route, {
        id: userId, displayName: "Taylor Morgan", email: "taylor@example.test",
        role: "HR Admin", tenantId, branchName: "North", permissions: ["investigation.decisions.review"],
      });
      return;
    }
    if (url.pathname.endsWith("/identity/me/navigation")) {
      await response(route, { items: [{ group: "ORGANISATION", label: "Employees", icon: "users" }], version: "test-server-navigation" });
      return;
    }
    if (url.pathname.endsWith("/dashboard/overview")) {
      await response(route, { totalVisits: 0, changePercent: 0, teamPulse: null, activity: [], attention: { count: 0, items: [] } });
      return;
    }
    if (url.pathname.endsWith("/support/investigation-decisions/pending") && request.method() === "GET") {
      await response(route, { page: 1, pageSize: 100, total: pending.length, items: pending });
      return;
    }
    if (url.pathname.endsWith(`/support/investigation-decisions/${decisionId}/evidence/${evidenceEntryId}`) && request.method() === "GET") {
      await route.fulfill({
        status: 200, body: Buffer.from("%PDF-1.7\nverified HR review evidence"),
        headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="access-review.pdf"' },
      });
      return;
    }
    if (url.pathname.endsWith(`/support/investigation-decisions/${decisionId}/review`) && request.method() === "POST") {
      reviewPayload = request.postDataJSON() as Record<string, unknown>;
      pending.splice(0, pending.length);
      await response(route, { id: "review-001", decisionId, decision: reviewPayload.decision, note: reviewPayload.note }, 200);
      return;
    }
    await response(route, { title: "Unexpected API request", path: url.pathname }, 404);
  });

  await page.goto("/");
  await expect(page.getByText("Taylor Morgan").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Investigation decision reviews" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Investigation centre" })).toHaveCount(0);
  await page.getByRole("button", { name: "Investigation decision reviews" }).click();

  await expect(page.getByRole("heading", { name: /Investigation decision reviews/ })).toBeVisible();
  await expect(page.getByText("Attendance investigation")).toBeVisible();
  await expect(page.getByText("Alex Employee")).toBeVisible();
  await expect(page.getByText("Attendance record differs from approved schedule.")).toBeVisible();
  await expect(page.locator(".investigation-evidence").getByText(/application\/pdf.*Verified/)).toBeVisible();

  const downloadWait = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download & verify/ }).click();
  const download = await downloadWait;
  expect(download.suggestedFilename()).toBe("access-review.pdf");

  await page.getByLabel("Independent HR review rationale").fill("I reviewed the finding and verified the supporting evidence within my branch scope.");
  await page.getByRole("button", { name: "Accept recommendation" }).click();
  await expect(page.getByText("No independent reviews pending")).toBeVisible();
  expect(reviewPayload).toMatchObject({
    decision: "Accepted",
    note: "I reviewed the finding and verified the supporting evidence within my branch scope.",
  });
  expect(calls).toContain(`GET /api/v1/support/investigation-decisions/pending`);
  expect(calls).toContain(`GET /api/v1/support/investigation-decisions/${decisionId}/evidence/${evidenceEntryId}`);
  expect(calls).toContain(`POST /api/v1/support/investigation-decisions/${decisionId}/review`);
});

test("company owner uploads compliance evidence against an allowed branch", async ({ page }) => {
  const items: Array<Record<string, unknown>> = [];
  let uploadContentType = "";
  let uploadMethod = "";
  const pdf = Buffer.from("%PDF-1.7\nquarterly access review");
  await signInThroughApi(page, "Company Owner", ["documents.read", "documents.manage", "branch.access.all", "investigation.decisions.review", "support.investigate"]);

  await page.route("**/api/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/identity/me") || url.pathname.endsWith("/identity/me/navigation") || url.pathname.endsWith("/dashboard/overview")) {
      await response(route, {
        id: userId, displayName: "Taylor Morgan", email: "taylor@example.test",
        role: "Company Owner", tenantId, branchName: "North",
        permissions: ["documents.read", "documents.manage", "branch.access.all", "investigation.decisions.review", "support.investigate"],
      });
      return;
    }
    if (url.pathname.endsWith("/compliance/controls") && request.method() === "GET") {
      await response(route, { items: [{ id: controlId, code: "AG-SEC-001", framework: "AurqythGuard Internal", title: "Access review", description: "Review privileged access.", owner: "Security" }] });
      return;
    }
    if (url.pathname.endsWith("/compliance/branches") && request.method() === "GET") {
      await response(route, { items: [{ id: branchId, name: "North Branch", code: "NORTH" }] });
      return;
    }
    if (url.pathname.endsWith("/compliance/evidence") && request.method() === "GET") {
      await response(route, { page: 1, pageSize: 100, total: items.length, items });
      return;
    }
    if (url.pathname.endsWith("/compliance/evidence") && request.method() === "POST") {
      uploadContentType = request.headers()["content-type"] ?? "";
      uploadMethod = request.method();
      const item = {
        id: "00000000-0000-4000-8000-000000000301", code: "AG-SEC-001", title: "Access review",
        branchId, fileName: "quarterly-access-review.pdf", contentType: "application/pdf",
        sizeBytes: pdf.length, sha256: "B".repeat(64), description: "Quarterly privileged-access review.",
        status: "Submitted", createdAt: "2026-12-29T10:00:00Z",
      };
      items.splice(0, items.length, item);
      await response(route, item, 201);
      return;
    }
    if (url.pathname.endsWith("/compliance/evidence/00000000-0000-4000-8000-000000000301/download") && request.method() === "GET") {
      await route.fulfill({ status: 200, body: pdf, headers: { "Content-Type": "application/pdf" } });
      return;
    }
    await response(route, { title: "Unexpected API request", path: url.pathname }, 404);
  });

  const complianceNav = page.getByRole("button", { name: "Privacy & compliance" });
  await expect(complianceNav).toBeVisible();
  await complianceNav.click({ force: true });
  await expect(page.getByRole("heading", { name: /Privacy & compliance/ })).toBeVisible();
  await page.getByLabel("Internal control").selectOption(controlId);
  await page.getByLabel("Branch scope (optional for tenant-wide evidence)").selectOption(branchId);
  await page.getByLabel("Evidence description").fill("Quarterly privileged-access review.");
  await page.locator('input[type="file"]').setInputFiles({
    name: "quarterly-access-review.pdf", mimeType: "application/pdf", buffer: pdf,
  });
  await page.getByRole("button", { name: "Submit evidence" }).click();

  await expect(page.getByText("quarterly-access-review.pdf")).toBeVisible();
  expect(uploadMethod).toBe("POST");
  expect(uploadContentType).toContain("multipart/form-data");

  const downloadWait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download", exact: true }).click();
  const download = await downloadWait;
  expect(download.suggestedFilename()).toBe("quarterly-access-review.pdf");
});


test("investigator records an employee-linked finding and cannot self-review or close it", async ({ page }) => {
  let entries: Array<Record<string, unknown>> = [];
  let decisions: Array<Record<string, unknown>> = [];
  let outstanding = 0;
  const calls: string[] = [];

  await page.route("**/api/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    calls.push(`${request.method()} ${url.pathname}`);
    if (url.pathname.endsWith("/identity/me")) {
      await response(route, {
        id: userId, displayName: "Taylor Morgan", email: "taylor@example.test",
        role: "Company Owner", tenantId, branchName: "North",
        permissions: ["support.investigate", "investigation.decisions.review", "branch.access.all"],
      });
      return;
    }
    if (url.pathname.endsWith("/identity/me/navigation")) {
      await response(route, { items: [], version: "test-role-fallback" });
      return;
    }
    if (url.pathname.endsWith("/dashboard/overview")) {
      await response(route, { totalVisits: 0, changePercent: 0, teamPulse: null, activity: [], attention: { count: 0, items: [] } });
      return;
    }
    if (url.pathname.endsWith("/support/investigations") && request.method() === "GET") {
      await response(route, { items: [{
        id: investigationId, ticketId: "ticket-001", title: "Attendance investigation",
        summary: "Review the attendance discrepancy.", status: "Open",
        updatedAt: "2026-12-29T10:00:00Z",
      }] });
      return;
    }
    if (url.pathname.endsWith(`/support/investigations/${investigationId}`) && request.method() === "GET") {
      await response(route, {
        investigation: {
          id: investigationId, ticketId: "ticket-001", branchId, title: "Attendance investigation",
          summary: "Review the attendance discrepancy.", status: "Open",
          openedByUserId: userId, createdAt: "2026-12-29T09:00:00Z", updatedAt: "2026-12-29T10:00:00Z",
        },
        entries, evidenceRecords: [], evidenceCustody: [], decisions,
        outstandingWork: { employeeExplanations: 0, customerConfirmations: 0, appeals: 0, decisionReviews: outstanding, total: outstanding },
      });
      return;
    }
    if (url.pathname.endsWith(`/support/investigations/${investigationId}/entries`) && request.method() === "POST") {
      const payload = request.postDataJSON() as Record<string, unknown>;
      expect(payload).toMatchObject({
        entryType: "Finding", body: "The check-in conflicts with the approved shift record.", subjectEmployeeId: employeeId,
      });
      entries = [{
        id: findingId, authorUserId: userId, entryType: "Finding", body: String(payload.body),
        subjectEmployeeId: employeeId, createdAt: "2026-12-29T10:05:00Z",
      }];
      await response(route, entries[0], 201);
      return;
    }
    if (url.pathname.endsWith(`/support/investigations/${investigationId}/decisions`) && request.method() === "POST") {
      const payload = request.postDataJSON() as Record<string, unknown>;
      expect(payload).toMatchObject({
        employeeId, findingEntryId: findingId, recommendation: "FurtherReview",
        rationale: "A separate HR assessment is required.",
      });
      decisions = [{
        id: decisionId, findingEntryId: findingId, employeeId,
        recommendation: "FurtherReview", rationale: String(payload.rationale),
        recommendedByUserId: userId, createdAt: "2026-12-29T10:06:00Z", review: null,
      }];
      outstanding = 1;
      await response(route, decisions[0], 201);
      return;
    }
    if (url.pathname.endsWith("/support/investigations/00000000-0000-4000-8000-000000000105/risk-signals") ||
        url.pathname.includes("/explanations") || url.pathname.includes("/confirmations") ||
        url.pathname.includes("/appeals")) {
      await response(route, { items: [] });
      return;
    }
    await response(route, { title: "Unexpected API request", path: url.pathname }, 404);
  });

  await page.goto("/");
  await expect(page.getByText("Taylor Morgan").first()).toBeVisible();
  await page.getByRole("button", { name: "Investigation centre" }).click();
  await page.getByRole("button", { name: /Attendance investigation/ }).click();
  await expect(page.getByRole("heading", { name: /Attendance investigation/ })).toBeVisible();

  await page.getByLabel("Entry type").selectOption("Finding");
  await page.getByLabel("Subject employee ID").fill(employeeId);
  await page.getByLabel("Record details").fill("The check-in conflicts with the approved shift record.");
  await page.getByRole("button", { name: "Save entry" }).click();

  await expect(page.getByText("The check-in conflicts with the approved shift record.")).toBeVisible();
  await page.getByLabel("Employee to whom the finding belongs").fill(employeeId);
  await page.getByLabel("Employee-linked finding").selectOption(findingId);
  await page.getByTestId("investigation-decision-recommendation").selectOption("FurtherReview");
  await page.getByLabel("Recommendation rationale").fill("A separate HR assessment is required.");
  await page.getByRole("button", { name: "Submit recommendation for HR review" }).click();

  await expect(page.getByText("Awaiting an independent review by an authorized HR administrator.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Close investigation" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Accept", exact: true })).toHaveCount(0);
  expect(calls).toContain(`POST /api/v1/support/investigations/${investigationId}/entries`);
  expect(calls).toContain(`POST /api/v1/support/investigations/${investigationId}/decisions`);
});
