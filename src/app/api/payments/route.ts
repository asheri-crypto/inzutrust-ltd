import { NextResponse } from "next/server";
import { authenticateRequest, financialRole, handleRouteError } from "@/lib/server/auth";
import { allowedBillingMonths, listPaymentsForUser } from "@/lib/server/payments";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { user, role } = await authenticateRequest(req);
    const payments = await listPaymentsForUser(user, financialRole(role));
    return NextResponse.json({ payments, allowedMonths: allowedBillingMonths(), role });
  } catch (error) {
    return handleRouteError(error);
  }
}
