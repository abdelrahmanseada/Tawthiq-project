import type { EmployeeListQuery } from "@/lib/validation/schemas";

export type EmployeeSort = "created_at" | "full_name" | "employee_code" | "status";

const employeeCodeCollator = new Intl.Collator("en", { numeric: true });

/** Compares codes naturally so 2 comes before 10 (Postgres text order does not). */
export function compareEmployeeCodes(a: string, b: string): number {
  return employeeCodeCollator.compare(a, b);
}

/** Builds an employees URL, keeping filters and sort while omitting default values. */
export function employeeListHref(query: EmployeeListQuery, overrides: Partial<Record<keyof EmployeeListQuery, string>> = {}): string {
  const values: Record<string, string | number> = { ...query, ...overrides };
  const params = new URLSearchParams();
  for (const key of ["q", "ids", "status", "department"] as const) {
    const value = values[key];
    if (typeof value === "string" && value) params.set(key, value);
  }
  if (values.deleted === "1") params.set("deleted", "1");
  if (values.photo === "missing") params.set("photo", "missing");
  if (values.per_page !== "20") params.set("per_page", String(values.per_page));
  if (values.sort !== "employee_code") params.set("sort", String(values.sort));
  if (values.dir !== "asc") params.set("dir", String(values.dir));
  const search = params.toString();
  return search ? `/employees?${search}` : "/employees";
}

function employeeResultHref(returnTo: string, key: "updated" | "removed", count: number): string {
  const base = returnTo === "/employees" || returnTo.startsWith("/employees?") ? returnTo : "/employees";
  const params = new URLSearchParams(base.includes("?") ? base.slice(base.indexOf("?") + 1) : "");
  params.set(key, String(count));
  return `/employees?${params.toString()}`;
}

/** Appends the bulk-update count, ignoring any redirect target outside the employees list. */
export function employeeUpdatedHref(returnTo: string, updated: number): string {
  return employeeResultHref(returnTo, "updated", updated);
}

/** Appends the bulk-delete count, ignoring any redirect target outside the employees list. */
export function employeeDeletedHref(returnTo: string, removed: number): string {
  return employeeResultHref(returnTo, "removed", removed);
}

/** Clicking the active column reverses direction; a new column starts ascending (dates newest first). */
export function employeeSortHref(query: EmployeeListQuery, field: EmployeeSort): string {
  const active = query.sort === field;
  const dir = active ? (query.dir === "asc" ? "desc" : "asc") : field === "created_at" ? "desc" : "asc";
  return employeeListHref(query, { sort: field, dir });
}
