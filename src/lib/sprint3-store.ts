import { getSupabase, isSupabaseDegraded, isSupabasePermissionError, markSupabaseDegraded } from "@/lib/supabase";
import { formatRwf, getPayments, type PaymentRecord } from "@/lib/store";

export type PropertyType = "residential" | "commercial";
export type UnitKind = "apartment" | "house" | "shop" | "office" | "market_stall";
export type UnitStatus = "occupied" | "vacant";
export type InviteChannel = "sms" | "ussd";
export type InviteStatus = "pending" | "confirmed";
export type RiskLevel = "Low" | "Moderate" | "High";

export interface PropertyRecord {
  id: string;
  owner_id: string;
  name: string;
  type: PropertyType;
  district: string;
  address: string;
  floors: string[];
  created_at: string;
}

export interface UnitRecord {
  id: string;
  property_id: string;
  property_name: string;
  floor: string;
  unit_code: string;
  kind: UnitKind;
  monthly_rent_rwf: number;
  service_charge_rwf: number;
  status: UnitStatus;
  tenant_id?: string;
  tenant_name?: string;
  tenant_national_id?: string;
  tenant_phone?: string;
  tenant_score?: number;
  lease_start?: string;
  lease_end?: string;
  migrated_at?: string;
  created_at: string;
}

export interface LeaseRecord {
  id: string;
  unit_id: string;
  property_name: string;
  unit_code: string;
  tenant_name: string;
  owner_name: string;
  contract_type: "residential" | "commercial";
  monthly_rent_rwf: number;
  deposit_rwf: number;
  start_date: string;
  end_date: string;
  tenant_otp?: string;
  owner_otp?: string;
  tenant_signed_at?: string;
  owner_signed_at?: string;
  checklist_signed_at?: string;
  condition_notes?: string;
  photo_data_url?: string;
  status: "draft" | "signed";
  created_at: string;
}

export interface TenantInvitationRecord {
  token: string;
  owner_id: string;
  owner_name: string;
  tenant_name: string;
  national_id: string;
  phone: string;
  property_name: string;
  unit_id: string;
  unit_label: string;
  monthly_rent_rwf: number;
  channel: InviteChannel;
  status: InviteStatus;
  otp_code: string;
  created_at: string;
  confirmed_at?: string;
}

export interface PassportCheckRecord {
  id: string;
  owner_id: string;
  owner_name: string;
  tenant_id: string;
  tenant_name: string;
  consent_pin: string;
  fee_rwf: number;
  trust_score: number;
  risk_level: RiskLevel;
  recommended_advance_months: number;
  report_ref: string;
  created_at: string;
}

export interface FinancialInstitutionRecord {
  id: string;
  name: string;
  branch: string;
  code: string;
  contact: string;
  status: "active" | "pending";
  created_at: string;
}

export interface BankIntegrityCheckRecord {
  id: string;
  institution_id: string;
  institution_name: string;
  loan_officer: string;
  applicant_name: string;
  applicant_phone: string;
  applicant_national_id: string;
  consent_pin: string;
  loan_amount_rwf: number;
  fee_rwf: number;
  integrity_score: number;
  monthly_rent_commitment_rwf: number;
  on_time_streak_months: number;
  debt_to_rent_pct: number;
  affordability: "Affordable" | "Stretch" | "High Risk";
  certificate_ref: string;
  created_at: string;
}

export interface SupportTicketRecord {
  id: string;
  category: "helpdesk" | "suggestion" | "dispute" | "general";
  subject: string;
  message: string;
  language: string;
  user_name: string;
  status: "open" | "resolved";
  created_at: string;
}

export interface OwnerCollectionRecord extends PaymentRecord {
  unit_id: string;
  property_name: string;
  floor: string;
  unit_code: string;
}

const KEYS = {
  properties: "inzutrust:s3:properties",
  units: "inzutrust:s3:units",
  leases: "inzutrust:s3:leases",
  invitations: "inzutrust:s3:tenant_invitations",
  passportChecks: "inzutrust:s3:passport_checks",
  institutions: "inzutrust:s3:financial_institutions",
  bankChecks: "inzutrust:s3:bank_integrity_checks",
  tickets: "inzutrust:s3:support_tickets",
  collections: "inzutrust:s3:collections",
} as const;

