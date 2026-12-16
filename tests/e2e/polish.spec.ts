import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { confirmInApp, ensureE2eAdmin, loginAsAdmin, prisma } from "./helpers";

test("login password can be revealed without losing focus", async ({ page }) => {
  await page.goto("/login");
  const field = page.getByLabel("Password", { exact: true });
  await expect(field).toHaveAttribute("type", "password");
  await field.focus();
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(field).toHaveAttribute("type", "text");
  await expect(page.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");
  await expect(field).toBeFocused();
});

test("sidebar remembers its collapsed state across reloads", async ({ page }) => {
  const admin = await ensureE2eAdmin();
  await loginAsAdmin(page, admin);
  await page.getByRole("button", { name: "Collapse menu" }).click();
  const expand = page.getByRole("button", { name: "Expand menu" });
  await expect(expand).toHaveAttribute("aria-expanded", "false");
  await page.reload();
  await expect(expand).toHaveAttribute("aria-expanded", "false");
});

test("employee list sorts by column and reports bulk status updates", async ({ page }) => {
  const admin = await ensureE2eAdmin();
  await loginAsAdmin(page, admin);
  const company = await prisma.company.findUniqueOrThrow({ where: { slug: "bremer" } });
  const suffix = randomUUID().slice(0, 8);
  const first = `Aardvark ${suffix}`;
  const second = `Zebra ${suffix}`;
  const codes = [`E2E-SORT-A-${suffix}`, `E2E-SORT-Z-${suffix}`];
  await prisma.employee.createMany({
    data: [
      { company_id: company.id, employee_code: codes[0], full_name: first, department: "QA" },
      { company_id: company.id, employee_code: codes[1], full_name: second, department: "QA" },
    ],
  });

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/employees?q=${suffix}`);
    await expect(page.locator("table")).toBeHidden();
    await expect(page.getByRole("link", { name: first })).toBeVisible();

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/employees?q=${suffix}&sort=full_name&dir=asc`);
    const rows = page.locator("tbody tr");
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText(first);
    await expect(page.getByRole("columnheader").filter({ hasText: "Full name" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );

    await page.getByRole("link", { name: "Sort by Full name" }).click();
    await expect(page).toHaveURL(/sort=full_name/);
    await expect(page).toHaveURL(/dir=desc/);
    await expect(page).not.toHaveURL(/dir=asc/);
    await expect(rows.first()).toContainText(second);

    await page.getByLabel("Select all").check();
    await page.getByRole("button", { name: "Suspend selected" }).click();
    await confirmInApp(page);
    await expect(page.getByText("2 employees updated.")).toBeVisible();
    await expect(rows.first()).toContainText("Suspended");
    await expect(rows.nth(1)).toContainText("Suspended");
  } finally {
    await prisma.employee.deleteMany({ where: { employee_code: { in: codes } } });
  }
});

test("employee code search is exact and selection survives a new search", async ({ page }) => {
  const admin = await ensureE2eAdmin();
  await loginAsAdmin(page, admin);
  const company = await prisma.company.findUniqueOrThrow({ where: { slug: "bremer" } });
  const suffix = randomUUID().slice(0, 8);
  const code = `E2E-EXACT-${suffix}`;
  const otherCode = `${code}-2`;
  await prisma.employee.createMany({
    data: [
      { company_id: company.id, employee_code: code, full_name: `Exact Match ${suffix}` },
      { company_id: company.id, employee_code: otherCode, full_name: `Longer Code ${suffix}` },
    ],
  });

  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/employees?q=${code}`);
    const rows = page.locator("tbody tr");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(code);
    await expect(rows.first()).not.toContainText(otherCode);

    await page.getByLabel("Select all").check();
    await expect(page.getByText("1 selected", { exact: true })).toBeVisible();

    await page.locator("#q").fill(otherCode);
    await expect(page).toHaveURL(new RegExp(`q=${otherCode}`));
    await expect(rows).toHaveCount(1);
    await expect(page.getByText("1 selected", { exact: true })).toBeVisible();

    await page.getByLabel("Select all").check();
    await expect(page.getByText("2 selected", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "View selected" }).click();
    await expect(page).toHaveURL(/ids=/);
    await expect(rows).toHaveCount(2);
    await expect(page.getByText("2 selected", { exact: true })).toBeVisible();
  } finally {
    await prisma.employee.deleteMany({ where: { employee_code: { in: [code, otherCode] } } });
  }
});

test("account breadcrumbs, roles, sessions and user menu follow the real route", async ({ page }) => {
  const admin = await ensureE2eAdmin();
  await loginAsAdmin(page, admin);
  const record = await prisma.adminUser.findUniqueOrThrow({ where: { email: admin.email } });
  await prisma.userSession.create({
    data: {
      admin_id: record.id,
      jti: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
      ip_hash: "d".repeat(64),
      user_agent: "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0",
      expires_at: new Date(Date.now() + 86_400_000),
      last_seen_at: new Date(),
    },
  });
  await page.goto("/account");

  const breadcrumb = page.locator('nav[aria-label="Breadcrumb"]');
  await expect(breadcrumb).toContainText("Dashboard");
  await expect(breadcrumb).toContainText("My account");
  await expect(breadcrumb).not.toContainText("Employees");

  await expect(page.getByText("Owner", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Current session").first()).toBeVisible();
  await expect(page.getByText("IP hash")).toHaveCount(0);
  await expect(page.getByText("Device", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Revoke" }).first()).toBeVisible();

  const trigger = page.getByRole("button", { name: /Owner/ }).first();
  await trigger.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});
