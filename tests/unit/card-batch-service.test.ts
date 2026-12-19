import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildCardsPdf, MAX_BATCH_PDF_CARDS, type CardOperationError } from "@/lib/services/cards";
import { encryptCardToken } from "@/lib/security/crypto";
import type { RenderCardInput } from "@/lib/pdf/card";

const { mockEmployeeFindMany, mockCardFindFirst, mockRenderCardsPdf, mockAudit } = vi.hoisted(() => ({
  mockEmployeeFindMany: vi.fn(),
  mockCardFindFirst: vi.fn(),
  mockRenderCardsPdf: vi.fn(),
  mockAudit: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    employee: { findMany: mockEmployeeFindMany },
    card: { findFirst: mockCardFindFirst },
  },
}));

vi.mock("@/lib/audit", () => ({ writeAuditLog: mockAudit }));

vi.mock("@/lib/pdf/card", async () => {
  const actual = await vi.importActual<typeof import("@/lib/pdf/card")>("@/lib/pdf/card");
  return { ...actual, renderCardsPdf: mockRenderCardsPdf };
});

const COMPANY_ID = "11111111-1111-4111-8111-111111111111";
const ADMIN_ID = "22222222-2222-4222-8222-222222222222";
const EMPLOYEE_A_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const EMPLOYEE_B_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const expiresAt = new Date("2030-12-31T23:59:59.999Z");

const company = {
  id: COMPANY_ID,
  name: "Bremer",
  primary_color: "#0F766E",
  secondary_color: "#F59E0B",
  contact_phone: "+20 100 000 0000",
  contact_email: "hr@example.com",
  verify_base_url: "https://verify.example.com",
  website: "bremer.example",
  tagline: "Established 1989",
  show_verify_host_on_card: false,
  time_zone: "Africa/Cairo",
  status: "ACTIVE",
};

const employeeA = {
  id: EMPLOYEE_A_ID,
  employee_code: "A-001",
  full_name: "Employee A",
  job_title: "Technician",
  status: "ACTIVE",
  deleted_at: null,
  company,
};

const employeeB = {
  ...employeeA,
  id: EMPLOYEE_B_ID,
  employee_code: "B-002",
  full_name: "Employee B",
};

const cardA = {
  id: "card-a",
  employee_id: EMPLOYEE_A_ID,
  status: "ACTIVE",
  expires_at: expiresAt,
  token_enc: encryptCardToken("A".repeat(32)),
};

const cardB = {
  id: "card-b",
  employee_id: EMPLOYEE_B_ID,
  status: "ACTIVE",
  expires_at: expiresAt,
  token_enc: encryptCardToken("B".repeat(32)),
};

function expectCardError(error: unknown, code: string, status: number) {
  expect(error).toMatchObject({ code, status } satisfies Partial<CardOperationError>);
}

describe("buildCardsPdf", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRenderCardsPdf.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
  });

  it("rejects an employee ID from another company using a company-scoped lookup", async () => {
    mockEmployeeFindMany.mockResolvedValue([employeeA]);
    const error = await buildCardsPdf(
      COMPANY_ID,
      [EMPLOYEE_A_ID, EMPLOYEE_B_ID],
      ADMIN_ID,
      null,
      { side: "front" },
    ).catch((caught: unknown) => caught);
    expectCardError(error, "employee_not_found", 404);
    expect(mockEmployeeFindMany).toHaveBeenCalledWith({
      where: { id: { in: [EMPLOYEE_A_ID, EMPLOYEE_B_ID] }, company_id: COMPANY_ID, deleted_at: null },
      include: { company: true },
    });
    expect(mockRenderCardsPdf).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it("preserves selection order, passes the side to the batch renderer, and audits the download", async () => {
    mockEmployeeFindMany.mockResolvedValue([employeeB, employeeA]);
    mockCardFindFirst.mockImplementation(({ where }: { where: { employee_id?: string } }) =>
      Promise.resolve(where.employee_id === EMPLOYEE_A_ID ? cardA : cardB),
    );

    const result = await buildCardsPdf(
      COMPANY_ID,
      [EMPLOYEE_A_ID, EMPLOYEE_B_ID],
      ADMIN_ID,
      "127.0.0.1",
      { side: "back" },
    );

    expect(mockRenderCardsPdf).toHaveBeenCalledTimes(1);
    const inputs = mockRenderCardsPdf.mock.calls[0]?.[0] as RenderCardInput[];
    expect(inputs.map((input) => input.employee.employee_code)).toEqual(["A-001", "B-002"]);
    expect(inputs.map((input) => input.side)).toEqual(["back", "back"]);
    expect(result.count).toBe(2);
    expect(result.filename).toMatch(/^cards-back-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(mockAudit).toHaveBeenCalledWith({
      adminId: ADMIN_ID,
      action: "card.bulk_pdf_download",
      entity: "Company",
      entityId: COMPANY_ID,
      metadata: { employees: 2, cards: 2, mode: "cr80", side: "back" },
      ip: "127.0.0.1",
    });
  });

  it("blocks ineligible cards before rendering", async () => {
    mockEmployeeFindMany.mockResolvedValue([employeeA]);
    mockCardFindFirst.mockResolvedValue({ ...cardA, status: "REVOKED" });
    const error = await buildCardsPdf(COMPANY_ID, [EMPLOYEE_A_ID], ADMIN_ID, null).catch((caught: unknown) => caught);
    expectCardError(error, "card_revoked", 409);
    expect(mockRenderCardsPdf).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it("enforces the batch limit before querying employees", async () => {
    const ids = Array.from({ length: MAX_BATCH_PDF_CARDS + 1 }, (_, index) => `id-${index}`);
    const error = await buildCardsPdf(COMPANY_ID, ids, ADMIN_ID, null).catch((caught: unknown) => caught);
    expectCardError(error, "too_many", 422);
    expect(mockEmployeeFindMany).not.toHaveBeenCalled();
  });
});
