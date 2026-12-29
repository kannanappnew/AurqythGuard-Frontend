import { expect, test } from "@playwright/test";

const tenantId = "00000000-0000-4000-8000-000000000300";
const customerId = "00000000-0000-4000-8000-000000000301";
const ticketId = "00000000-0000-4000-8000-000000000302";

function json(route: import("@playwright/test").Route, body: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

test("customer can submit and reply to only their own support request", async ({ page }) => {
  const calls: Array<{ method: string; path: string; body?: unknown }> = [];
  let ownTickets: Array<Record<string, unknown>> = [];
  let messages: Array<Record<string, unknown>> = [];

  await page.route("**/api/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/api\/v1/, "");
    const body = request.postDataJSON?.();
    calls.push({ method: request.method(), path, body });

    if (path === "/identity/me" && request.method() === "GET") {
      await json(route, {
        id: customerId,
        displayName: "Alex Customer",
        email: "alex@example.test",
        role: "Customer",
        tenantId,
        permissions: [],
      });
      return;
    }
    if (path === "/identity/me/navigation" && request.method() === "GET") {
      await json(route, { items: [], version: "customer-support-test" });
      return;
    }
    if (path === "/customer/summary" && request.method() === "GET") {
      await json(route, { completedVisits: 0, upcomingVisits: 0, registeredLocations: 1 });
      return;
    }
    if (path === "/support/tickets/me" && request.method() === "GET") {
      await json(route, { page: 1, pageSize: 50, total: ownTickets.length, items: ownTickets });
      return;
    }
    if (path === "/support/tickets" && request.method() === "POST") {
      const created = {
        id: ticketId,
        subject: (body as Record<string, unknown>).subject,
        description: (body as Record<string, unknown>).description,
        category: (body as Record<string, unknown>).category,
        priority: (body as Record<string, unknown>).priority,
        status: "Open",
      };
      ownTickets = [created];
      await json(route, created, 201);
      return;
    }
    if (path === `/support/tickets/${ticketId}` && request.method() === "GET") {
      await json(route, {
        ticket: ownTickets[0] ?? {
          id: ticketId, subject: "Question about a visit", description: "Please confirm my visit.",
          category: "Visit", priority: "Normal", status: "Open",
        },
        messages,
      });
      return;
    }
    if (path === `/support/tickets/${ticketId}/messages` && request.method() === "POST") {
      messages = [{
        id: "00000000-0000-4000-8000-000000000303",
        authorCustomerId: customerId,
        body: (body as Record<string, unknown>).body,
        isInternal: false,
        createdAt: "2026-12-30T08:00:00Z",
      }];
      await json(route, messages[0], 201);
      return;
    }
    await json(route, { title: "Unexpected API request", path }, 404);
  });

  await page.goto("/");
  await expect(page.getByText("Alex Customer").first()).toBeVisible();
  await page.getByRole("button", { name: "Help & support" }).click();

  await expect(page.getByRole("heading", { name: "My support requests", exact: true })).toBeVisible();
  await page.getByLabel("Subject").fill("Question about a visit");
  await page.getByLabel("Description").fill("Please confirm the visit scheduled for my business.");
  await page.getByLabel("Category").selectOption("Visit");
  await page.getByRole("button", { name: "Submit support request" }).click();

  await expect(page.getByRole("heading", { name: "Question about a visit", exact: true })).toBeVisible();
  await expect.poll(() => calls.some(call => call.method === "GET" && call.path === `/support/tickets/${ticketId}`)).toBe(true);

  await page.getByLabel("Your reply").fill("Thank you. The scheduled time works for me.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect.poll(() => calls.some(call => call.method === "POST" && call.path === `/support/tickets/${ticketId}/messages`)).toBe(true);

  const creation = calls.find(call => call.method === "POST" && call.path === "/support/tickets");
  expect(creation).toBeDefined();
  expect(creation?.body).not.toHaveProperty("branchId");
  const reply = calls.find(call => call.method === "POST" && call.path === `/support/tickets/${ticketId}/messages`);
  expect(reply?.body).toMatchObject({ isInternal: false });
});
