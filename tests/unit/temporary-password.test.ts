import { describe, expect, it } from "vitest";
import { checkPasswordPolicy, generateTemporaryPassword } from "@/lib/security/password";

describe("temporary administrator passwords", () => {
  it("generates unique 16-character passwords that satisfy the policy", () => {
    const generated = new Set<string>();
    for (let index = 0; index < 25; index += 1) {
      const password = generateTemporaryPassword();
      expect(password).toHaveLength(16);
      expect(checkPasswordPolicy(password)).toBeNull();
      generated.add(password);
    }
    expect(generated.size).toBe(25);
  });
});
