"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireActionPermission } from "@/lib/auth/session";
import { ApiError, getClientIp } from "@/lib/http";
import {
  deleteImportBatchSchema,
  deleteImportBatchesSchema,
  formValue,
  importConfirmSchema,
} from "@/lib/validation/schemas";
import {
  deleteImportBatch,
  deleteImportBatches,
  rollbackImportBatch,
  startImport,
} from "@/lib/services/imports";
import {
  IMPORT_CONFIRM_LIMIT,
  IMPORT_CONFIRM_WINDOW_SECONDS,
  checkRateLimit,
} from "@/lib/security/rate-limit";

export async function confirmImportAction(formData: FormData): Promise<void> {
  const admin = await requireActionPermission("imports.manage");
  const batchId = formValue(formData, "batch_id");
  const parsed = importConfirmSchema.safeParse({
    batch_id: batchId,
    strategy: formValue(formData, "strategy"),
  });
  if (!parsed.success) redirect(`/imports/${encodeURIComponent(batchId)}?error=validation`);

  const limit = await checkRateLimit({
    key: `import:confirm:${admin.id}`,
    limit: IMPORT_CONFIRM_LIMIT,
    windowSeconds: IMPORT_CONFIRM_WINDOW_SECONDS,
  });
  if (!limit.allowed) redirect(`/imports/${parsed.data.batch_id}?error=rate`);

  await startImport(parsed.data.batch_id, parsed.data.strategy, admin.id, getClientIp(await headers()));
  redirect(`/imports/${parsed.data.batch_id}`);
}

export async function rollbackImportAction(formData: FormData): Promise<void> {
  const admin = await requireActionPermission("imports.manage");
  const batchId = formValue(formData, "batch_id");
  if (!batchId) redirect("/imports");
  await rollbackImportBatch(batchId, admin.id, getClientIp(await headers()));
  redirect(`/imports/${batchId}`);
}

export interface DeleteImportActionResult {
  ok: boolean;
  deleted: number;
  skippedNotFound: number;
  error?: "unauthorized" | "forbidden" | "validation" | "unknown";
}

function emptyDeleteResult(error: DeleteImportActionResult["error"]): DeleteImportActionResult {
  return { ok: false, deleted: 0, skippedNotFound: 0, error };
}

export async function deleteImportBatchAction(
  input: { id: string } | FormData,
): Promise<DeleteImportActionResult> {
  let admin: Awaited<ReturnType<typeof requireActionPermission>>;
  try {
    admin = await requireActionPermission("imports.manage");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return emptyDeleteResult("unauthorized");
    return emptyDeleteResult("forbidden");
  }

  const raw = input instanceof FormData ? { id: formValue(input, "id") || formValue(input, "batch_id") } : input;
  const parsed = deleteImportBatchSchema.safeParse(raw);
  if (!parsed.success) return emptyDeleteResult("validation");

  try {
    const result = await deleteImportBatch(parsed.data.id, {
      id: admin.id,
      companyId: admin.companyId,
      role: admin.role,
      ip: getClientIp(await headers()),
    });
    revalidatePath("/imports");
    revalidatePath(`/imports/${parsed.data.id}`);
    revalidatePath("/dashboard");
    return { ok: true, ...result };
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return emptyDeleteResult("forbidden");
    return emptyDeleteResult("unknown");
  }
}

export async function deleteImportBatchesAction(
  input: { ids: string[] } | FormData,
): Promise<DeleteImportActionResult> {
  let admin: Awaited<ReturnType<typeof requireActionPermission>>;
  try {
    admin = await requireActionPermission("imports.manage");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return emptyDeleteResult("unauthorized");
    return emptyDeleteResult("forbidden");
  }

  const raw =
    input instanceof FormData
      ? { ids: input.getAll("ids").filter((value): value is string => typeof value === "string") }
      : input;
  const parsed = deleteImportBatchesSchema.safeParse(raw);
  if (!parsed.success) return emptyDeleteResult("validation");

  try {
    const result = await deleteImportBatches(parsed.data.ids, {
      id: admin.id,
      companyId: admin.companyId,
      role: admin.role,
      ip: getClientIp(await headers()),
    });
    revalidatePath("/imports");
    revalidatePath("/dashboard");
    return { ok: true, ...result };
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return emptyDeleteResult("forbidden");
    return emptyDeleteResult("unknown");
  }
}
