import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  bulkEmployeeIdsSchema,
  bulkEmployeeStatusSchema,
  employeeListQuerySchema,
  employeeSelectionQuerySchema,
} from "@/lib/validation/schemas";
import { BULK_EMPLOYEE_LIMIT } from "@/lib/config";

describe("employee list page size", () => {
  it("defaults to 20 and accepts the offered sizes", () => {
    expect(employeeListQuerySchema.parse({}).per_page).toBe("20");
    expect(employeeListQuerySchema.parse({ per_page: "50" }).per_page).toBe("50");
    expect(employeeListQuerySchema.parse({ per_page: "100" }).per_page).toBe("100");
    expect(employeeListQuerySchema.parse({ per_page: "all" }).per_page).toBe("all");
  });

  it("rejects sizes the UI does not offer", () => {
    expect(employeeListQuerySchema.safeParse({ per_page: "30" }).success).toBe(false);
  });
});

describe("bulk employee actions", () => {
  it("allows activating back as well as suspend and terminate", () => {
    expect(bulkEmployeeStatusSchema.safeParse("ACTIVE").success).toBe(true);
    expect(bulkEmployeeStatusSchema.safeParse("SUSPENDED").success).toBe(true);
    expect(bulkEmployeeStatusSchema.safeParse("TERMINATED").success).toBe(true);
    expect(bulkEmployeeStatusSchema.safeParse(null).success).toBe(false);
  });

  it("caps one bulk action at the configured limit", () => {
    const ids = Array.from({ length: BULK_EMPLOYEE_LIMIT + 1 }, () => randomUUID());
    expect(bulkEmployeeIdsSchema.safeParse({ ids: ids.slice(0, BULK_EMPLOYEE_LIMIT) }).success).toBe(true);
    expect(bulkEmployeeIdsSchema.safeParse({ ids }).success).toBe(false);
  });

  it("keeps the list filters used to select all matching rows", () => {
    expect(employeeSelectionQuerySchema.parse({ q: "Kory", status: "ACTIVE", department: "Administration" })).toEqual({
      q: "Kory",
      ids: "",
      status: "ACTIVE",
      department: "Administration",
      deleted: "0",
      photo: "all",
    });
  });
});
