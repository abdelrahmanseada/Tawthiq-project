"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireActionPermission } from "@/lib/auth/session";
import {
  bulkEmployeeIdsSchema,
  bulkEmployeeStatusSchema,
  employeeSelectionQuerySchema,
  formValue,
  type EmployeeSelectionQuery,
} from "@/lib/validation/schemas";
import { writeAuditLog } from "@/lib/audit";
import { getClientIp } from "@/lib/http";
import { BULK_EMPLOYEE_LIMIT } from "@/lib/config";
import { employeeDeletedHref, employeeUpdatedHref } from "@/lib/employee-list";
import { listEmployeeIds } from "@/lib/services/employees";

export async function bulkSetEmployeeStatusAction(formData: FormData): Promise<void> {
  const admin = await requireActionPermission("employees.write");
  const status = bulkEmployeeStatusSchema.safeParse(formValue(formData, "status"));
  const parsed = bulkEmployeeIdsSchema.safeParse({ ids: formData.getAll("ids") });
  if (!status.success || !parsed.success) return;

  const result = await prisma.employee.updateMany({
    where: { id: { in: parsed.data.ids }, company_id: admin.companyId, deleted_at: null },
    data: { status: status.data },
  });

  await writeAuditLog({
    adminId: admin.id,
    action: "employee.status_changed",
    entity: "Employee",
    metadata: { count: result.count, to: status.data, bulk: true },
    ip: getClientIp(await headers()),
  });
  revalidatePath("/employees");
  redirect(employeeUpdatedHref(formValue(formData, "returnTo"), result.count));
}

export async function bulkDeleteEmployeesAction(formData: FormData): Promise<void> {
  const admin = await requireActionPermission("employees.write");
  const parsed = bulkEmployeeIdsSchema.safeParse({ ids: formData.getAll("ids") });
  if (!parsed.success) return;

  const result = await prisma.employee.updateMany({
    where: { id: { in: parsed.data.ids }, company_id: admin.companyId, deleted_at: null },
    data: { deleted_at: new Date() },
  });

  await writeAuditLog({
    adminId: admin.id,
    action: "employee.deleted",
    entity: "Employee",
    metadata: { count: result.count, bulk: true },
    ip: getClientIp(await headers()),
  });
  revalidatePath("/employees");
  redirect(employeeDeletedHref(formValue(formData, "returnTo"), result.count));
}

export async function selectMatchingEmployeeIdsAction(
  query: EmployeeSelectionQuery,
): Promise<{ ids: string[]; total: number }> {
  const admin = await requireActionPermission("employees.write");
  const parsed = employeeSelectionQuerySchema.safeParse(query);
  if (!parsed.success) return { ids: [], total: 0 };
  return listEmployeeIds(admin.companyId, parsed.data, BULK_EMPLOYEE_LIMIT);
}