export const OWNER_INVITE_LINK = "inzutrust.rw/invite/OWN-KGL-909";
export const OWNER_INVITE_TOKEN = "OWN-KGL-909";
export const PASSPORT_CHECK_FEE_RWF = 1000;
export const BANK_CHECK_FEE_RWF = 3000;
export const CONSENT_PIN = "849210";

/** Demo consent PINs linked to verified tenants (Law N° 058/2021). */
export const TENANT_CONSENT_PINS: Record<string, string> = {
  usr_jcm_001: "849210",
  usr_auw_002: "102030",
  usr_eh_003: "556677",
};

function readList<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeList<T>(key: string, rows: T[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    // Storage unavailable — Supabase stays authoritative when configured.
  }
}

function mergeById<T>(seed: T[], stored: T[], idOf: (row: T) => string): T[] {
  const map = new Map<string, T>();
  for (const row of seed) map.set(idOf(row), row);
  for (const row of stored) map.set(idOf(row), row);
  return [...map.values()];
}

function makeId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function randomDigits(length: number) {
  let out = "";
  for (let i = 0; i < length; i += 1) out += Math.floor(Math.random() * 10).toString();
  return out;
}

function safeError(error: unknown) {
  if (isSupabasePermissionError(error)) markSupabaseDegraded();
}

/** Fire-and-forget write to Supabase; local ledger always commits first. */
function remoteInsert(table: string, row: Record<string, unknown>) {
  const client = getSupabase();
  if (!client) return;
  void Promise.resolve(client.from(table).insert(row))
    .then((res) => {
      if (res && typeof res === "object" && "error" in res) {
        safeError((res as { error: unknown }).error);
      }
    })
    .catch(safeError);
}

function remoteUpdate(table: string, idField: string, id: string, patch: Record<string, unknown>) {
  const client = getSupabase();
  if (!client) return;
  void Promise.resolve(client.from(table).update(patch).eq(idField, id))
    .then((res) => {
      if (res && typeof res === "object" && "error" in res) {
        safeError((res as { error: unknown }).error);
      }
    })
    .catch(safeError);
}

function remoteDelete(table: string, idField: string, id: string) {
  const client = getSupabase();
  if (!client) return;
  void Promise.resolve(client.from(table).delete().eq(idField, id))
    .then((res) => {
      if (res && typeof res === "object" && "error" in res) {
        safeError((res as { error: unknown }).error);
      }
    })
    .catch(safeError);
}

async function remoteSync<T>(table: string, key: string, idOf: (row: T) => string): Promise<T[]> {
  const client = getSupabase();
  if (!client || isSupabaseDegraded()) return readList<T>(key);
  try {
    const result = await client.from(table).select("*").limit(200);
    if (result.error) {
      safeError(result.error);
      return readList<T>(key);
    }
    const rows = (result.data as T[] | null) ?? [];
    if (rows.length === 0) return readList<T>(key);
    const merged = mergeById<T>([], readList<T>(key), idOf).concat(
      rows.filter((row) => !readList<T>(key).some((local) => idOf(local) === idOf(row))),
    );
    writeList(key, merged);
    return merged;
  } catch (error) {
    safeError(error);
    return readList<T>(key);
  }
}

const NOW = new Date().toISOString();

export const SEED_PROPERTIES: PropertyRecord[] = [
  {
    id: "prop_kmh_001",
    owner_id: "usr_pn_004",
    name: "Kimironko Heights Residences",
    type: "residential",
    district: "Gasabo",
    address: "KG 7 Ave, Kacyiru / Kimironko, Gasabo",
    floors: ["Ground Floor", "1st Floor", "2nd Floor"],
    created_at: NOW,
  },
  {
    id: "prop_ntp_002",
    owner_id: "usr_pn_004",
    name: "Nyarugenge Trade Plaza",
    type: "commercial",
    district: "Nyarugenge",
    address: "KN 5 Rd, Nyarugenge Market, Kigali",
    floors: ["Ground Floor", "1st Floor"],
    created_at: NOW,
  },
];

