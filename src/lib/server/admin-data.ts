import {
  BANK_INTEGRITY_FEE_RWF,
  RENT_VERIFICATION_FEE_RWF,
  TENANT_SCREENING_FEE_RWF,
  isPaymentVerified,
  type BankIntegrityCheckRow,
  type FinancialInstitutionRow,
  type LeaseRow,
  type PassportCheckRow,
  type PaymentRow,
  type PropertyRow,
  type TrustScoreRow,
  type UnitRow,
  type UserRow,
} from "@/lib/data";
import { getServerSupabase } from "@/lib/server/config";
import { insertDoc, listDocs, updateDoc } from "@/lib/server/store";

const DISTRICTS = ["Gasabo", "Kicukiro", "Nyarugenge"] as const;
const COMMERCIAL_CATEGORIES = new Set(["commercial", "plaza", "mall", "shopping_center", "commercial_plaza"]);
const SHOP_UNIT_TYPES = new Set(["shop", "office", "retail", "stall", "kiosk", "commercial"]);

export interface DistrictBreakdown {
  district: string;
  residential_properties: number;
  commercial_plazas: number;
  units: number;
  shops: number;
}

export interface AdminPartnerRow {
  id: string;
  institution_name: string;
  institution_type: string | null;
  branch_name: string | null;
  verified: boolean;
  verified_at: string | null;
  verified_by: string | null;
}

export interface AdminSeriesPoint {
  date: string;
  new_users: number;
  transactions: number;
  earned_rwf: number;
}

export interface AdminOverview {
  generatedAt: string;
  series: {
    daily: AdminSeriesPoint[];
    totals: { users: number; transactions: number; earned_rwf: number };
  };
  users: {
    total: number;
    tenants: number;
    residential_landlords: number;
    commercial_plaza_owners: number;
    bank_partners: number;
  };
  properties: {
    total: number;
    residential: number;
    commercial: number;
    units: number;
    shops: number;
    byDistrict: DistrictBreakdown[];
  };
  rent: {
    verified_payments: number;
    verified_rent_volume_rwf: number;
  };
  revenue: {
    payment_fee_each_rwf: number;
    payment_fees_rwf: number;
    tenant_check_fee_each_rwf: number;
    tenant_checks_rwf: number;
    bank_check_fee_each_rwf: number;
    bank_checks_rwf: number;
    total_rwf: number;
  };
  trust: {
    scored_users: number;
    average_score: number;
    gold: number;
    silver: number;
    bronze: number;
    high_risk: number;
    bank_integrity_certificates: number;
  };
  partners: AdminPartnerRow[];
  errors: string[];
}

function isRealUser(u: UserRow): boolean {
  return u.full_name?.trim() !== "SYS-IGNORE" && !String(u.email ?? "").startsWith("SYS-IGNORE");
}

function isCommercialProperty(p: PropertyRow): boolean {
  return COMMERCIAL_CATEGORIES.has(String(p.property_category ?? "").toLowerCase());
}

