import { NextResponse } from "next/server";
import { authenticateRequest, handleRouteError, HttpError } from "@/lib/server/auth";
import { rotatePassportCode } from "@/lib/server/consent";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { user } = await authenticateRequest(req);
    const passportCode = await rotatePassportCode(user.id);
    if (!passportCode) throw new HttpError(500, "Could not rotate passport code.");
    return NextResponse.json({ passportCode });
  } catch (error) {
    return handleRouteError(error);
  }
}