export const SEED_UNITS: UnitRecord[] = [
  {
    id: "unit_kmh_g01", property_id: "prop_kmh_001", property_name: "Kimironko Heights Residences",
    floor: "Ground Floor", unit_code: "KG7-KACYIRU-G01", kind: "apartment",
    monthly_rent_rwf: 280000, service_charge_rwf: 12000, status: "occupied",
    tenant_id: "usr_eh_003", tenant_name: "Eric Habimana", tenant_national_id: "1 95 08 1986 002 91 5",
    tenant_phone: "+250 721 904 663", tenant_score: 512, created_at: NOW,
  },
  {
    id: "unit_kmh_g02", property_id: "prop_kmh_001", property_name: "Kimironko Heights Residences",
    floor: "Ground Floor", unit_code: "KG7-KACYIRU-G02", kind: "house",
    monthly_rent_rwf: 620000, service_charge_rwf: 20000, status: "vacant", created_at: NOW,
  },
  {
    id: "unit_kmh_101", property_id: "prop_kmh_001", property_name: "Kimironko Heights Residences",
    floor: "1st Floor", unit_code: "KG7-KACYIRU-A12", kind: "apartment",
    monthly_rent_rwf: 450000, service_charge_rwf: 15000, status: "occupied",
    tenant_id: "usr_jcm_001", tenant_name: "Jean Claude Mugisha", tenant_national_id: "1 97 04 1989 003 42 8",
    tenant_phone: "+250 788 312 440", tenant_score: 968, created_at: NOW,
  },
  {
    id: "unit_kmh_102", property_id: "prop_kmh_001", property_name: "Kimironko Heights Residences",
    floor: "1st Floor", unit_code: "KG7-KACYIRU-A14", kind: "apartment",
    monthly_rent_rwf: 450000, service_charge_rwf: 15000, status: "vacant", created_at: NOW,
  },
  {
    id: "unit_kmh_201", property_id: "prop_kmh_001", property_name: "Kimironko Heights Residences",
    floor: "2nd Floor", unit_code: "KG7-KACYIRU-B01", kind: "apartment",
    monthly_rent_rwf: 520000, service_charge_rwf: 18000, status: "occupied",
    tenant_name: "Claire Mukeshimana", tenant_national_id: "1 96 03 1990 004 12 7",
    tenant_phone: "+250 783 114 209", tenant_score: 891, created_at: NOW,
  },
  {
    id: "unit_kmh_202", property_id: "prop_kmh_001", property_name: "Kimironko Heights Residences",
    floor: "2nd Floor", unit_code: "KG7-KACYIRU-B02", kind: "apartment",
    monthly_rent_rwf: 520000, service_charge_rwf: 18000, status: "vacant", created_at: NOW,
  },
  {
    id: "unit_ntp_g01", property_id: "prop_ntp_002", property_name: "Nyarugenge Trade Plaza",
    floor: "Ground Floor", unit_code: "NTP-GF-S01", kind: "shop",
    monthly_rent_rwf: 1200000, service_charge_rwf: 45000, status: "occupied",
    tenant_id: "usr_auw_002", tenant_name: "Aline Uwase", tenant_national_id: "1 98 11 1992 004 17 3",
    tenant_phone: "+250 783 550 118", tenant_score: 884, created_at: NOW,
  },
  {
    id: "unit_ntp_g02", property_id: "prop_ntp_002", property_name: "Nyarugenge Trade Plaza",
    floor: "Ground Floor", unit_code: "NTP-GF-S02", kind: "shop",
    monthly_rent_rwf: 950000, service_charge_rwf: 35000, status: "occupied",
    tenant_name: "Samuel Ndayishimiye", tenant_national_id: "1 94 07 1987 003 55 9",
    tenant_phone: "+250 788 442 701", tenant_score: 812, created_at: NOW,
  },
  {
    id: "unit_ntp_g03", property_id: "prop_ntp_002", property_name: "Nyarugenge Trade Plaza",
    floor: "Ground Floor", unit_code: "NTP-GF-M01", kind: "market_stall",
    monthly_rent_rwf: 180000, service_charge_rwf: 8000, status: "vacant", created_at: NOW,
  },
  {
    id: "unit_ntp_101", property_id: "prop_ntp_002", property_name: "Nyarugenge Trade Plaza",
    floor: "1st Floor", unit_code: "NTP-1F-O01", kind: "office",
    monthly_rent_rwf: 750000, service_charge_rwf: 30000, status: "occupied",
    tenant_name: "Kigali Legal Advisory Ltd", tenant_national_id: "1 89 12 1983 001 88 4",
    tenant_phone: "+250 788 301 554", tenant_score: 927, created_at: NOW,
  },
  {
    id: "unit_ntp_102", property_id: "prop_ntp_002", property_name: "Nyarugenge Trade Plaza",
    floor: "1st Floor", unit_code: "NTP-1F-O02", kind: "office",
    monthly_rent_rwf: 680000, service_charge_rwf: 25000, status: "vacant", created_at: NOW,
  },
  {
    id: "unit_ntp_103", property_id: "prop_ntp_002", property_name: "Nyarugenge Trade Plaza",
    floor: "1st Floor", unit_code: "NTP-1F-S03", kind: "shop",
    monthly_rent_rwf: 820000, service_charge_rwf: 30000, status: "occupied",
    tenant_name: "Grace Ingabire", tenant_national_id: "1 97 09 1991 005 09 2",
    tenant_phone: "+250 722 655 310", tenant_score: 744, created_at: NOW,
  },
];

