import { describe, expect, it } from "vitest";
import { formatDateTime, timeZoneCity } from "@/lib/format";

describe("timeZoneCity", () => {
  it("uses the city segment of an IANA zone", () => {
    expect(timeZoneCity("Africa/Cairo")).toBe("Cairo");
    expect(timeZoneCity("America/New_York")).toBe("New York");
    expect(timeZoneCity("UTC")).toBe("UTC");
  });
});

describe("server verification time", () => {
  it("renders a fixed Cairo date and time", () => {
    expect(formatDateTime(new Date("2026-12-12T21:36:00Z"), "en", "Africa/Cairo")).toBe(
      "12 Dec 2026, 23:36",
    );
  });
});
