import { NextResponse } from "next/server";
import { normalizeNationalId, type UserRow } from "@/lib/data";
import {
  canonicalPhoneCompact,
  isValidRwandaPhone,
  validateNationalIdFormat,
  validateTinFormat,
  verifyNidaIdentity,
  verifyTinWithRegistry,
} from "@/lib/identity";
import { handleRouteError, HttpError } from "@/lib/server/auth";
import { getServerSupabase, randomNumericCode } from "@/lib/server/config";
import { loadFeatureFlags } from "@/lib/server/feature-flags";
import { createAndSendOtp } from "@/lib/server/otp";
import { ensureTrustScore } from "@/lib/server/trust";
import { findUserByNationalId, findUserByPhone } from "@/lib/server/users";

export const dynamic = "force-dynamic";

async function uniqueOwnerInviteCode(): Promise<string> {
  const db = getServerSupabase();
  for (let i = 0; i < 20; i += 1) {
    const code = `OWN-RW-${randomNumericCode(4)}`;
    const { data } = await db.from("users").select("id").eq("owner_invite_code", code).limit(1);
    if (!data || data.length === 0) return code;
  }
  return `OWN-RW-${Date.now().toString().slice(-6)}`;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      full_name?: string;
      phone?: string;
      national_id?: string;
      tin_number?: string;
      email?: string;
      role?: string;
      consent?: boolean;
    };

    const fullName = (body.full_name ?? "").trim();
    if (fullName.length < 3) throw new HttpError(400, "Enter your full legal name (at least 3 characters).");
    if (!isValidRwandaPhone(body.phone ?? "")) throw new HttpError(400, "Enter a valid Rwandan phone number (+250 7XX XXX XXX).");
    const flagState = await loadFeatureFlags();
    const enabled = (key: (typeof flagState.flags)[number]["key"]) =>
      flagState.flags.find((f) => f.key === key)?.is_enabled ?? false;
    const phoneOnlySignup = enabled("phone_only_signup");
    const requireStrictNida = enabled("require_strict_nida");
    const nid = normalizeNationalId(body.national_id ?? "");
    if (nid || !phoneOnlySignup) {
      const nidCheck = validateNationalIdFormat(nid);
      if (!nidCheck.valid) throw new HttpError(400, nidCheck.reason ?? "Invalid National ID.");
    }
    const tin = normalizeNationalId(body.tin_number ?? "");
    const tinCheck = validateTinFormat(tin);
    if (!tinCheck.valid) throw new HttpError(400, tinCheck.reason ?? "Invalid TIN.");
    if (body.consent !== true) throw new HttpError(400, "Consent to data processing under Law N° 058/2021 is required.");
    const role = body.role === "owner" ? "owner" : "tenant";
    const email = (body.email ?? "").trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email address or leave it blank.");

    const existingPhone = await findUserByPhone(body.phone!);
    if (existingPhone) {
      throw new HttpError(409, "An account already exists for this phone number. Please log in with an SMS verification code.");
    }
    if (nid) {
      const existingNid = await findUserByNationalId(nid);
      if (existingNid) {
        throw new HttpError(409, "An account already exists for this National ID. Please log in with your registered phone number.");
      }
    }

    const nida = nid ? await verifyNidaIdentity(nid, fullName) : { method: "format_only" as const, verified: false, detail: "Phone-only signup" };
    if (nida.method === "nida_api" && !nida.verified) {
      throw new HttpError(400, `Identity could not be confirmed by NIDA eKYC: ${nida.detail}`);
    }
    if (requireStrictNida && nida.method !== "nida_api") {
      throw new HttpError(400, "Strict NIDA eKYC verification is required before registration.");
    }
    if (tin) {
      const tinRes = await verifyTinWithRegistry(tin);
      if (tinRes.method === "registry_api" && !tinRes.verified) {
        throw new HttpError(400, "RRA/RDB TIN was not found as active in the tax registry. Please verify your TIN or leave it blank.");
      }
    }

    const ownerInviteCode = role === "owner" ? await uniqueOwnerInviteCode() : null;
    const db = getServerSupabase();
    const { data, error } = await db
      .from("users")
      .insert({
        full_name: fullName,
        phone: canonicalPhoneCompact(body.phone!),
        national_id: nid || null,
        email: email || null,
        tin_number: tin || null,
        kyc_status: nida.method === "nida_api" && nida.verified ? "verified" : "pending",
        owner_invite_code: ownerInviteCode,
        role_default: role,
        can_switch_roles: false,
        consent_accepted_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        throw new HttpError(409, "An account with this phone number or National ID already exists. Please log in.");
      }
      throw new HttpError(500, error?.message ?? "Could not create your account.");
    }

    const user = data as UserRow;
    await ensureTrustScore(user.id);
    const otp = await createAndSendOtp(user.phone);

    return NextResponse.json({
      ok: true,
      requiresOtp: true,
      phone: user.phone,
      userId: user.id,
      role,
      kyc_status: user.kyc_status,
      identityMethod: nida.method,
      delivery: otp.delivery,
      sandbox: otp.sandbox,
      provider: otp.provider,
      ...(otp.sandbox && otp.devCode ? { devCode: otp.devCode } : {}),
      message: otp.sandbox
        ? "Account created. SMS gateway credentials are not configured, so sandbox OTP verification is shown below."
        : "Account created. Enter the verification code sent to your phone to activate your session.",
    }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