function seedCollections(): OwnerCollectionRecord[] {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const arrearsUnits = new Set(["unit_kmh_g01", "unit_ntp_103"]);
  const rows: OwnerCollectionRecord[] = [];
  SEED_UNITS.filter((u) => u.status === "occupied").forEach((unit, idx) => {
    months.forEach((month, mIdx) => {
      if (mIdx === 0 && arrearsUnits.has(unit.id)) return; // current-month arrears
      const base = unit.monthly_rent_rwf;
      const service = unit.service_charge_rwf;
      rows.push({
        code: `INZ-${month.replace("-", "")}-${String(300000 + idx * 100 + mIdx).slice(-6)}`,
        user_id: unit.tenant_id ?? "usr_jcm_001",
        tenant_name: unit.tenant_name ?? "Tenant",
        owner_name: "Patrick Niyonzima",
        base_rent_rwf: base,
        service_charge_rwf: service,
        verification_fee_rwf: 2000,
        amount_rwf: base + service + 2000,
        payment_type: "full",
        method: idx % 3 === 0 ? "bank" : idx % 2 === 0 ? "momo" : "airtel",
        phone: unit.tenant_phone ?? "+250 788 000 000",
        month,
        created_at: `${month}-${String(5 + (idx % 18)).padStart(2, "0")}T10:00:00.000Z`,
        status: "verified",
        synced: true,
        unit_id: unit.id,
        property_name: unit.property_name,
        floor: unit.floor,
        unit_code: unit.unit_code,
      });
    });
  });
  return rows;
}

export const SEED_INSTITUTIONS: FinancialInstitutionRecord[] = [
  {
    id: "fin_kcb_001", name: "Kigali Commercial Bank", branch: "Nyarugenge Branch",
    code: "KCB-NYG", contact: "+250 788 200 100", status: "active", created_at: NOW,
  },
  {
    id: "fin_imm_002", name: "I&M Bank Rwanda", branch: "Kigali Central",
    code: "IMB-KGL", contact: "+250 788 200 200", status: "active", created_at: NOW,
  },
  {
    id: "fin_ubk_003", name: "UBA Rwanda", branch: "Kigali Branch",
    code: "UBA-KGL", contact: "+250 788 200 300", status: "active", created_at: NOW,
  },
  {
    id: "fin_mfi_004", name: "Kigali Microfinance Ltd", branch: "Kimironko Agency",
    code: "KMF-KMK", contact: "+250 788 200 400", status: "pending", created_at: NOW,
  },
];

export function getProperties(): PropertyRecord[] {
  return mergeById(SEED_PROPERTIES, readList<PropertyRecord>(KEYS.properties), (p) => p.id);
}

export function syncProperties() {
  return remoteSync<PropertyRecord>("properties", KEYS.properties, (p) => p.id).then(() => getProperties());
}

export function saveProperty(input: Omit<PropertyRecord, "id" | "created_at">): PropertyRecord {
  const record: PropertyRecord = { ...input, id: makeId("prop"), created_at: new Date().toISOString() };
  writeList(KEYS.properties, [record, ...readList<PropertyRecord>(KEYS.properties)]);
  remoteInsert("properties", record as unknown as Record<string, unknown>);
  return record;
}

