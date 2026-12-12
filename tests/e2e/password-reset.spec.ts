import { createHash, randomBytes } from "node:crypto";
import { hash as argonHash } from "@node-rs/argon2";
import { expect, test } from "@playwright/test";
import { ensureE2eAdmin, prisma, uniqueSuffix } from "./helpers";

let email = "";
let adminId = "";

test.beforeAll(async () => {
  await ensureE2eAdmin();
  const company = await prisma.company.findUniqueOrThrow({ where: { slug: "bremer" } });
  const suffix = uniqueSuffix();
  email = `e2e-temp-reset-${suffix}@example.com`;
  const admin = await prisma.adminUser.create({
    data: {
      company_id: company.id,
      name: "Reset E2E",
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
  adminId = admin.id;
});

test.afterAll(async () => {
  if (adminId) {
    await prisma.auditLog.deleteMany({ where: { admin_id: adminId } });
    await prisma.userSession.deleteMany({ where: { admin_id: adminId } });
    await prisma.passwordResetToken.deleteMany({ where: { admin_id: adminId } });
    await prisma.adminUser.deleteMany({ where: { id: adminId } });
  }
  await prisma.$disconnect();
});

test("an invalid reset link is rejected", async ({ page }) => {
  await page.goto("/reset-password/not-a-real-token");
  await expect(page.getByRole("heading", { name: "This reset link is not valid" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Request a new link" })).toBeVisible();
});

test("a valid reset link sets a new password once and signs in", async ({ page }) => {
  const token = randomBytes(32).toString("base64url");
  await prisma.passwordResetToken.create({
    data: {
      admin_id: adminId,
      token_hash: createHash("sha256").update(token, "utf8").digest("hex"),
      expires_at: new Date(Date.now() + 30 * 60 * 1000),
    },
  });

  await page.goto(`/reset-password/${token}`);
  await page.fill('input[name="new_password"]', "Changed!Password2026");
  await page.fill('input[name="confirm_password"]', "Changed!Password2026");
  await page.locator('main form button[type="submit"]').click();
  await page.waitForURL(/\/login\?reset=1/);
  await expect(page.getByText(/Your password has been reset/)).toBeVisible();

  await page.goto("/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', "Changed!Password2026");
  await page.locator('main form button[type="submit"]').click();
  await page.waitForURL(/\/dashboard/);

  await page.goto(`/reset-password/${token}`);
  await expect(page.getByRole("heading", { name: "This reset link is not valid" })).toBeVisible();
});
