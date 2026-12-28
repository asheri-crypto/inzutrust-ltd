"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy, Plus } from "lucide-react";
import { EscrowTracker } from "@/components/EscrowTracker";
import { FeeLedgerPanel } from "@/components/FeeLedgerPanel";
import { GraceCountdownBanner } from "@/components/GraceCountdownBanner";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { ShareLinks } from "@/components/ShareLinks";
import { useAppContext } from "@/context/AppContext";
import {
  fetchRows,
  formatRwf,
  insertRow,
  makeCode,
  updateRow,
  type LeaseRow,
  type PaymentRow,
  type PropertyRow,
  type TenantInvitationRow,
  type UnitRow,
  type UserRow,
} from "@/lib/data";

export default function OwnerControlCenterPage() {
  const { t, activeUser } = useAppContext();
  const [properties, setProperties] = useState<PropertyRow[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [invitations, setInvitations] = useState<TenantInvitationRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState("none");
  const [propertyName, setPropertyName] = useState("");
  const [district, setDistrict] = useState("Gasabo");
  const [sector, setSector] = useState("Kicukiro");
  const [unitNumber, setUnitNumber] = useState("");
  const [rent, setRent] = useState("");
  const [serviceCharge, setServiceCharge] = useState("0");
  const [tenantPhone, setTenantPhone] = useState("");
  const [tenantNationalId, setTenantNationalId] = useState("");

  const load = async () => {
    if (!activeUser) return;
    const results = await Promise.all([
      fetchRows<PropertyRow>("properties", { eq: { owner_id: activeUser.id } }),
      fetchRows<UnitRow>("units", { limit: 500 }),
      fetchRows<LeaseRow>("leases", { eq: { owner_id: activeUser.id }, order: ["created_at", { ascending: false }] }),
      fetchRows<PaymentRow>("payments", { limit: 500 }),
      fetchRows<TenantInvitationRow>("tenant_invitations", { eq: { owner_id: activeUser.id }, order: ["created_at", { ascending: false }] }),
      fetchRows<UserRow>("users", { limit: 500 }),
    ]);
    setProperties(results[0].rows);
    setUnits(results[1].rows);
    setLeases(results[2].rows);
    setPayments(results[3].rows);
    setInvitations(results[4].rows);
    setUsers(results[5].rows);
    setError(results.map((r) => r.error).find(Boolean) ?? null);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!activeUser) return;
      const results = await Promise.all([
        fetchRows<PropertyRow>("properties", { eq: { owner_id: activeUser.id } }),
        fetchRows<UnitRow>("units", { limit: 500 }),
        fetchRows<LeaseRow>("leases", { eq: { owner_id: activeUser.id }, order: ["created_at", { ascending: false }] }),
        fetchRows<PaymentRow>("payments", { limit: 500 }),
        fetchRows<TenantInvitationRow>("tenant_invitations", { eq: { owner_id: activeUser.id }, order: ["created_at", { ascending: false }] }),
        fetchRows<UserRow>("users", { limit: 500 }),
      ]);
      if (!active) return;
      setProperties(results[0].rows);
      setUnits(results[1].rows);
      setLeases(results[2].rows);
      setPayments(results[3].rows);
      setInvitations(results[4].rows);
      setUsers(results[5].rows);
      setError(results.map((r) => r.error).find(Boolean) ?? null);
    })();
    return () => { active = false; };
  }, [activeUser]);

  const ownerUnits = units.filter((u) => properties.some((p) => p.id === u.property_id));
  const ownerPayments = payments.filter((p) => leases.some((l) => l.id === p.lease_id));
  const collected = ownerPayments.reduce(
    (sum, p) => sum + ((leases.find((l) => l.id === p.lease_id)?.monthly_rent_rwf ?? 0) + p.platform_fee_rwf),
    0,
  );
  const inviteCode = activeUser?.owner_invite_code ?? "OWN-RW-PENDING";
  const inviteUrl = typeof window !== "undefined" ? `${window.location.origin}/kyc?mode=register&role=tenant&owner=${encodeURIComponent(inviteCode)}` : `https://inzutrust.rw/kyc?owner=${inviteCode}`;
  const activeLease = leases.find((l) => l.status === "active") ?? leases[0] ?? null;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const createProperty = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeUser || !propertyName.trim()) return;
    setBusy(true);
    const { error: insertError } = await insertRow<PropertyRow>("properties", {
      owner_id: activeUser.id,
      building_name: propertyName.trim(),
      district: district.trim(),
      sector: sector.trim(),
    });
    setBusy(false);
    if (insertError) { setError(insertError); return; }
    setPropertyName("");
    setNotice(t("props.createdProperty"));
    setForm("none");
    await load();
  };

  const createUnit = async (event: FormEvent) => {
    event.preventDefault();
    const property = properties[0];
    if (!property || !unitNumber.trim()) return;
    setBusy(true);
    const { error: insertError } = await insertRow<UnitRow>("units", {
      property_id: property.id,
      unit_number: unitNumber.trim(),
      unit_type: "Apartment",
      monthly_rent_rwf: Math.max(0, Number(rent) || 0),
      service_charge_rwf: Math.max(0, Number(serviceCharge) || 0),
      status: "vacant",
    });
    setBusy(false);
    if (insertError) { setError(insertError); return; }
    setUnitNumber("");
    setNotice(t("props.createdUnit"));
    setForm("none");
    await load();
  };

  const createInvitation = async (event: FormEvent) => {
    event.preventDefault();
    const unit = ownerUnits[0];
    if (!activeUser || !unit || !tenantPhone.trim() || !tenantNationalId.trim()) return;
    setBusy(true);
    const { error: insertError } = await insertRow<TenantInvitationRow>("tenant_invitations", {
      owner_id: activeUser.id,
      unit_id: unit.id,
      owner_invite_code: inviteCode,
      invite_token: makeCode("INV", 6),
      status: "pending",
      monthly_rent_rwf: unit.monthly_rent_rwf,
      tenant_phone: tenantPhone.trim(),
      tenant_national_id: tenantNationalId.replace(/\D/g, ""),
    });
    setBusy(false);
    if (insertError) { setError(insertError); return; }
    setTenantPhone("");
    setTenantNationalId("");
    setNotice(t("owner3.inviteCreated"));
    setForm("none");
    await load();
  };

  const createLease = async () => {
    const unit = ownerUnits.find((u) => u.status === "vacant") ?? ownerUnits[0];
    const tenant = users.find((u) => !u.owner_invite_code);
    if (!activeUser || !unit || !tenant) return;
    setBusy(true);
    const today = new Date();
    const nextYear = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());
    const { error: insertError } = await insertRow<LeaseRow>("leases", {
      owner_id: activeUser.id,
      tenant_id: tenant.id,
      unit_id: unit.id,
      business_name: null,
      lease_ref: makeCode("LS", 6),
      status: "active",
      due_day_of_month: 5,
      grace_period_days: 3,
      advance_months: 0,
      monthly_rent_rwf: unit.monthly_rent_rwf,
      service_charge_rwf: unit.service_charge_rwf,
      deposit_rwf: unit.monthly_rent_rwf,
      start_date: today.toISOString().slice(0, 10),
      end_date: nextYear.toISOString().slice(0, 10),
      tenant_signed_at: null,
      owner_signed_at: new Date().toISOString(),
    });
    setBusy(false);
    if (insertError) { setError(insertError); return; }
    await updateUnitStatus(unit.id);
    setNotice(t("check.saved"));
    await load();
  };

  const updateUnitStatus = async (unitId: string) => {
    await updateRow<UnitRow>("units", unitId, { status: "occupied" });
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        eyebrow={t("owner3.eyebrow")}
        title={t("owner3.title")}
        subtitle={t("owner3.subtitle")}
        actions={
          <button
            type="button"
            onClick={() => setForm(form === "property" ? "none" : "property")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-3.5 py-2.5 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("props.addProperty")}
          </button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => void load()} />}
      {notice && <p className="mb-4 rounded-xl border border-emerald-trust/30 bg-accent-soft/50 px-4 py-2.5 text-xs font-semibold text-emerald-trust">{notice}</p>}
      <GraceCountdownBanner lease={activeLease} />

      <section className="executive-card mb-5 flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="font-mono text-[0.64rem] uppercase tracking-[0.2em] text-emerald-trust">{t("share.inviteTitle")}</p>
          <h2 className="mt-1 font-display text-xl font-extrabold tracking-wider text-ink">{inviteCode}</h2>
          <p className="mt-1 max-w-xl text-xs text-ink-muted">{t("owner.inviteHint")} · {inviteUrl}</p>
        </div>
        <div className="flex flex-col items-start gap-2">
          <ShareLinks kind="invite" code={inviteCode} url={inviteUrl} />
          <button
            type="button"
            onClick={() => void copyInvite()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-trust"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? t("common.copied") : t("owner.copyLink")}
          </button>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("owner3.kpiUnits")} value={String(ownerUnits.length)} hint={`${properties.length} properties`} />
        <StatCard label={t("owner3.occupied")} value={String(ownerUnits.filter((u) => u.status === "occupied").length)} accent="gold" />
        <StatCard label={t("owner3.kpiCollected")} value={formatRwf(collected)} />
        <StatCard label={t("owner3.pendingCount")} value={String(invitations.filter((i) => i.status === "pending").length)} accent="neutral" />
      </div>

      {form !== "none" && (
        <form
          onSubmit={(e) => void (form === "property" ? createProperty(e) : form === "unit" ? createUnit(e) : createInvitation(e))}
          className="executive-card mt-5 space-y-3 p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-ink">
              {form === "property" ? t("props.createProperty") : form === "unit" ? t("props.addUnit") : t("owner3.registerTenant")}
            </h2>
            <button type="button" onClick={() => setForm("none")} className="text-xs font-semibold text-ink-muted">{t("common.cancel")}</button>
          </div>
          {form === "property" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <input required value={propertyName} onChange={(e) => setPropertyName(e.target.value)} placeholder={t("props.propertyName")} className="rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
              <input required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder={t("props.district")} className="rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
              <input required value={sector} onChange={(e) => setSector(e.target.value)} placeholder="Sector" className="rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
            </div>
          )}
          {form === "unit" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <input required value={unitNumber} onChange={(e) => setUnitNumber(e.target.value)} placeholder={t("props.unitCode")} className="rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
              <input required type="number" min={0} value={rent} onChange={(e) => setRent(e.target.value)} placeholder={t("props.monthlyRent")} className="rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
              <input type="number" min={0} value={serviceCharge} onChange={(e) => setServiceCharge(e.target.value)} placeholder={t("props.serviceCharge")} className="rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
            </div>
          )}
          {form === "invite" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <input required type="tel" value={tenantPhone} onChange={(e) => setTenantPhone(e.target.value)} placeholder={t("owner.phone")} className="rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
              <input required inputMode="numeric" maxLength={16} value={tenantNationalId} onChange={(e) => setTenantNationalId(e.target.value.replace(/\D/g, ""))} placeholder={t("owner.nationalId16")} className="rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink" />
            </div>
          )}
          <button type="submit" disabled={busy} className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
            {t("common.save")}
          </button>
        </form>
      )}

      {!properties.length ? (
        <div className="mt-5">
          <EmptyState
            title={t("empty.properties")}
            body={t("empty.propertiesBody")}
            action={
              <button type="button" onClick={() => setForm("property")} className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">
                {t("props.createProperty")}
              </button>
            }
          />
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => setForm("unit")} className="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink">+ {t("props.addUnit")}</button>
          <button type="button" onClick={() => setForm("invite")} className="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink">+ {t("owner3.registerTenant")}</button>
          {ownerUnits.length > 0 && users.some((u) => !u.owner_invite_code) && (
            <button type="button" disabled={busy} onClick={() => void createLease()} className="rounded-xl border border-emerald-trust/40 bg-accent-soft/50 px-3.5 py-2 text-xs font-semibold text-emerald-trust">
              + Create live lease
            </button>
          )}
          <Link href="/owner/properties" className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink">
            {t("nav.properties")} <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      <EscrowTracker leases={leases} />
      <FeeLedgerPanel scope={{ owner_lease_ids: leases.map((l) => l.id) }} scopeLabel={`Owner fee ledger · ${activeUser?.full_name ?? ""}`} />

      {!!invitations.length && (
        <section className="executive-card mt-5 p-5">
          <h2 className="font-display text-base font-bold text-ink">{t("owner3.invitationsLedger")}</h2>
          <div className="mt-3 space-y-2">
            {invitations.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/50 px-3.5 py-2.5 text-xs">
                <div>
                  <span className="font-mono font-bold text-ink">{inv.invite_token}</span>
                  <span className="ml-3 text-ink-muted">{inv.tenant_phone} · {formatRwf(inv.monthly_rent_rwf)}</span>
                </div>
                <span className="font-semibold uppercase text-emerald-trust">{inv.status}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