export function updateProperty(id: string, patch: Partial<PropertyRecord>) {
  const rows = readList<PropertyRecord>(KEYS.properties).map((row) =>
    row.id === id ? { ...row, ...patch } : row,
  );
  writeList(KEYS.properties, rows);
  remoteUpdate("properties", "id", id, patch as Record<string, unknown>);
}

export function getUnits(): UnitRecord[] {
  return mergeById(SEED_UNITS, readList<UnitRecord>(KEYS.units), (u) => u.id);
}

export function syncUnits() {
  return remoteSync<UnitRecord>("units", KEYS.units, (u) => u.id).then(() => getUnits());
}

export function saveUnit(input: Omit<UnitRecord, "id" | "created_at">): UnitRecord {
  const record: UnitRecord = { ...input, id: makeId("unit"), created_at: new Date().toISOString() };
  writeList(KEYS.units, [record, ...readList<UnitRecord>(KEYS.units)]);
  remoteInsert("units", record as unknown as Record<string, unknown>);
  return record;
}

export function updateUnit(id: string, patch: Partial<UnitRecord>) {
  const rows = readList<UnitRecord>(KEYS.units).map((row) =>
    row.id === id ? { ...row, ...patch } : row,
  );
  writeList(KEYS.units, rows);
  remoteUpdate("units", "id", id, patch as Record<string, unknown>);
}

export function deleteUnit(id: string) {
  writeList(
    KEYS.units,
    readList<UnitRecord>(KEYS.units).filter((row) => row.id !== id),
  );
  remoteDelete("units", "id", id);
}

export function getOwnerPayments(): OwnerCollectionRecord[] {
  const localPayments: OwnerCollectionRecord[] = getPayments().map((payment) => {
    const match =
      SEED_UNITS.find((u) => u.tenant_id === payment.user_id) ??
      SEED_UNITS.find((u) => u.tenant_name === payment.tenant_name);
    return {
      ...payment,
      unit_id: match?.id ?? "unit_kmh_101",
      property_name: match?.property_name ?? "Kimironko Heights Residences",
      floor: match?.floor ?? "1st Floor",
      unit_code: match?.unit_code ?? "KG7-KACYIRU-A12",
    };
  });
  return [...localPayments, ...mergeById(seedCollections(), readList<OwnerCollectionRecord>(KEYS.collections), (p) => p.code)]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function recordOwnerCollection(input: Omit<OwnerCollectionRecord, "code" | "created_at" | "status" | "synced">) {
  const record: OwnerCollectionRecord = {
    ...input,
    code: `INZ-${new Date().getFullYear()}-${randomDigits(6)}`,
    created_at: new Date().toISOString(),
    status: "verified",
    synced: true,
  };
  writeList(KEYS.collections, [record, ...readList<OwnerCollectionRecord>(KEYS.collections)]);
  remoteInsert("payments", record as unknown as Record<string, unknown>);
  return record;
}

export interface OwnerMetrics {
  totalUnits: number;
  occupiedUnits: number;
  vacantUnits: number;
  totalShops: number;
  expectedMonthlyRent: number;
  collectedThisMonth: number;
  collectionRate: number;
  overdueArrears: number;
  annualizedRentalYield: number;
  averageTrustScore: number;
}

export function getOwnerMetrics(units: UnitRecord[], payments: OwnerCollectionRecord[]): OwnerMetrics {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const occupied = units.filter((u) => u.status === "occupied");
  const expectedMonthlyRent = occupied.reduce((sum, u) => sum + u.monthly_rent_rwf + u.service_charge_rwf, 0);
  const collectedThisMonth = payments
    .filter((p) => p.month === currentMonth)
    .reduce((sum, p) => sum + p.amount_rwf, 0);
  const collectedRentOnly = payments
    .filter((p) => p.month === currentMonth)
    .reduce((sum, p) => sum + p.base_rent_rwf, 0);
  const expectedBase = occupied.reduce((sum, u) => sum + u.monthly_rent_rwf, 0);
  const overdueArrears = Math.max(0, expectedBase - collectedRentOnly);
  const estimatedPortfolioValue = units.reduce((sum, u) => {
    if (u.kind === "shop" || u.kind === "office") return sum + 38_000_000;
    if (u.kind === "market_stall") return sum + 10_000_000;
    if (u.kind === "house") return sum + 32_000_000;
    return sum + 24_000_000;
  }, 0);
  const annualizedRentalYield = estimatedPortfolioValue > 0
    ? Math.round(((expectedBase * 12) / estimatedPortfolioValue) * 1000) / 10
    : 0;
  const scores = occupied.map((u) => u.tenant_score ?? 800);
  const averageTrustScore = scores.length
    ? Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length)
    : 0;
  return {
    totalUnits: units.length,
    occupiedUnits: occupied.length,
    vacantUnits: units.length - occupied.length,
    totalShops: units.filter((u) => u.kind === "shop" || u.kind === "market_stall").length,
    expectedMonthlyRent,
    collectedThisMonth,
    collectionRate: expectedMonthlyRent > 0 ? Math.round((collectedThisMonth / expectedMonthlyRent) * 100) : 0,
    overdueArrears,
    annualizedRentalYield: Math.round(annualizedRentalYield * 10) / 10,
    averageTrustScore,
  };
}

