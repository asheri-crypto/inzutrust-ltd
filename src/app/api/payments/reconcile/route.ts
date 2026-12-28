import { NextResponse } from "next/server";
import type { LeaseRow, PaymentRow } from "@/lib/data";
import { authenticateRequest, handleRouteError, HttpError } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { reconcileMomoPayment } from "@/lib/server/payments";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const body = (await req.json()) as { payment_id?: string };
    if (!body.payment_id) throw new HttpError(400, "Payment ID is required.");

    const db = getServerSupabase();
    const { data } = await db.from("payments").select("*").eq("id", body.payment_id).maybeSingle();
    if (!data) throw new HttpError(404, "Payment not found.");
    const payment = data as PaymentRow;
    const { data: lease } = await db.from("leases").select("owner_id").eq("id", payment.lease_id).maybeSingle();
    if (payment.tenant_id !== user.id && (lease as LeaseRow | null)?.owner_id !== user.id) {
      throw new HttpError(403, "Not authorized to view this payment.");
    }

    const updated = await reconcileMomoPayment(payment);
    return NextResponse.json({ payment: updated });
  } catch (error) {
    return handleRouteError(error);
  }
}
