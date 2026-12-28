import { NextResponse } from "next/server";
import type { LeaseRow } from "@/lib/data";
import { isValidRwandaPhone } from "@/lib/identity";
import { authenticateRequest, handleRouteError, HttpError, requireTenant } from "@/lib/server/auth";
import { getServerSupabase } from "@/lib/server/config";
import { initiatePayment } from "@/lib/server/payments";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const auth = await authenticateRequest(req);
    requireTenant(auth);
    const { user } = auth;

    const body = (await req.json()) as {
      lease_id?: string;
      method?: string;
      phone?: string;
      billing_month?: string;
    };
    if (!body.lease_id) throw new HttpError(400, "Select a lease to pay rent against.");
    const method = body.method === "airtel" ? "airtel" : body.method === "bank" ? "bank" : "momo";
    const payerPhone = body.phone?.trim() || user.phone;
    if (!isValidRwandaPhone(payerPhone)) throw new HttpError(400, "Enter a valid payer mobile money phone number (+250 7XX XXX XXX).");

    const db = getServerSupabase();
    const { data: leaseRow } = await db.from("leases").select("*").eq("id", body.lease_id).maybeSingle();
    if (!leaseRow) throw new HttpError(404, "Lease not found.");
    const lease = leaseRow as LeaseRow;
    if (lease.tenant_id !== user.id) throw new HttpError(403, "You can only submit payments for your own lease.");

    const result = await initiatePayment({
      tenant: user,
      lease,
      method,
      phone: payerPhone,
      billingMonth: body.billing_month,
    });

    return NextResponse.json({
      payment: result.payment,
      lifecycle_status: result.lifecycle_status,
      meta: result.meta,
      mode: result.mode,
      instructions: result.instructions,
    }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