export function getLeases(): LeaseRecord[] {
  return mergeById([], readList<LeaseRecord>(KEYS.leases), (l) => l.id);
}

export function syncLeases() {
  return remoteSync<LeaseRecord>("leases", KEYS.leases, (l) => l.id).then(() => getLeases());
}

export function saveLease(input: Omit<LeaseRecord, "id" | "created_at">): LeaseRecord {
  const record: LeaseRecord = { ...input, id: makeId("lease"), created_at: new Date().toISOString() };
  writeList(KEYS.leases, [record, ...readList<LeaseRecord>(KEYS.leases).filter((l) => l.unit_id !== record.unit_id)]);
  remoteInsert("leases", record as unknown as Record<string, unknown>);
  return record;
}

export function getInvitations(): TenantInvitationRecord[] {
  return mergeById([], readList<TenantInvitationRecord>(KEYS.invitations), (i) => i.token.toUpperCase());
}

export function syncInvitations() {
  return remoteSync<TenantInvitationRecord>("tenant_invitations", KEYS.invitations, (i) =>
    i.token.toUpperCase(),
  ).then(() => getInvitations());
}

export function saveInvitation(input: TenantInvitationRecord): TenantInvitationRecord {
  const normalized = { ...input, token: input.token.toUpperCase() };
  writeList(
    KEYS.invitations,
    [normalized, ...readList<TenantInvitationRecord>(KEYS.invitations).filter((i) => i.token.toUpperCase() !== normalized.token)],
  );
  remoteInsert("tenant_invitations", normalized as unknown as Record<string, unknown>);
  return normalized;
}

export function updateInvitation(token: string, patch: Partial<TenantInvitationRecord>) {
  const upper = token.toUpperCase();
  const rows = readList<TenantInvitationRecord>(KEYS.invitations).map((row) =>
    row.token.toUpperCase() === upper ? { ...row, ...patch } : row,
  );
  writeList(KEYS.invitations, rows);
  remoteUpdate("tenant_invitations", "token", upper, patch as Record<string, unknown>);
}

export function markInvitationConfirmed(token: string) {
  updateInvitation(token, { status: "confirmed", confirmed_at: new Date().toISOString() });
}

export function getPassportChecks(): PassportCheckRecord[] {
  return mergeById([], readList<PassportCheckRecord>(KEYS.passportChecks), (c) => c.id);
}

export function syncPassportChecks() {
  return remoteSync<PassportCheckRecord>("passport_checks", KEYS.passportChecks, (c) => c.id).then(
    () => getPassportChecks(),
  );
}

export function savePassportCheck(input: Omit<PassportCheckRecord, "id" | "created_at">): PassportCheckRecord {
  const record: PassportCheckRecord = { ...input, id: makeId("chk"), created_at: new Date().toISOString() };
  writeList(KEYS.passportChecks, [record, ...readList<PassportCheckRecord>(KEYS.passportChecks)]);
  remoteInsert("passport_checks", record as unknown as Record<string, unknown>);
  return record;
}

export function getInstitutions(): FinancialInstitutionRecord[] {
  return mergeById(SEED_INSTITUTIONS, readList<FinancialInstitutionRecord>(KEYS.institutions), (i) => i.id);
}

