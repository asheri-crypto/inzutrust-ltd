import type { TranslationKey } from "@/lib/i18n";

export type Role = "tenant" | "owner" | "bank";
export type TrustTier = "Gold" | "Silver" | "Watch" | "Institutional";

export interface DemoUser {
  id: string;
  full_name: string;
  role: Role;
  labelKey: TranslationKey;
  email: string;
  phone: string;
  national_id: string;
  tin: string;
  district: string;
  initials: string;
  accent: string;
  score: number;
  tier: TrustTier;
  streak_months: number;
  monthly_amount_rwf: number;
  kyc_status: "verified" | "pending";
  employer_or_business: string;
  property_address: string;
  risk_note?: string;
}

export const DEMO_USERS: DemoUser[] = [
  {
    id: "usr_jcm_001",
    full_name: "Jean Claude Mugisha",
    role: "tenant",
    labelKey: "demo.gold",
    email: "jeanclaude.mugisha@example.rw",
    phone: "+250 788 312 440",
    national_id: "1 97 04 1989 003 42 8",
    tin: "104982731",
    district: "Gasabo",
    initials: "JM",
    accent: "#D97706",
    score: 968,
    tier: "Gold",
    streak_months: 28,
    monthly_amount_rwf: 450000,
    kyc_status: "verified",
    employer_or_business: "Bank of Kigali — Risk Analytics",
    property_address: "KG 7 Ave, Kacyiru, Gasabo",
  },
  {
    id: "usr_auw_002",
    full_name: "Aline Uwase",
    role: "tenant",
    labelKey: "demo.commercial",
    email: "aline.uwase@example.rw",
    phone: "+250 783 550 118",
    national_id: "1 98 11 1992 004 17 3",
    tin: "109447205",
    district: "Nyarugenge",
    initials: "AU",
    accent: "#0D9488",
    score: 884,
    tier: "Silver",
    streak_months: 16,
    monthly_amount_rwf: 1200000,
    kyc_status: "verified",
    employer_or_business: "Uwase Fashion & Provisions Ltd",
    property_address: "KN 5 Rd, Kimihurura Commercial Strip",
  },
  {
    id: "usr_eh_003",
    full_name: "Eric Habimana",
    role: "tenant",
    labelKey: "demo.highRisk",
    email: "eric.habimana@example.rw",
    phone: "+250 721 904 663",
    national_id: "1 95 08 1986 002 91 5",
    tin: "102338814",
    district: "Kicukiro",
    initials: "EH",
    accent: "#B45309",
    score: 512,
    tier: "Watch",
    streak_months: 2,
    monthly_amount_rwf: 280000,
    kyc_status: "pending",
    employer_or_business: "Independent contractor",
    property_address: "KK 15 Rd, Kagarama, Kicukiro",
    risk_note: "3 late rent entries in the last 12 months",
  },
  {
    id: "usr_pn_004",
    full_name: "Patrick Niyonzima",
    role: "owner",
    labelKey: "demo.landlord",
    email: "patrick.niyonzima@example.rw",
    phone: "+250 788 640 205",
    national_id: "1 90 02 1981 001 63 2",
    tin: "100775412",
    district: "Gasabo",
    initials: "PN",
    accent: "#0F172A",
    score: 942,
    tier: "Institutional",
    streak_months: 36,
    monthly_amount_rwf: 8400000,
    kyc_status: "verified",
    employer_or_business: "Niyonzima Plaza Holdings Ltd",
    property_address: "KG 2 Roundabout, Kigali Heights Plaza",
  },
  {
    id: "usr_dm_005",
    full_name: "Diane Mukamana",
    role: "bank",
    labelKey: "demo.loanOfficer",
    email: "diane.mukamana@example.rw",
    phone: "+250 788 201 977",
    national_id: "1 92 06 1988 005 28 6",
    tin: "105613909",
    district: "Nyarugenge",
    initials: "DM",
    accent: "#0D9488",
    score: 990,
    tier: "Institutional",
    streak_months: 48,
    monthly_amount_rwf: 0,
    kyc_status: "verified",
    employer_or_business: "I&M Bank Rwanda — Retail Credit",
    property_address: "KN 3 Ave, Kigali Central",
  },
];

export const DEFAULT_DEMO_USER_ID = DEMO_USERS[0].id;

type LooseRow = Record<string, unknown>;

function str(row: LooseRow | undefined, ...keys: string[]): string | undefined {
  if (!row) return undefined;
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return undefined;
}

function num(row: LooseRow | undefined, ...keys: string[]): number | undefined {
  if (!row) return undefined;
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return undefined;
}

function inferRole(value: string | undefined): Role | undefined {
  if (!value) return undefined;
  const lower = value.toLowerCase();
  if (lower.includes("bank") || lower.includes("loan") || lower.includes("officer")) return "bank";
  if (lower.includes("owner") || lower.includes("landlord") || lower.includes("plaza")) return "owner";
  if (lower.includes("tenant") || lower.includes("rent")) return "tenant";
  return undefined;
}

/**
 * Merge seeded Kigali demo profiles with rows fetched from Supabase `users` and
 * `trust_scores`. Missing or restricted tables keep the seeded values intact.
 */
export function mergeRemoteUsers(
  userRows: LooseRow[],
  scoreRows: LooseRow[],
): DemoUser[] {
  const scoresByKey = new Map<string, LooseRow>();
  for (const row of scoreRows) {
    const key =
      str(row, "user_id", "userId", "user_email", "email", "id")?.toLowerCase() ?? "";
    if (key) scoresByKey.set(key, row);
  }

  return DEMO_USERS.map((seed) => {
    const remoteUser = userRows.find((row) => {
      const id = str(row, "id", "user_id")?.toLowerCase();
      const email = str(row, "email")?.toLowerCase();
      return (
        (id && id === seed.id.toLowerCase()) ||
        (email && email === seed.email.toLowerCase())
      );
    });
    if (!remoteUser && !scoresByKey.has(seed.id.toLowerCase())) return seed;

    const key = seed.id.toLowerCase();
    const remoteScore =
      remoteUser ? scoresByKey.get(key) ?? scoresByKey.get(seed.email.toLowerCase()) : scoresByKey.get(key);

    const fullName = str(remoteUser, "full_name", "name", "fullName") ?? seed.full_name;
    const initials = fullName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("");

    return {
      ...seed,
      full_name: fullName,
      initials: initials || seed.initials,
      role: inferRole(str(remoteUser, "role", "account_type", "user_type")) ?? seed.role,
      email: str(remoteUser, "email") ?? seed.email,
      phone: str(remoteUser, "phone", "phone_number") ?? seed.phone,
      national_id: str(remoteUser, "national_id", "nationalId", "id_number") ?? seed.national_id,
      tin: str(remoteUser, "tin", "rdb_tin", "tax_id") ?? seed.tin,
      district: str(remoteUser, "district") ?? seed.district,
      score: num(remoteScore, "score", "trust_score", "value") ?? seed.score,
      tier: (str(remoteScore, "tier", "band", "rating") as TrustTier | undefined) ?? seed.tier,
      streak_months:
        num(remoteScore, "streak_months", "on_time_months", "payment_streak") ??
        seed.streak_months,
      kyc_status:
        str(remoteUser, "kyc_status", "verification_status") === "pending"
          ? "pending"
          : str(remoteUser, "kyc_status", "verification_status") === "verified"
            ? "verified"
            : seed.kyc_status,
    };
  });
}
