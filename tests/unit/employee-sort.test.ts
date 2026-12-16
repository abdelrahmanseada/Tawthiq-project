import { describe, expect, it } from "vitest";
import {
  compareEmployeeCodes,
  employeeDeletedHref,
  employeeListHref,
  employeeSortHref,
  employeeUpdatedHref,
} from "@/lib/employee-list";
import { employeeListQuerySchema } from "@/lib/validation/schemas";

const defaults = employeeListQuerySchema.parse({});

describe("employee list sort links", () => {
  it("keeps the default list URL clean and sorts by code ascending", () => {
    expect(defaults.sort).toBe("employee_code");
    expect(defaults.dir).toBe("asc");
    expect(employeeListHref(defaults)).toBe("/employees");
  });

  it("starts a new column ascending except dates", () => {
    expect(employeeSortHref(defaults, "full_name")).toBe("/employees?sort=full_name");
    expect(employeeSortHref(defaults, "created_at")).toBe("/employees?sort=created_at&dir=desc");
  });

  it("reverses the active column", () => {
    const query = employeeListQuerySchema.parse({ sort: "status", dir: "asc" });
    expect(employeeSortHref(query, "status")).toBe("/employees?sort=status&dir=desc");
    expect(employeeSortHref(query, "full_name")).toBe("/employees?sort=full_name");
    expect(employeeSortHref(defaults, "employee_code")).toBe("/employees?dir=desc");
  });

  it("preserves filters, page size and sort", () => {
    const query = employeeListQuerySchema.parse({
      q: "dana",
      status: "ACTIVE",
      department: "Finance",
      deleted: "1",
      photo: "missing",
      per_page: "all",
      sort: "status",
      dir: "desc",
    });
    expect(employeeListHref(query, { page: "3" })).toBe(
      "/employees?q=dana&status=ACTIVE&department=Finance&deleted=1&photo=missing&per_page=all&sort=status&dir=desc",
    );
  });

  it("sorts employee codes naturally", () => {
    expect(["10", "2", "1"].sort(compareEmployeeCodes)).toEqual(["1", "2", "10"]);
    expect(["EMP-10", "EMP-2", "EMP-1"].sort(compareEmployeeCodes)).toEqual(["EMP-1", "EMP-2", "EMP-10"]);
  });

  it("appends the bulk-delete count", () => {
    expect(employeeDeletedHref("/employees?per_page=all", 3)).toBe("/employees?per_page=all&removed=3");
    expect(employeeDeletedHref("https://evil.example", 1)).toBe("/employees?removed=1");
  });

  it("keeps selected ids in list links", () => {
    const query = employeeListQuerySchema.parse({ ids: "a,b" });
    expect(employeeListHref(query)).toBe("/employees?ids=a%2Cb");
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
    const query = employeeListQuerySchema.parse({ q: "dana", status: "ACTIVE", sort: "created_at", dir: "desc" });
    expect(employeeListHref(query, { q: "", status: "", sort: "employee_code", dir: "asc" })).toBe("/employees");
  });
});
