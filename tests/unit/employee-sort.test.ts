import { describe, expect, it } from "vitest";
import { employeeListHref, employeeSortHref, employeeUpdatedHref } from "@/lib/employee-list";
import { employeeListQuerySchema } from "@/lib/validation/schemas";

const defaults = employeeListQuerySchema.parse({});

describe("employee list sort links", () => {
  it("keeps the default list URL clean", () => {
    expect(employeeListHref(defaults)).toBe("/employees");
  });

  it("starts a new column ascending except dates", () => {
    expect(employeeSortHref(defaults, "full_name")).toBe("/employees?sort=full_name&dir=asc");
    expect(employeeSortHref(defaults, "created_at")).toBe("/employees?dir=asc");
  });

  it("reverses the active column", () => {
    const query = employeeListQuerySchema.parse({ sort: "status", dir: "asc" });
    expect(employeeSortHref(query, "status")).toBe("/employees?sort=status");
    expect(employeeSortHref(query, "full_name")).toBe("/employees?sort=full_name&dir=asc");
  });

  it("preserves filters, page size and sort", () => {
    const query = employeeListQuerySchema.parse({
      q: "dana",
      status: "ACTIVE",
      department: "Finance",
      deleted: "1",
      photo: "missing",
      per_page: "50",
      sort: "employee_code",
      dir: "asc",
    });
    expect(employeeListHref(query, { page: "3" })).toBe(
      "/employees?q=dana&status=ACTIVE&department=Finance&deleted=1&photo=missing&per_page=50&sort=employee_code&dir=asc",
    );
  });

  it("appends the bulk result count and keeps list filters", () => {
    expect(employeeUpdatedHref("/employees?q=dana&sort=full_name&dir=asc", 3)).toBe(
      "/employees?q=dana&sort=full_name&dir=asc&updated=3",
    );
    expect(employeeUpdatedHref("/employees", 1)).toBe("/employees?updated=1");
  });

  it("falls back to the employees list for an untrusted redirect", () => {
    expect(employeeUpdatedHref("https://evil.example/employees", 2)).toBe("/employees?updated=2");
    expect(employeeUpdatedHref("/employees/123", 2)).toBe("/employees?updated=2");
  });

  it("drops cleared filters and resets to defaults", () => {
    const query = employeeListQuerySchema.parse({ q: "dana", status: "ACTIVE", sort: "full_name", dir: "asc" });
    expect(employeeListHref(query, { q: "", status: "", sort: "created_at", dir: "desc" })).toBe("/employees");
  });
});
