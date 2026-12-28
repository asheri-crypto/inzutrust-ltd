import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError, HttpError } from "@/lib/server/auth";
import { randomNumericCode } from "@/lib/server/config";
import { insertDoc } from "@/lib/server/store";
import type { FeeLedgerItem } from "@/lib/production-pdf";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const body = (await req.json()) as { scope?: string; items?: FeeLedgerItem[] };
    const items = Array.isArray(body.items) ? body.items.slice(0, 500) : [];
    if (!items.length) throw new HttpError(400, "Cannot issue a fee statement with no items.");
    const totalRw = items.reduce((s, i) => s + (Number(i.amount_rwf) || 0), 0);
    const code = `FEE-${randomNumericCode(6)}`;
    const cleanItems = items.map((i) => ({
      date: String(i.date),
      category: String(i.category),
      reference: String(i.reference),
      amount_rwf: Number(i.amount_rwf) || 0,
    }));

    await insertDoc({
      collection: "fee",
      userId: user.id,
      ref: code,
      status: "issued",
      data: {
        scope: (body.scope || "Platform fee statement").slice(0, 200),
        items: cleanItems,
        total_rwf: totalRw,
        issued_to: user.full_name,
      },
    });

    return NextResponse.json({ code }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