export function syncInstitutions() {
  return remoteSync<FinancialInstitutionRecord>("financial_institutions", KEYS.institutions, (i) => i.id).then(
    () => getInstitutions(),
  );
}

export function saveInstitution(input: Omit<FinancialInstitutionRecord, "id" | "created_at">) {
  const record: FinancialInstitutionRecord = { ...input, id: makeId("fin"), created_at: new Date().toISOString() };
  writeList(KEYS.institutions, [record, ...readList<FinancialInstitutionRecord>(KEYS.institutions)]);
  remoteInsert("financial_institutions", record as unknown as Record<string, unknown>);
  return record;
}

export function getBankChecks(): BankIntegrityCheckRecord[] {
  return mergeById([], readList<BankIntegrityCheckRecord>(KEYS.bankChecks), (c) => c.id);
}

export function syncBankChecks() {
  return remoteSync<BankIntegrityCheckRecord>("bank_integrity_checks", KEYS.bankChecks, (c) => c.id).then(
    () => getBankChecks(),
  );
}

export function saveBankCheck(input: Omit<BankIntegrityCheckRecord, "id" | "created_at">): BankIntegrityCheckRecord {
  const record: BankIntegrityCheckRecord = { ...input, id: makeId("bic"), created_at: new Date().toISOString() };
  writeList(KEYS.bankChecks, [record, ...readList<BankIntegrityCheckRecord>(KEYS.bankChecks)]);
  remoteInsert("bank_integrity_checks", record as unknown as Record<string, unknown>);
  return record;
}

export function getSupportTickets(): SupportTicketRecord[] {
  return mergeById([], readList<SupportTicketRecord>(KEYS.tickets), (t) => t.id);
}

export function syncSupportTickets() {
  return remoteSync<SupportTicketRecord>("support_tickets", KEYS.tickets, (t) => t.id).then(
    () => getSupportTickets(),
  );
}

export function saveSupportTicket(
  input: Omit<SupportTicketRecord, "id" | "created_at" | "status">,
): SupportTicketRecord {
  const record: SupportTicketRecord = {
    ...input,
    id: `TKT-${new Date().getFullYear()}-${randomDigits(5)}`,
    status: "open",
    created_at: new Date().toISOString(),
  };
  writeList(KEYS.tickets, [record, ...readList<SupportTicketRecord>(KEYS.tickets)]);
  remoteInsert("support_tickets", record as unknown as Record<string, unknown>);
  return record;
}

export function formatMoney(value: number) {
  return formatRwf(value);
}

export function makeReference(prefix: string) {
  return `INZ-${prefix}-${randomDigits(6)}`;
}

export function computeRisk(score: number, streakMonths: number): {
  riskLevel: RiskLevel;
  recommendedAdvanceMonths: number;
} {
  if (score >= 900 && streakMonths >= 12) return { riskLevel: "Low", recommendedAdvanceMonths: 0 };
  if (score >= 750) return { riskLevel: "Moderate", recommendedAdvanceMonths: 1 };
  return { riskLevel: "High", recommendedAdvanceMonths: 3 };
}

export function computeAffordability(loanAmountRwf: number, monthlyRentRwf: number) {
  const r = 0.18 / 12;
  const n = 36;
  const emi = loanAmountRwf > 0
    ? Math.round((loanAmountRwf * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1))
    : 0;
  const debtToRentPct = monthlyRentRwf > 0 ? Math.round((emi / monthlyRentRwf) * 100) : 100;
  const affordability: BankIntegrityCheckRecord["affordability"] =
    debtToRentPct <= 60 ? "Affordable" : debtToRentPct <= 90 ? "Stretch" : "High Risk";
  return { emi, debtToRentPct, affordability };
}

export function makeInvitationToken(name: string): string {
  const surname = name.trim().split(/\s+/).pop() ?? "TEN";
  const letters = surname.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "TEN";
  const existing = new Set(getInvitations().map((i) => i.token.toUpperCase()));
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const token = `INV-${900 + attempt * 13 + randomDigits(2)}-${letters}`;
    if (!existing.has(token)) return token;
  }
  return `INV-${randomDigits(4)}-${letters}`;
}
