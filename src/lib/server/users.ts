import { normalizeNationalId, type UserRow } from "@/lib/data";
import { canonicalPhoneCompact } from "@/lib/identity";
import { getServerSupabase } from "@/lib/server/config";

/** Finds a user by Rwandan phone regardless of formatting (+2507..., +250 7..., 07...). */
export async function findUserByPhone(phone: string): Promise<UserRow | null> {
  const db = getServerSupabase();
  const keyDigits = phone.replace(/\D/g, "");
  const local9 = keyDigits.startsWith("250") ? keyDigits.slice(3) : keyDigits.replace(/^0/, "");
  if (local9.length !== 9) return null;
  const compact = canonicalPhoneCompact(phone);
  const formatted = `+250 ${local9.slice(0, 3)} ${local9.slice(3, 6)} ${local9.slice(6)}`;
  const local = `0${local9}`;
  const { data, error } = await db
    .from("users")
    .select("*")
    .or(`phone.eq.${compact},phone.eq.${formatted},phone.eq.${local},phone.ilike.%${local9}`)
    .limit(10);
  if (error || !data?.length) return null;
  const match = data.find((u) => {
    const d = String(u.phone ?? "").replace(/\D/g, "").replace(/^0/, "");
    const norm = d.startsWith("250") ? d : `250${d}`;
    return norm === `250${local9}`;
  });
  return (match as UserRow) ?? null;
}

export async function findUserByNationalId(nationalId: string): Promise<UserRow | null> {
  const nid = normalizeNationalId(nationalId);
  if (!nid) return null;
  const { data } = await getServerSupabase().from("users").select("*").eq("national_id", nid).limit(5);
  if (!data?.length) return null;
  return data.find((u) => normalizeNationalId(String(u.national_id ?? "")) === nid) as UserRow ?? null;
}

export async function usersByIds(ids: string[]): Promise<UserRow[]> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (!unique.length) return [];
  const db = getServerSupabase();
  const out: UserRow[] = [];
  for (let i = 0; i < unique.length; i += 100) {
    const { data } = await db.from("users").select("*").in("id", unique.slice(i, i + 100));
    out.push(...((data ?? []) as UserRow[]));
  }
  return out;
}
