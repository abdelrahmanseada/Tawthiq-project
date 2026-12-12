import { describe, expect, it } from "vitest";
import { escapeHtml, renderEmail } from "@/lib/email/templates";

describe("email templates", () => {
  it("escapes HTML in all user-visible values", () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
    );
    const email = renderEmail({
      heading: "<b>Heading</b>",
      paragraphs: ["a & b"],
      action: { url: "https://example.com/?a=1&b=2", label: "<Click>" },
    });
    expect(email.html).not.toContain("<b>Heading</b>");
    expect(email.html).toContain("&lt;b&gt;Heading&lt;/b&gt;");
    expect(email.html).toContain("a &amp; b");
    expect(email.html).toContain("&lt;Click&gt;");
  });

  it("renders plain text with the Bremer brand and links", () => {
    const email = renderEmail({
      heading: "Reset your password",
      paragraphs: ["Use the link below for 30 minutes."],
      action: { url: "https://example.com/reset/abc", label: "Reset password" },
    });
    expect(email.subject).toBe("Reset your password");
    expect(email.text).toContain("Bremer");
    expect(email.text).toContain("Reset password: https://example.com/reset/abc");
    expect(email.html).toContain("https://example.com/reset/abc");
  });
});
