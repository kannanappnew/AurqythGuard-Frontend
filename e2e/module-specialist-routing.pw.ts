import { expect, test } from "@playwright/test";

const tenantId = "00000000-0000-4000-8000-000000000100";
const userId = "00000000-0000-4000-8000-000000000102";

function json(route: import("@playwright/test").Route, body: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

test("company navigation opens the connected investigation, policy and support workflows", async ({ page }) => {
  const calls = new Set<string>();

  await page.route("**/api/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/api\/v1/, "");
    calls.add(`${request.method()} ${path}`);

    if (path === "/identity/me" && request.method() === "GET") {
      await json(route, {
        id: userId,
        displayName: "Taylor Morgan",
        email: "taylor@example.test",
        role: "Company Owner",
        tenantId,
        branchName: "North",
        permissions: [
          "support.read",
          "support.manage",
          "support.investigate",
          "schedule.manage",
          "schedule.review",
        ],
      });
      return;
    }

    if (path === "/identity/me/navigation" && request.method() === "GET") {
      await json(route, { items: [], version: "role-fallback-test" });
      return;
    }

    if (path === "/dashboard/overview" && request.method() === "GET") {
      await json(route, {
        metrics: [],
        activity: [],
        trend: [],
        summary: { totalVisits: 0, changePercent: 0 },
        teamPulse: null,
        attention: { count: 0, items: [] },
      });
      return;
    }

    if (path === "/support/investigations" && request.method() === "GET") {
      await json(route, { page: 1, pageSize: 100, total: 0, items: [] });
      return;
    }

    if (path === "/work-mode-policies" && request.method() === "GET") {
      await json(route, { items: [] });
      return;
    }

    if (path === "/support/tickets" && request.method() === "GET") {
      await json(route, { items: [] });
      return;
    }

    await json(route, { title: "Unexpected API request", path }, 404);
  });

  await page.goto("/");
  await expect(page.getByText("Taylor Morgan").first()).toBeVisible();

  await page.getByRole("button", { name: /Risk & investigations/ }).click();
  await expect(page.getByRole("heading", { name: /Investigation register/ })).toBeVisible();
  await expect.poll(() => calls.has("GET /support/investigations")).toBe(true);

  await page.getByRole("button", { name: "Company policies" }).click();
  await expect(page.getByRole("heading", { name: "Work-mode policies", exact: true })).toBeVisible();
  await expect.poll(() => calls.has("GET /work-mode-policies")).toBe(true);

  await page.getByRole("button", { name: "Help & support" }).click();
  await expect(page.getByRole("heading", { name: /Support desk/ })).toBeVisible();
  await expect.poll(() => calls.has("GET /support/tickets")).toBe(true);
});
