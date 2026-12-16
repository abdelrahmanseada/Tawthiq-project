"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { employeeListHref } from "@/lib/employee-list";
import type { EmployeeListQuery } from "@/lib/validation/schemas";

/** Live employee filters: typing searches after a short pause, selects apply immediately. */
export function EmployeeFilters({
  query,
  departments,
}: {
  query: EmployeeListQuery;
  departments: string[];
}) {
  const t = useTranslations("employees");
  const tc = useTranslations("common");
  const router = useRouter();
  const [q, setQ] = useState(query.q);
  const [status, setStatus] = useState<EmployeeListQuery["status"]>(query.status);
  const [department, setDepartment] = useState(query.department);
  const pushed = useRef<string | null>(null);

  const target = (
    next: {
      q?: string;
      status?: EmployeeListQuery["status"];
      department?: string;
      sort?: EmployeeListQuery["sort"];
      dir?: EmployeeListQuery["dir"];
    } = {},
  ) =>
    employeeListHref(query, {
      q: (next.q ?? q).trim(),
      status: next.status ?? status,
      department: next.department ?? department,
      sort: next.sort ?? query.sort,
      dir: next.dir ?? query.dir,
      ids: "",
    });

  const push = (url: string) => {
    pushed.current = url;
    router.replace(url, { scroll: false });
  };

  useEffect(() => {
    setQ((current) => (current.trim() === query.q ? current : query.q));
    setStatus(query.status);
    setDepartment(query.department);
  }, [query.q, query.status, query.department]);

  useEffect(() => {
    if (q.trim() === query.q && status === query.status && department === query.department) return;
    const url = target();
    const id = setTimeout(() => {
      if (pushed.current !== url) push(url);
    }, 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status, department, query]);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        push(target());
      }}
      className="grid gap-3 md:grid-cols-12"
    >
      <div className="md:col-span-4">
        <label className="label" htmlFor="q">
          {tc("search")}
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <input
            id="q"
            name="q"
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className="input ps-9"
          />
        </div>
      </div>
      <div className="md:col-span-2">
        <label className="label" htmlFor="status-filter">
          {t("filterStatus")}
        </label>
        <select
          id="status-filter"
          name="status"
          value={status}
          onChange={(event) => {
            const value = event.target.value as EmployeeListQuery["status"];
            setStatus(value);
            push(target({ status: value }));
          }}
          className="input"
        >
          <option value="">{t("allStatuses")}</option>
          <option value="ACTIVE">{tc("active")}</option>
          <option value="SUSPENDED">{t("suspend")}</option>
          <option value="TERMINATED">{t("terminate")}</option>
        </select>
      </div>
      <div className="md:col-span-2">
        <label className="label" htmlFor="department-filter">
          {t("filterDepartment")}
        </label>
        <select
          id="department-filter"
          name="department"
          value={department}
          onChange={(event) => {
            setDepartment(event.target.value);
            push(target({ department: event.target.value }));
          }}
          className="input"
        >
          <option value="">{t("allDepartments")}</option>
          {departments.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>
      <div className="md:col-span-2">
        <label className="label" htmlFor="sort-filter">
          {t("sortBy")}
        </label>
        <select
          id="sort-filter"
          name="sort"
          value={query.sort}
          onChange={(event) => {
            const field = event.target.value as EmployeeListQuery["sort"];
            push(target({ sort: field, dir: field === "created_at" ? "desc" : "asc" }));
          }}
          className="input"
        >
          <option value="employee_code">{t("sortCode")}</option>
          <option value="full_name">{t("sortName")}</option>
          <option value="status">{t("sortStatus")}</option>
          <option value="created_at">{t("sortCreated")}</option>
        </select>
      </div>
      <div className="flex items-end md:col-span-2">
        <button
          type="button"
          className="btn btn-secondary w-full"
          onClick={() => {
            setQ("");
            setStatus("");
            setDepartment("");
            push(employeeListHref(query, { q: "", status: "", department: "", ids: "", deleted: "0" }));
          }}
        >
          {tc("reset")}
        </button>
      </div>
    </form>
  );
}
