import { describe, expect, it } from "vitest";
import { securityEmail } from "@/lib/email/notifications";

describe("security notice e-mails", () => {
  it("addresses the administrator and explains each event", () => {
    const locked = securityEmail("account_locked", "Dana");
    expect(locked.heading).toBe("Your account was locked");
    expect(locked.paragraphs?.[0]).toBe("Hello Dana,");
    expect(locked.paragraphs?.join(" ")).toMatch(/15 minutes/);

    const reset = securityEmail("two_factor_reset", "Dana");
    expect(reset.heading).toBe("Two-factor authentication was reset");
    expect(reset.paragraphs?.join(" ")).toMatch(/Sign in and set it up again/);
  });

  it.each(["password_changed", "two_factor_enabled"] as const)("has content for %s", (event) => {
    const content = securityEmail(event, "Dana");
    expect(content.heading.length).toBeGreaterThan(0);
    expect(content.paragraphs?.length).toBeGreaterThan(0);
    expect(content.footer).toMatch(/automated security notice/);
  });
});
