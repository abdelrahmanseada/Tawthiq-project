import { describe, expect, it } from "vitest";
import {
  PASSWORD_RESET_TTL_MS,
  generatePasswordResetToken,
  hashPasswordResetToken,
  isPasswordResetTokenFormat,
  tokenStateFromRecord,
} from "@/lib/auth/password-reset";
import { forgotPasswordSchema, resetPasswordSchema } from "@/lib/validation/schemas";

describe("password reset tokens", () => {
  it("generates an unguessable base64url token and stores only its hash", () => {
    const token = generatePasswordResetToken();
    expect(token).toHaveLength(43);
    expect(isPasswordResetTokenFormat(token)).toBe(true);
    expect(generatePasswordResetToken()).not.toBe(token);

    const hash = hashPasswordResetToken(token);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain(token);
    expect(hashPasswordResetToken(token)).toBe(hash);
  });

  it("rejects malformed tokens before hitting the database", () => {
    expect(isPasswordResetTokenFormat("")).toBe(false);
    expect(isPasswordResetTokenFormat("short")).toBe(false);
    expect(isPasswordResetTokenFormat("!".repeat(43))).toBe(false);
    expect(isPasswordResetTokenFormat("A".repeat(44))).toBe(false);
  });

  it("classifies validity from the stored record", () => {
    const now = new Date("2026-12-12T12:00:00.000Z");
    expect(tokenStateFromRecord(null, now)).toBe("invalid");
    expect(
      tokenStateFromRecord({ expires_at: new Date(now.getTime() + 1), used_at: null }, now),
    ).toBe("valid");
    expect(
      tokenStateFromRecord({ expires_at: new Date(now.getTime() + 1), used_at: now }, now),
    ).toBe("used");
    expect(
      tokenStateFromRecord({ expires_at: now, used_at: null }, now),
    ).toBe("expired");
    expect(PASSWORD_RESET_TTL_MS).toBe(30 * 60 * 1000);
  });
});

describe("password reset validation", () => {
  it("accepts a normal email and rejects a malformed one", () => {
    expect(forgotPasswordSchema.safeParse({ email: "Owner@Bremer.Example" }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });

  it("requires a matching, policy-compliant password", () => {
    const token = "A".repeat(43);
    expect(
      resetPasswordSchema.safeParse({
        token,
        new_password: "correct horse battery 9",
        confirm_password: "correct horse battery 9",
      }).success,
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({
        token,
        new_password: "short1",
        confirm_password: "short1",
      }).success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        token,
        new_password: "correct horse battery 9",
        confirm_password: "different horse 9",
      }).success,
    ).toBe(false);
  });
});
