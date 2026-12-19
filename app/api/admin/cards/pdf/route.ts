import { requireActionPermission } from "@/lib/auth/session";
import { ApiError, assertSameOrigin, errorToResponse, getClientIp, jsonResponse } from "@/lib/http";
import { buildA4Sheet, buildCardsPdf, CardOperationError, MAX_BATCH_PDF_CARDS } from "@/lib/services/cards";
import type { CardPrintMode, CardSide } from "@/lib/pdf/card";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_A4_CARDS = 100;

function parseIds(values: FormDataEntryValue[]): string[] {
  const ids = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string") continue;
    for (const part of value.split(",")) {
      const id = part.trim();
      if (/^[0-9a-fA-F-]{36}$/.test(id)) ids.add(id);
    }
  }
  return [...ids];
}

function parseMode(value: FormDataEntryValue | null): CardPrintMode {
  return value === "print_shop" || value === "test" ? value : "cr80";
}

function parseSide(value: FormDataEntryValue | null): CardSide {
  return value === "front" || value === "back" ? value : "both";
}

function pdfResponse(pdf: Uint8Array, filename: string): Response {
  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** Batch card PDF in selection order, or A4 sheets (8 cards/page with crop marks). */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const admin = await requireActionPermission("cards.write");
    const formData = await request.formData();
    const ids = parseIds(formData.getAll("ids"));
    if (ids.length === 0) throw new ApiError(422, "NO_SELECTION", "Select at least one employee");

    const format = formData.get("format");
    const sideValue = formData.get("side");
    const isA4 = format === "a4" || (format === null && sideValue === null);

    if (!isA4) {
      if (ids.length > MAX_BATCH_PDF_CARDS) {
        throw new ApiError(422, "TOO_MANY", `At most ${MAX_BATCH_PDF_CARDS} cards can be generated at once`);
      }
      const { pdf, filename } = await buildCardsPdf(admin.companyId, ids, admin.id, getClientIp(request.headers), {
        mode: parseMode(formData.get("mode")),
        side: parseSide(sideValue),
      });
      return pdfResponse(pdf, filename);
    }

    if (ids.length > MAX_A4_CARDS) {
      throw new ApiError(422, "TOO_MANY", `At most ${MAX_A4_CARDS} cards can be generated at once`);
    }
    const mode = formData.get("mode") === "test" ? "test" : "cr80";
    const { pdf } = await buildA4Sheet(admin.companyId, ids, admin.id, getClientIp(request.headers), mode);
    return pdfResponse(pdf, "employee-cards-a4.pdf");
  } catch (error) {
    if (error instanceof CardOperationError) {
      return jsonResponse({ error: { code: error.code, message: error.message } }, { status: error.status });
    }
    return errorToResponse(error);
  }
}
