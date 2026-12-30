import { NextResponse } from "next/server";
import { executiveRole, userRole, type UserRow } from "@/lib/data";
import type { Role } from "@/lib/navigation";
import { getServerSupabase, verifySessionToken } from "@/lib/server/config";

export interface AuthContext {
  user: UserRow;
  role: Role;
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function handleRouteError(error: unknown) {
  if (error instanceof HttpError) return jsonError(error.message, error.status);
  const message = error instanceof Error ? error.message : "Unexpected server error";
  return jsonError(message, 500);
}

/** Verifies the HMAC-signed Bearer token and loads the live user record from Supabase. */
export async function authenticateRequest(req: Request): Promise<AuthContext> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new HttpError(401, "Authentication required. Please log in.");

  const payload = verifySessionToken(token);
  if (!payload) throw new HttpError(401, "Your session is invalid or has expired. Please log in again.");

  const { data, error } = await getServerSupabase().from("users").select("*").eq("id", payload.userId).maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!data) throw new HttpError(401, "User account not found. Please log in again.");

  const user = data as UserRow;
  const role: Role = payload.viewRole === "tenant" ? "tenant" : (executiveRole(user) ?? userRole(user));
  return { user, role };
}

const rateBuckets = new Map<string, number[]>();

export function clientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}

/** Sliding-window rate limiter; throws HTTP 429 when the budget is exceeded. */
export function enforceRateLimit(key: string, maxHits: number, windowMs: number): void {
  const now = Date.now();
  const prev = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (prev.length >= maxHits) {
    throw new HttpError(429, "Too many attempts. Please wait a few minutes before trying again.");
  }
  prev.push(now);
  rateBuckets.set(key, prev);
  if (rateBuckets.size > 10_000) {
    for (const [k, arr] of rateBuckets) {
      if (arr.every((t) => now - t >= windowMs)) rateBuckets.delete(k);
    }
  }
}

export function clearRateLimit(key: string): void {
  rateBuckets.delete(key);
}

/** Counts only failures: call recordFailure on bad PIN and enforceBudget before checking. */
const failureBuckets = new Map<string, number[]>();

export function enforceFailureBudget(key: string, maxFailures: number, windowMs: number): void {
  const now = Date.now();
  const arr = (failureBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
  failureBuckets.set(key, arr);
  if (arr.length >= maxFailures) {
    throw new HttpError(429, "Too many invalid consent PIN attempts. Try again in 10 minutes.");
  }
}

export function recordFailure(key: string, windowMs: number): void {
  const now = Date.now();
  const arr = (failureBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
  arr.push(now);
  failureBuckets.set(key, arr);
}

export function clearFailures(key: string): void {
  failureBuckets.delete(key);
}

export function requireOwner(auth: AuthContext): void {
  if (auth.role !== "owner") throw new HttpError(403, "This action requires a Property Owner account.");
}

export function requireTenant(auth: AuthContext): void {
  if (auth.role !== "tenant") throw new HttpError(403, "This action requires a Tenant account.");
}

export function requireSuperAdmin(auth: AuthContext): void {
  if (auth.role !== "super_admin") throw new HttpError(403, "This action requires the Executive Admin role.");
}

export function requireDeveloper(auth: AuthContext): void {
  if (auth.role !== "developer") throw new HttpError(403, "This action requires the Lead Developer role.");
}

/** Developer console is available to the Lead Developer and executive administration. */
export function requireExecutive(auth: AuthContext): void {
  if (auth.role !== "developer" && auth.role !== "super_admin") {
    throw new HttpError(403, "This action requires a Lead Developer or Executive Admin account.");
  }
}

/** Executive roles evaluate payment portfolios in owner mode. */
export function financialRole(role: Role): "owner" | "tenant" {
  return role === "tenant" ? "tenant" : "owner";
}
