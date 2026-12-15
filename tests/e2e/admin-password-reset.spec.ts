import { hash as argonHash } from "@node-rs/argon2";
import { expect, test } from "@playwright/test";
import { ensureE2eAdmin, loginAsAdmin, prisma, uniqueSuffix } from "./helpers";

let targetId = "";

test.afterAll(async () => {
  if (!targetId) return;
  await prisma.auditLog.deleteMany({ where: { OR: [{ admin_id: targetId }, { entity_id: targetId }] } });
  await prisma.userSession.deleteMany({ where: { admin_id: targetId } });
  await prisma.adminUser.deleteMany({ where: { id: targetId } });
});

test("owner resets a password and the user must change it at next sign-in", async ({ page, context }) => {
  const owner = await ensureE2eAdmin();
  const company = await prisma.company.findUniqueOrThrow({ where: { slug: "bremer" } });
  const suffix = uniqueSuffix();
  const email = `e2e-reset-${suffix}@example.com`;
  const newPassword = "Changed!Password2026";
  const target = await prisma.adminUser.create({
    data: {
      company_id: company.id,
      name: "Reset Target E2E",
      email,
      password_hash: await argonHash("Initial!Password2026", {
        algorithm: 2,
        memoryCost: 19_456,
        timeCost: 2,
        parallelism: 1,
      }),
      role: "ADMIN",
      must_change_password: false,
      totp_enabled: false,
      is_active: true,
    },
  });
  targetId = target.id;

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await loginAsAdmin(page, owner);
  await page.goto("/admins");

  const row = page.locator("tbody tr", { hasText: email });
  await row.getByRole("button", { name: "Reset password" }).click();

  const dialog = page.getByRole("dialog", { name: "Reset password" });
  await expect(dialog.getByText("All of their sessions will be signed out immediately.")).toBeVisible();
  await dialog.getByRole("button", { name: "Reset password" }).click();

  await expect(dialog.getByText("Temporary password", { exact: true })).toBeVisible();
  const temporary = ((await dialog.locator("code").textContent()) ?? "").trim();
  expect(temporary).toHaveLength(16);
  await dialog.getByRole("button", { name: "Copy password" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(temporary);
  await expect(
    dialog.getByText("Give this to the user. They must change it at next sign-in. It will not be shown again."),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: /Bremer Owner/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/);

  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', temporary);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/change-password/);
  await expect(page).not.toHaveURL(/2fa/);
  await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();

  await page.fill('input[name="current_password"]', temporary);
  await page.fill('input[name="new_password"]', newPassword);
  await page.fill('input[name="confirm_password"]', newPassword);
  await page.locator('main form button[type="submit"]').first().click();
  await page.waitForURL(/\/dashboard/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const updated = await prisma.adminUser.findUniqueOrThrow({ where: { id: target.id } });
  expect(updated.must_change_password).toBe(false);
  expect(updated.failed_logins).toBe(0);
  expect(updated.locked_until).toBeNull();
  const audit = await prisma.auditLog.findFirstOrThrow({
    where: { action: "admin.password_reset", entity_id: target.id },
  });
  expect(JSON.stringify(audit.metadata)).not.toContain(temporary);
  expect(JSON.stringify(audit.metadata)).not.toContain(updated.password_hash);
});
