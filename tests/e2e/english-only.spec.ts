import { expect, test } from "@playwright/test";
import { ensureE2eAdmin, ensureE2eVerificationCard, loginAsAdmin, prisma, type E2eAdmin } from "./helpers";

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/u;
let admin: E2eAdmin;

test.beforeAll(async () => {
  admin = await ensureE2eAdmin();
});

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("company pages contain no Arabic text", async ({ page }) => {
  await loginAsAdmin(page, admin);
  for (const path of ["/dashboard", "/employees", "/cards", "/imports", "/logs/scans", "/logs/audit", "/analytics", "/settings", "/admins", "/status", "/account", "/onboarding"]) {
    await page.goto(path);
    const body = await page.locator("body").innerText();
    expect(body, `${path} contains Arabic`).not.toMatch(ARABIC);
    expect(await page.locator("html").getAttribute("lang")).toBe("en");
    expect(await page.locator("html").getAttribute("dir")).toBe("ltr");
  }
});

test("verify states are English and unknown tokens use card company branding", async ({ page }) => {
  const { cardId, token } = await ensureE2eVerificationCard();
  try {
    await page.goto(`/v/${token}`);
    const validBody = await page.locator("body").innerText();
    expect(validBody).not.toMatch(ARABIC);
    expect(validBody).toContain("Bremer");
    expect(validBody).toContain("© 2026 Bremer");

    await page.goto(`/v/${"B".repeat(32)}`);
    const invalidBody = await page.locator("body").innerText();
    expect(invalidBody).not.toMatch(ARABIC);
    expect(invalidBody).toContain("Bremer");
  } finally {
    await prisma.card.delete({ where: { id: cardId } });
  }
});
