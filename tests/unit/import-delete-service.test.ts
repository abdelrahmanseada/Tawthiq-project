import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "@/lib/auth/rbac";
import { hasAuditAction } from "@/lib/services/export";
import { deleteImportBatchSchema, deleteImportBatchesSchema } from "@/lib/validation/schemas";

const { mockFindMany, mockDeleteMany, mockTransaction, mockRemoveStorageFile, mockWriteAuditLog } = vi.hoisted(() => ({
  mockFindMany: vi.fn(),
  mockDeleteMany: vi.fn(),
  mockTransaction: vi.fn(),
  mockRemoveStorageFile: vi.fn(),
  mockWriteAuditLog: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    $transaction: mockTransaction,
  },
}));

vi.mock("@/lib/storage", async () => {
  const actual = await vi.importActual<typeof import("@/lib/storage")>("@/lib/storage");
  return {
    ...actual,
    removeStorageFile: mockRemoveStorageFile,
  };
});

vi.mock("@/lib/audit", () => ({
  writeAuditLog: mockWriteAuditLog,
}));

describe("import batch deletion validation & audit", () => {
  it("validates single and bulk delete schemas", () => {
    const validId = "11111111-1111-4111-8111-111111111111";
    expect(deleteImportBatchSchema.safeParse({ id: validId }).success).toBe(true);
    expect(deleteImportBatchSchema.safeParse({ id: "not-a-uuid" }).success).toBe(false);

    expect(deleteImportBatchesSchema.safeParse({ ids: [validId] }).success).toBe(true);
    expect(deleteImportBatchesSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(deleteImportBatchesSchema.safeParse({ ids: ["bad"] }).success).toBe(false);
  });

  it("registers import.deleted as a known audit action", () => {
    expect(hasAuditAction("import.deleted")).toBe(true);
  });
});

describe("deleteImportBatch & deleteImportBatches service", () => {
  const companyId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const adminActor = {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    companyId,
    role: "ADMIN" as const,
    ip: "127.0.0.1",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback({
        importBatch: {
          findMany: mockFindMany,
          deleteMany: mockDeleteMany,
        },
      }),
    );
    mockDeleteMany.mockResolvedValue({ count: 0 });
    mockRemoveStorageFile.mockResolvedValue(undefined);
    mockWriteAuditLog.mockResolvedValue(undefined);
  });

  it("rejects VIEWER role with ForbiddenError", async () => {
    const { deleteImportBatch, deleteImportBatches } = await import("@/lib/services/imports");
    const viewer = { ...adminActor, role: "VIEWER" as const };

    await expect(deleteImportBatch("11111111-1111-4111-8111-111111111111", viewer)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(deleteImportBatches(["11111111-1111-4111-8111-111111111111"], viewer)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("deletes batches regardless of age or status with storage & audit cleanup", async () => {
    const { deleteImportBatches } = await import("@/lib/services/imports");

    const recentDoneId = "11111111-1111-4111-8111-111111111111";
    const oldDoneId = "22222222-2222-4222-8222-222222222222";
    const pendingId = "33333333-3333-4333-8333-333333333333";
    const missingId = "44444444-4444-4444-8444-444444444444";

    mockFindMany.mockResolvedValue([
      {
        id: recentDoneId,
        company_id: companyId,
        filename: "recent.xlsx",
        status: "DONE",
        total_rows: 10,
        error_report_path: null,
      },
      {
        id: oldDoneId,
        company_id: companyId,
        filename: "old.xlsx",
        status: "DONE",
        total_rows: 25,
        error_report_path: `reports/${companyId}/${oldDoneId}.xlsx`,
      },
      {
        id: pendingId,
        company_id: companyId,
        filename: "pending.xlsx",
        status: "PENDING",
        total_rows: 5,
        error_report_path: null,
      },
    ]);

    // Simulate one storage removal throwing (already missing) — should be ignored.
    mockRemoveStorageFile.mockRejectedValueOnce(new Error("ENOENT"));

    const result = await deleteImportBatches(
      [recentDoneId, oldDoneId, pendingId, missingId, oldDoneId],
      adminActor,
    );

    expect(result).toEqual({
      deleted: 3,
      skippedNotFound: 1,
    });

    expect(mockDeleteMany).toHaveBeenCalledTimes(1);
    expect(mockDeleteMany).toHaveBeenCalledWith({
      where: {
        id: { in: [recentDoneId, oldDoneId, pendingId] },
        company_id: companyId,
      },
    });

    // Removes preview.json.enc for all 3, plus error_report_path for oldDoneId
    expect(mockRemoveStorageFile).toHaveBeenCalledTimes(4);
    expect(mockRemoveStorageFile).toHaveBeenCalledWith(`imports/${companyId}/${recentDoneId}/preview.json.enc`);
    expect(mockRemoveStorageFile).toHaveBeenCalledWith(`imports/${companyId}/${oldDoneId}/preview.json.enc`);
    expect(mockRemoveStorageFile).toHaveBeenCalledWith(`reports/${companyId}/${oldDoneId}.xlsx`);
    expect(mockRemoveStorageFile).toHaveBeenCalledWith(`imports/${companyId}/${pendingId}/preview.json.enc`);

    // Writes one AuditLog entry per deleted batch
    expect(mockWriteAuditLog).toHaveBeenCalledTimes(3);
    expect(mockWriteAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        adminId: adminActor.id,
        companyId,
        action: "import.deleted",
        entity: "ImportBatch",
        entityId: recentDoneId,
        ip: "127.0.0.1",
        metadata: expect.objectContaining({
          filename: "recent.xlsx",
          status: "DONE",
          total_rows: 10,
        }),
      }),
    );
  });

  it("handles deleteImportBatch for a single batch", async () => {
    const { deleteImportBatch } = await import("@/lib/services/imports");
    const recentId = "55555555-5555-4555-8555-555555555555";

    mockFindMany.mockResolvedValue([
      {
        id: recentId,
        company_id: companyId,
        filename: "recent-single.xlsx",
        status: "DONE",
        total_rows: 12,
        error_report_path: null,
      },
    ]);

    const result = await deleteImportBatch(recentId, adminActor);

    expect(result).toEqual({
      deleted: 1,
      skippedNotFound: 0,
    });
    expect(mockDeleteMany).toHaveBeenCalledTimes(1);
    expect(mockRemoveStorageFile).toHaveBeenCalledTimes(1);
    expect(mockWriteAuditLog).toHaveBeenCalledTimes(1);
  });
});