export async function loadAdminOverview(): Promise<AdminOverview> {
  const db = getServerSupabase();
  const errors: string[] = [];

  const [usersRes, propertiesRes, unitsRes, leasesRes, paymentsRes, scoresRes, screeningRes, bankRes, institutionsRes, partnerDocsRes] = await Promise.all([
    db.from("users").select("*").limit(5000),
    db.from("properties").select("*").limit(5000),
    db.from("units").select("*").limit(5000),
    db.from("leases").select("*").limit(5000),
    db.from("payments").select("*").limit(5000),
    db.from("trust_scores").select("*").limit(5000),
    db.from("passport_checks").select("*").limit(5000),
    db.from("bank_integrity_checks").select("*").limit(5000),
    db.from("financial_institutions").select("*").limit(5000),
    listDocs<{ verified?: boolean; verified_at?: string; verified_by?: string }>("partner"),
  ]);

  const queryResults = [usersRes, propertiesRes, unitsRes, leasesRes, paymentsRes, scoresRes, screeningRes, bankRes, institutionsRes];
  for (const res of queryResults) {
    if (res.error) errors.push(res.error.message);
  }
  if (partnerDocsRes.error) errors.push(partnerDocsRes.error);

  const users = ((usersRes.data ?? []) as UserRow[]).filter(isRealUser);
  const properties = (propertiesRes.data ?? []) as PropertyRow[];
  const units = (unitsRes.data ?? []) as UnitRow[];
  const leases = (leasesRes.data ?? []) as LeaseRow[];
  const payments = (paymentsRes.data ?? []) as PaymentRow[];
  const marketUsers = users.filter((u) => !["super_admin", "developer", "bank"].includes(String(u.role_default ?? "")));
  const marketUserIds = new Set(marketUsers.map((u) => u.id));
  const scores = ((scoresRes.data ?? []) as TrustScoreRow[]).filter((s) => marketUserIds.has(s.user_id));
  const screenings = (screeningRes.data ?? []) as PassportCheckRow[];
  const bankChecks = (bankRes.data ?? []) as BankIntegrityCheckRow[];
  const institutions = (institutionsRes.data ?? []) as FinancialInstitutionRow[];

  const propertyById = new Map(properties.map((p) => [p.id, p]));
  const leaseById = new Map(leases.map((l) => [l.id, l]));
  const partnerByInstitution = new Map(
    partnerDocsRes.docs
      .filter((d) => d.status !== "deleted")
      .map((d) => [d.ref, d.data] as const),
  );

  // User split: tenant / residential landlord / commercial plaza owner / bank partner.
  let tenants = 0;
  let residentialLandlords = 0;
  let commercialPlazaOwners = 0;
  for (const u of users) {
    if (u.role_default === "super_admin" || u.role_default === "developer" || u.role_default === "bank") continue;
    const owned = properties.filter((p) => p.owner_id === u.id);
    if (owned.some(isCommercialProperty)) commercialPlazaOwners += 1;
    else if (u.owner_invite_code || u.role_default === "owner") residentialLandlords += 1;
    else tenants += 1;
  }
  const bankPartners = institutions.length + users.filter((u) => u.role_default === "bank").length;

  // District coverage for properties, residential units and commercial shops.
  const districts = Array.from(new Set([...DISTRICTS, ...properties.map((p) => String(p.district ?? "")).filter(Boolean)]));
  const byDistrict: DistrictBreakdown[] = districts.map((district) => {
    const inDistrict = properties.filter((p) => p.district === district);
    const districtPropertyIds = new Set(inDistrict.map((p) => p.id));
    const districtUnits = units.filter((u) => districtPropertyIds.has(u.property_id));
    return {
      district,
      residential_properties: inDistrict.filter((p) => !isCommercialProperty(p)).length,
      commercial_plazas: inDistrict.filter(isCommercialProperty).length,
      units: districtUnits.length,
      shops: districtUnits.filter((u) => SHOP_UNIT_TYPES.has(String(u.unit_type ?? "").toLowerCase()) || isCommercialProperty(propertyById.get(u.property_id) as PropertyRow)).length,
    };
  });

  const verifiedPayments = payments.filter((p) => isPaymentVerified(p));
  let verifiedRentVolume = 0;
  let paymentFees = 0;
  for (const p of verifiedPayments) {
    const lease = leaseById.get(p.lease_id);
    const fallbackRent = lease ? Number(lease.monthly_rent_rwf) + Number(lease.service_charge_rwf) : 0;
    const rawRent = p.rent_amount_paid_rwf ?? (Number(p.total_paid_rwf) - Number(p.platform_fee_rwf));
    const rent = Number(rawRent) || fallbackRent;
    verifiedRentVolume += rent;
    paymentFees += Number(p.platform_fee_rwf ?? RENT_VERIFICATION_FEE_RWF) || 0;
  }

  const tenantChecksRwf = screenings.reduce(
    (sum, c) => sum + (Number(c.screening_fee_rwf) || TENANT_SCREENING_FEE_RWF),
    0,
  );
  const bankChecksRwf = bankChecks.reduce(
    (sum, c) => sum + (Number((c as BankIntegrityCheckRow & { check_fee_rwf?: number }).check_fee_rwf) || BANK_INTEGRITY_FEE_RWF),
    0,
  );

  const avgScore = scores.length
    ? Math.round((scores.reduce((sum, s) => sum + Number(s.total_score || 0), 0) / scores.length) * 10) / 10
    : 0;
  const tierCounts = { gold: 0, silver: 0, bronze: 0, high_risk: 0 };
  for (const s of scores) {
    const key = String(s.tier ?? "").toLowerCase();
    if (key === "gold") tierCounts.gold += 1;
    else if (key === "silver") tierCounts.silver += 1;
    else if (key.includes("risk")) tierCounts.high_risk += 1;
    else tierCounts.bronze += 1;
  }

  // Simple 14-day live progress series: new users, recorded transactions and platform earnings.
  const dayKeys: string[] = [];
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(todayUtc.getTime() - i * 86_400_000);
    dayKeys.push(d.toISOString().slice(0, 10));
  }
  const buckets = new Map<string, AdminSeriesPoint>(
    dayKeys.map((date) => [date, { date, new_users: 0, transactions: 0, earned_rwf: 0 }]),
  );
  const bucketOf = (iso: string | null | undefined) => {
    if (!iso) return null;
    return buckets.get(String(iso).slice(0, 10)) ?? null;
  };
  for (const u of users) {
    const b = bucketOf(u.created_at);
    if (b) b.new_users += 1;
  }
  for (const p of payments) {
    const b = bucketOf(p.created_at);
    if (b) {
      b.transactions += 1;
      if (isPaymentVerified(p)) b.earned_rwf += Number(p.platform_fee_rwf ?? 0) || 0;
    }
  }
  for (const c of screenings) {
    const b = bucketOf(c.created_at);
    if (b) {
      b.transactions += 1;
      b.earned_rwf += Number(c.screening_fee_rwf) || 0;
    }
  }
  for (const c of bankChecks) {
    const b = bucketOf(c.created_at);
    if (b) {
      b.transactions += 1;
      b.earned_rwf += Number((c as BankIntegrityCheckRow & { check_fee_rwf?: number }).check_fee_rwf) || BANK_INTEGRITY_FEE_RWF;
    }
  }
  const daily = dayKeys.map((d) => buckets.get(d) as AdminSeriesPoint);

  const partners: AdminPartnerRow[] = institutions.map((inst) => {
    const meta = partnerByInstitution.get(inst.id);
    return {
      id: inst.id,
      institution_name: inst.institution_name,
      institution_type: inst.institution_type,
      branch_name: inst.branch_name,
      verified: Boolean(meta?.verified),
      verified_at: meta?.verified_at ?? null,
      verified_by: meta?.verified_by ?? null,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    series: {
      daily,
      totals: {
        users: tenants + residentialLandlords + commercialPlazaOwners + bankPartners,
        transactions: payments.length + screenings.length + bankChecks.length,
        earned_rwf: Math.round(paymentFees + tenantChecksRwf + bankChecksRwf),
      },
    },
    users: {
      total: tenants + residentialLandlords + commercialPlazaOwners + bankPartners,
      tenants,
      residential_landlords: residentialLandlords,
      commercial_plaza_owners: commercialPlazaOwners,
      bank_partners: bankPartners,
    },
    properties: {
      total: properties.length,
      residential: properties.filter((p) => !isCommercialProperty(p)).length,
      commercial: properties.filter(isCommercialProperty).length,
      units: units.length,
      shops: units.filter((u) => SHOP_UNIT_TYPES.has(String(u.unit_type ?? "").toLowerCase()) || isCommercialProperty(propertyById.get(u.property_id) as PropertyRow)).length,
      byDistrict,
    },
    rent: {
      verified_payments: verifiedPayments.length,
      verified_rent_volume_rwf: Math.round(verifiedRentVolume),
    },
    revenue: {
      payment_fee_each_rwf: RENT_VERIFICATION_FEE_RWF,
      payment_fees_rwf: Math.round(paymentFees),
      tenant_check_fee_each_rwf: TENANT_SCREENING_FEE_RWF,
      tenant_checks_rwf: Math.round(tenantChecksRwf),
      bank_check_fee_each_rwf: BANK_INTEGRITY_FEE_RWF,
      bank_checks_rwf: Math.round(bankChecksRwf),
      total_rwf: Math.round(paymentFees + tenantChecksRwf + bankChecksRwf),
    },
    trust: {
      scored_users: scores.length,
      average_score: avgScore,
      ...tierCounts,
      bank_integrity_certificates: bankChecks.filter((c) => Boolean(c.verification_ref)).length || bankChecks.length,
    },
    partners,
    errors,
  };
}

export async function setPartnerVerification(input: {
  institutionId: string;
  verified: boolean;
  actorName: string;
}): Promise<{ partner: AdminPartnerRow | null; error: string | null }> {
  const db = getServerSupabase();
  const { data, error } = await db.from("financial_institutions").select("*").eq("id", input.institutionId).maybeSingle();
  if (error) return { partner: null, error: error.message };
  if (!data) return { partner: null, error: "Partner institution not found." };
  const inst = data as FinancialInstitutionRow;
  const verifiedAt = input.verified ? new Date().toISOString() : null;
  const nextData = { verified: input.verified, verified_at: verifiedAt, verified_by: input.verified ? input.actorName : null };
  const existing = await listDocs<{ verified?: boolean; verified_at?: string; verified_by?: string }>("partner", { ref: inst.id });
  const doc = existing.docs.find((d) => d.status !== "deleted") ?? null;
  if (doc) {
    const { error: updErr } = await updateDoc("partner", doc.id, {
      status: input.verified ? "verified" : "unverified",
      data: nextData,
    });
    if (updErr) return { partner: null, error: updErr };
  } else {
    const { error: insErr } = await insertDoc({
      collection: "partner",
      userId: "",
      ref: inst.id,
      status: input.verified ? "verified" : "unverified",
      data: nextData,
    });
    if (insErr) return { partner: null, error: insErr };
  }
  return {
    partner: {
      id: inst.id,
      institution_name: inst.institution_name,
      institution_type: inst.institution_type,
      branch_name: inst.branch_name,
      verified: input.verified,
      verified_at: verifiedAt,
      verified_by: nextData.verified_by,
    },
    error: null,
  };
}
