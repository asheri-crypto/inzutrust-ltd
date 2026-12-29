"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy, Plus, ShieldCheck, X } from "lucide-react";
import { EscrowTracker } from "@/components/EscrowTracker";
import { FeeLedgerPanel } from "@/components/FeeLedgerPanel";
import { GraceCountdownBanner } from "@/components/GraceCountdownBanner";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { ShareLinks } from "@/components/ShareLinks";
import { useAppContext } from "@/context/AppContext";
import { unitTypeTranslationKey } from "@/lib/i18n";
import { localizePaymentInstructions, paymentMethodTranslationKey, statusTranslationKey } from "@/lib/ui-labels";
import { apiFetch } from "@/lib/auth";
import { downloadPaymentReceiptPdf, resolveReceiptLifecycle } from "@/lib/production-pdf";
import {
  formatRwf,
  insertRow,
  isPaymentVerified,
  type LeaseRow,
  type PaymentRow,
  type PropertyRow,
  type TenantInvitationRow,
  type UnitRow,
  type UserRow,
} from "@/lib/data";

interface EnrichedPayment extends PaymentRow {
  lifecycle_status?: string;
  meta?: { instructions?: string; mode?: string } | null;
}

type InvitationWithUnit = TenantInvitationRow & { unit_number?: string };

const inputClass = "w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-emerald-trust focus:outline-none";
const labelClass = "mb-1 block text-xs font-semibold text-ink-muted";
const DISTRICTS = ["Gasabo", "Kicukiro", "Nyarugenge"];
const UNIT_TYPES = [
  { value: "apartment", label: "Apartment" },
  { value: "house", label: "House" },
  { value: "shop", label: "Shop" },
  { value: "office", label: "Office" },
  { value: "stall", label: "Stall" },
];

function defaultDates() {
  const start = new Date();
  const end = new Date(Date.UTC(start.getFullYear() + 1, start.getMonth(), start.getDate()));
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

export default function OwnerControlCenterPage() {
  const { t, language, activeUser, refresh } = useAppContext();
  const dates = defaultDates();
  const [properties, setProperties] = useState<PropertyRow[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [payments, setPayments] = useState<EnrichedPayment[]>([]);
  const [invitations, setInvitations] = useState<InvitationWithUnit[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [form, setForm] = useState<"none" | "property" | "unit" | "lease" | "invite">("none");

  const [propertyName, setPropertyName] = useState("");
  const [propertyCategory, setPropertyCategory] = useState("residential");
  const [district, setDistrict] = useState("Gasabo");
  const [sector, setSector] = useState("");

  const [unitPropertyId, setUnitPropertyId] = useState("");
  const [unitNumber, setUnitNumber] = useState("");
  const [unitType, setUnitType] = useState("apartment");
  const [unitRent, setUnitRent] = useState("");
  const [unitService, setUnitService] = useState("0");

  // Full lease creation form
  const [leaseUnitId, setLeaseUnitId] = useState("");
  const [leaseTenantPhone, setLeaseTenantPhone] = useState("");
  const [leaseRent, setLeaseRent] = useState("");
  const [leaseService, setLeaseService] = useState("");
  const [leaseDeposit, setLeaseDeposit] = useState("");
  const [leaseDueDay, setLeaseDueDay] = useState("5");
  const [leaseGrace, setLeaseGrace] = useState("3");
  const [leaseAdvance, setLeaseAdvance] = useState("1");
  const [leaseStart, setLeaseStart] = useState(dates.start);
  const [leaseEnd, setLeaseEnd] = useState(dates.end);

  // Invitation form with custom terms
  const [invUnitId, setInvUnitId] = useState("");
  const [invFullName, setInvFullName] = useState("");
  const [invPhone, setInvPhone] = useState("");
  const [invNid, setInvNid] = useState("");
  const [invRent, setInvRent] = useState("");
  const [invService, setInvService] = useState("");
  const [invDeposit, setInvDeposit] = useState("");
  const [invDueDay, setInvDueDay] = useState("5");
  const [invGrace, setInvGrace] = useState("3");
  const [invAdvance, setInvAdvance] = useState("1");
  const [invStart, setInvStart] = useState(dates.start);
  const [invEnd, setInvEnd] = useState(dates.end);
  const [latestInviteToken, setLatestInviteToken] = useState<string | null>(null);

  const [txRefs, setTxRefs] = useState<Record<string, string>>({});
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!activeUser) return;
    try {
      const [lRes, pRes, iRes] = await Promise.all([
        apiFetch<{ leases: LeaseRow[]; units: UnitRow[]; properties: PropertyRow[]; users: UserRow[] }>("/api/leases"),
        apiFetch<{ payments: EnrichedPayment[] }>("/api/payments"),
        apiFetch<{ invitations: InvitationWithUnit[] }>("/api/invites"),
      ]);
      const ownProps = lRes.properties.filter((p) => p.owner_id === activeUser.id);
      setProperties(ownProps);
      setUnits(lRes.units.filter((u) => ownProps.some((p) => p.id === u.property_id)));
      setLeases(lRes.leases);
      setPayments(pRes.payments);
      setInvitations(iRes.invitations);
      setUsers(lRes.users);
      setUnitPropertyId((prev) => (prev && ownProps.some((p) => p.id === prev) ? prev : ownProps[0]?.id ?? ""));
      setLeaseUnitId((prev) => (prev && lRes.units.some((u) => u.id === prev) ? prev : lRes.units.find((u) => u.status === "vacant")?.id ?? lRes.units[0]?.id ?? ""));
      setInvUnitId((prev) => (prev && lRes.units.some((u) => u.id === prev) ? prev : lRes.units.find((u) => u.status === "vacant")?.id ?? lRes.units[0]?.id ?? ""));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.err.loadOwner"));
    }
  }, [activeUser, t]);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.resolve().then(() => (active ? load() : undefined));
    return () => { active = false; };
  }, [activeUser, load]);

  const fillUnitTerms = (unitId: string, target: "lease" | "invite") => {
    const u = units.find((x) => x.id === unitId);
    if (!u) return;
    if (target === "lease") {
      setLeaseUnitId(unitId);
      setLeaseRent(String(u.monthly_rent_rwf));
      setLeaseService(String(u.service_charge_rwf ?? 0));
      setLeaseDeposit(String(u.monthly_rent_rwf));
    } else {
      setInvUnitId(unitId);
      setInvRent(String(u.monthly_rent_rwf));
      setInvService(String(u.service_charge_rwf ?? 0));
      setInvDeposit(String(u.monthly_rent_rwf));
    }
  };

  const ownerPayments = payments.filter((p) => leases.some((l) => l.id === p.lease_id));
  const verifiedPayments = ownerPayments.filter((p) => isPaymentVerified(p));
  const pendingPayments = ownerPayments.filter((p) => resolveReceiptLifecycle(p) === "pending");
  const collected = verifiedPayments.reduce((sum, p) => sum + (Number(p.rent_amount_paid_rwf) || 0), 0);
  const inviteCode = activeUser?.owner_invite_code ?? "OWN-RW";
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const inviteUrl = `${origin}/kyc?mode=register&role=tenant`;
  const activeLease = leases.find((l) => l.status === "active") ?? leases[0] ?? null;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  };

  const createProperty = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeUser) return;
    setBusy(true);
    setError(null);
    const { error: insertError } = await insertRow<PropertyRow>("properties", {
      owner_id: activeUser.id,
      building_name: propertyName.trim(),
      property_category: propertyCategory,
      district,
      sector: sector.trim(),
    });
    setBusy(false);
    if (insertError) { setError(insertError); return; }
    setPropertyName("");
    setSector("");
    setNotice(t("props.createdProperty"));
    setForm("none");
    await load();
  };

  const createUnit = async (event: FormEvent) => {
    event.preventDefault();
    const propId = unitPropertyId || properties[0]?.id;
    if (!propId) { setError(t("ui.owner.createPropertyFirst")); return; }
    setBusy(true);
    setError(null);
    const { error: insertError } = await insertRow<UnitRow>("units", {
      property_id: propId,
      unit_number: unitNumber.trim(),
      unit_type: unitType,
      monthly_rent_rwf: Math.max(1, Math.round(Number(unitRent) || 0)),
      service_charge_rwf: Math.max(0, Math.round(Number(unitService) || 0)),
      status: "vacant",
    });
    setBusy(false);
    if (insertError) { setError(insertError); return; }
    setUnitNumber("");
    setUnitRent("");
    setNotice(t("props.createdUnit"));
    setForm("none");
    await load();
  };

  const createLease = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ lease: LeaseRow }>("/api/leases/create", {
        method: "POST",
        body: JSON.stringify({
          unit_id: leaseUnitId,
          tenant_phone: leaseTenantPhone,
          monthly_rent_rwf: Number(leaseRent) || undefined,
          service_charge_rwf: leaseService === "" ? undefined : Number(leaseService),
          deposit_rwf: leaseDeposit === "" ? undefined : Number(leaseDeposit),
          due_day_of_month: Number(leaseDueDay),
          grace_period_days: Number(leaseGrace),
          advance_months: Number(leaseAdvance),
          start_date: leaseStart,
          end_date: leaseEnd,
        }),
      });
      setNotice(t("ui.owner.noticeLeaseCreated", { lease: res.lease.lease_ref }));
      setLeaseTenantPhone("");
      setForm("none");
      await load();
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.err.createLease"));
    } finally {
      setBusy(false);
    }
  };

  const createInvitation = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ invite_token: string }>("/api/invites", {
        method: "POST",
        body: JSON.stringify({
          unit_id: invUnitId,
          tenant_full_name: invFullName,
          tenant_phone: invPhone,
          tenant_national_id: invNid,
          monthly_rent_rwf: Number(invRent) || undefined,
          service_charge_rwf: invService === "" ? undefined : Number(invService),
          deposit_rwf: invDeposit === "" ? undefined : Number(invDeposit),
          due_day_of_month: Number(invDueDay),
          grace_period_days: Number(invGrace),
          advance_months: Number(invAdvance),
          start_date: invStart,
          end_date: invEnd,
          business_name: invFullName.trim() ? undefined : undefined,
        }),
      });
      setLatestInviteToken(res.invite_token);
      setNotice(`${t("owner3.inviteCreated")} ${t("ui.owner.sendLinkTo", { name: invFullName })}`);
      setInvFullName("");
      setInvPhone("");
      setInvNid("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.err.createInvite"));
    } finally {
      setBusy(false);
    }
  };

  const confirmPayment = async (p: EnrichedPayment, action: "confirm" | "reject") => {
    setBusyPaymentId(p.id);
    setError(null);
    try {
      await apiFetch("/api/payments/confirm", {
        method: "POST",
        body: JSON.stringify(
          action === "reject"
            ? { payment_id: p.id, action: "reject", reason: rejectReasons[p.id]?.trim() || t("ui.owner.rejectDefaultReason") }
            : { payment_id: p.id, transaction_ref: txRefs[p.id]?.trim() || undefined },
        ),
      });
      setNotice(action === "confirm" ? t("ui.owner.noticePaymentConfirmed", { code: p.receipt_code }) : t("ui.owner.noticePaymentRejected", { code: p.receipt_code }));
      await load();
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.err.updatePayment"));
    } finally {
      setBusyPaymentId(null);
    }
  };

  const terminateLease = async (lease: LeaseRow) => {
    setBusy(true);
    try {
      await apiFetch("/api/leases/terminate", { method: "POST", body: JSON.stringify({ lease_id: lease.id }) });
      setNotice(t("ui.owner.noticeLeaseTerminated", { lease: lease.lease_ref }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.err.terminateLease"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        eyebrow={t("owner3.eyebrow")}
        title={t("owner3.title")}
        subtitle={t("owner3.subtitle")}
        actions={
          <>
            <button type="button" onClick={() => setForm(form === "property" ? "none" : "property")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-3.5 py-2.5 text-xs font-semibold text-white">
              <Plus className="h-3.5 w-3.5" /> {t("props.addProperty")}
            </button>
            <button type="button" onClick={() => setForm(form === "invite" ? "none" : "invite")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-trust/50 bg-accent-soft/50 px-3.5 py-2.5 text-xs font-semibold text-emerald-trust">
              + {t("owner3.registerTenant")}
            </button>
          </>
        }
      />
      {error && <ErrorBanner message={error} title={t("ui.common.actionNotice")} onRetry={() => void load()} />}
      {notice && <p className="mb-4 rounded-xl border border-emerald-trust/30 bg-accent-soft/50 px-4 py-2.5 text-xs font-semibold text-emerald-trust">{notice}</p>}
      <GraceCountdownBanner lease={activeLease} />

      {/* Pending payment confirmations */}
      <section className="executive-card mb-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[0.64rem] uppercase tracking-[0.2em] text-emerald-trust">{t("ui.owner.gateEyebrow")}</p>
            <h2 className="mt-1 font-display text-lg font-bold text-ink">{t("ui.owner.confirmPending", { count: String(pendingPayments.length) })}</h2>
            <p className="mt-1 text-xs text-ink-muted">{t("ui.owner.gateBody")}</p>
          </div>
        </div>
        {!pendingPayments.length ? (
          <p className="mt-4 rounded-xl border border-line bg-surface-muted/40 p-4 text-xs text-ink-muted">{t("ui.owner.noPending")}</p>
        ) : (
          <div className="mt-4 space-y-3">
            {pendingPayments.map((p) => {
              const lease = leases.find((l) => l.id === p.lease_id);
              const tenant = users.find((u) => u.id === p.tenant_id);
              const rentAmount = Number(p.rent_amount_paid_rwf ?? ((lease?.monthly_rent_rwf ?? 0) + (lease?.service_charge_rwf ?? 0)));
              return (
                <div key={p.id} className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono font-bold text-ink">{p.receipt_code} · {p.billing_month ?? "-"}</p>
                      <p className="mt-1 text-ink-muted">
                        {t("ui.owner.tenantLabel")} <strong className="text-ink">{tenant?.full_name ?? p.tenant_id}</strong> · {t("ui.common.lease")} {lease?.lease_ref} · {t(paymentMethodTranslationKey(p.payment_method))}
                      </p>
                      <p className="mt-1 font-mono font-semibold text-emerald-trust">
                        {formatRwf(rentAmount)} + {formatRwf(p.platform_fee_rwf)} {t("ui.owner.feeSuffix")}
                      </p>
                      {p.meta?.instructions && <p className="mt-1.5 max-w-2xl text-ink-muted">{localizePaymentInstructions(p.meta.instructions, p.meta, language, t)}</p>}
                    </div>
                    <span className="rounded-full bg-amber-500 px-2.5 py-1 text-[0.62rem] font-bold text-obsidian">{t("ui.owner.pendingConfirmation")}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <div className="min-w-[200px] flex-1">
                      <label className={labelClass}>{t("ui.owner.bankRef")}</label>
                      <input value={txRefs[p.id] ?? ""} onChange={(e) => setTxRefs((s) => ({ ...s, [p.id]: e.target.value }))}
                        placeholder={t("ui.pay.momoRefPlaceholder")} className={inputClass} />
                    </div>
                    <button type="button" disabled={busyPaymentId === p.id} onClick={() => void confirmPayment(p, "confirm")}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-trust px-3.5 py-2.5 font-semibold text-white disabled:opacity-50">
                      <ShieldCheck className="h-3.5 w-3.5" /> {t("ui.checklist.confirmPayment")}
                    </button>
                    <div className="min-w-[180px]">
                      <input value={rejectReasons[p.id] ?? ""} onChange={(e) => setRejectReasons((s) => ({ ...s, [p.id]: e.target.value }))}
                        placeholder={t("ui.pay.rejectReasonPlaceholder")} className={inputClass} />
                    </div>
                    <button type="button" disabled={busyPaymentId === p.id} onClick={() => void confirmPayment(p, "reject")}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 font-semibold text-red-500 disabled:opacity-50">
                      <X className="h-3.5 w-3.5" /> {t("ui.checklist.reject")}
                    </button>
                    <Link href={`/verify/${p.receipt_code}`} className="py-2.5 font-semibold text-emerald-trust underline">{t("ui.owner.checkOnline")}</Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("owner3.kpiUnits")} value={String(units.length)} hint={`${properties.length} properties`} />
        <StatCard label={t("owner3.occupied")} value={String(units.filter((u) => u.status === "occupied").length)} accent="gold" />
        <StatCard label={t("owner3.kpiCollected")} value={formatRwf(collected)} hint={t("ui.owner.collectedHint")} />
        <StatCard label={t("owner3.pendingCount")} value={String(invitations.length)} hint={t("ui.owner.pendingHint")} accent="neutral" />
      </div>

      {/* Quick action tabs */}
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={() => setForm(form === "unit" ? "none" : "unit")} disabled={!properties.length}
          className="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink disabled:opacity-40">+ {t("props.addUnit")}</button>
        <button type="button" onClick={() => setForm(form === "lease" ? "none" : "lease")} disabled={!units.length}
          className="rounded-xl border border-emerald-trust/40 bg-accent-soft/50 px-3.5 py-2 text-xs font-semibold text-emerald-trust disabled:opacity-40">
          + {t("ui.owner.createLeaseTab")}
        </button>
        <button type="button" onClick={() => setForm(form === "invite" ? "none" : "invite")} disabled={!units.length}
          className="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink disabled:opacity-40">+ {t("owner3.registerTenant")}</button>
        <Link href="/owner/properties" className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink">
          {t("nav.properties")} <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Forms */}
      {form !== "none" && (
        <div className="executive-card mt-4 p-5 sm:p-6">
          {form === "property" && (
            <form onSubmit={(e) => void createProperty(e)} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-ink">{t("props.createProperty")}</h3>
                <button type="button" onClick={() => setForm("none")} className="text-xs font-semibold text-ink-muted">{t("common.cancel")}</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div><label className={labelClass}>{t("props.propertyName")}</label><input required value={propertyName} onChange={(e) => setPropertyName(e.target.value)} className={inputClass} placeholder={t("ui.checklist.buildingName")} /></div>
                <div>
                  <label className={labelClass}>{t("ui.checklist.category")}</label>
                  <select value={propertyCategory} onChange={(e) => setPropertyCategory(e.target.value)} className={inputClass}>
                    <option value="residential">{t("ui.owner.residential")}</option><option value="commercial">{t("ui.owner.commercial")}</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>{t("props.district")}</label>
                  <select value={district} onChange={(e) => setDistrict(e.target.value)} className={inputClass}>
                    {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div><label className={labelClass}>{t("ui.checklist.sector")}</label><input required value={sector} onChange={(e) => setSector(e.target.value)} className={inputClass} placeholder={t("ui.checklist.sector")} /></div>
              </div>
              <button type="submit" disabled={busy} className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{t("common.save")}</button>
            </form>
          )}

          {form === "unit" && (
            <form onSubmit={(e) => void createUnit(e)} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-ink">{t("props.createUnit")}</h3>
                <button type="button" onClick={() => setForm("none")} className="text-xs font-semibold text-ink-muted">{t("common.cancel")}</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className={labelClass}>{t("ui.checklist.property")}</label>
                  <select value={unitPropertyId} onChange={(e) => setUnitPropertyId(e.target.value)} className={inputClass}>
                    {properties.map((p) => <option key={p.id} value={p.id}>{p.building_name}</option>)}
                  </select>
                </div>
                <div><label className={labelClass}>{t("props.unitCode")}</label><input required value={unitNumber} onChange={(e) => setUnitNumber(e.target.value)} className={inputClass} placeholder={t("ui.checklist.unitExample")} /></div>
                <div>
                  <label className={labelClass}>{t("ui.owner.unitType")}</label>
                  <select value={unitType} onChange={(e) => setUnitType(e.target.value)} className={inputClass}>
                    {UNIT_TYPES.map((u) => <option key={u.value} value={u.value}>{t(unitTypeTranslationKey(u.value))}</option>)}
                  </select>
                </div>
                <div><label className={labelClass}>{t("props.monthlyRent")} (RWF)</label><input required type="number" min={1} value={unitRent} onChange={(e) => setUnitRent(e.target.value)} className={inputClass} /></div>
                <div><label className={labelClass}>{t("props.serviceCharge")} (RWF)</label><input type="number" min={0} value={unitService} onChange={(e) => setUnitService(e.target.value)} className={inputClass} /></div>
              </div>
              <button type="submit" disabled={busy} className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{t("common.save")}</button>
            </form>
          )}

          {form === "lease" && (
            <form onSubmit={(e) => void createLease(e)} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-ink">{t("ui.owner.createFullLease")}</h3>
                  <p className="mt-0.5 text-xs text-ink-muted">{t("ui.owner.createLeaseDesc")}</p>
                </div>
                <button type="button" onClick={() => setForm("none")} className="text-xs font-semibold text-ink-muted">{t("common.cancel")}</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className={labelClass}>{t("ui.owner.unitLabel")}</label>
                  <select required value={leaseUnitId} onChange={(e) => fillUnitTerms(e.target.value, "lease")} className={inputClass}>
                    {units.map((u) => {
                      const pr = properties.find((p) => p.id === u.property_id);
                      return <option key={u.id} value={u.id}>{pr?.building_name} · {t("ui.doc.unit", { code: u.unit_number })} ({t(statusTranslationKey(u.status))})</option>;
                    })}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>{t("ui.owner.tenantPhoneLease")}</label>
                  <input required type="tel" value={leaseTenantPhone} onChange={(e) => setLeaseTenantPhone(e.target.value)} placeholder="+250 788 000 000" className={inputClass} />
                </div>
                <div><label className={labelClass}>{t("ui.owner.monthlyRent")}</label><input required type="number" min={1} value={leaseRent} onChange={(e) => setLeaseRent(e.target.value)} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.serviceCharge")}</label><input type="number" min={0} value={leaseService} onChange={(e) => setLeaseService(e.target.value)} placeholder="0" className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.securityDeposit")}</label><input type="number" min={0} value={leaseDeposit} onChange={(e) => setLeaseDeposit(e.target.value)} placeholder={t("ui.owner.defaultsOneMonth")} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.dueDayLease")}</label><input required type="number" min={1} max={28} value={leaseDueDay} onChange={(e) => setLeaseDueDay(e.target.value)} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.graceLease")}</label><input required type="number" min={0} max={15} value={leaseGrace} onChange={(e) => setLeaseGrace(e.target.value)} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.advanceUpfront")}</label><input required type="number" min={1} max={12} value={leaseAdvance} onChange={(e) => setLeaseAdvance(e.target.value)} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.startDate")}</label><input required type="date" value={leaseStart} onChange={(e) => setLeaseStart(e.target.value)} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.endDate")}</label><input required type="date" value={leaseEnd} onChange={(e) => setLeaseEnd(e.target.value)} className={inputClass} /></div>
              </div>
              <button type="submit" disabled={busy} className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
                {busy ? t("common.loading") : t("ui.owner.createLeaseSubmit")}
              </button>
            </form>
          )}

          {form === "invite" && (
            <form onSubmit={(e) => void createInvitation(e)} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-ink">{t("ui.owner.inviteCustomTerms")}</h3>
                  <p className="mt-0.5 text-xs text-ink-muted">{t("ui.owner.inviteTermsDesc")}</p>
                </div>
                <button type="button" onClick={() => setForm("none")} className="text-xs font-semibold text-ink-muted">{t("common.cancel")}</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className={labelClass}>{t("ui.owner.unitLabel")}</label>
                  <select required value={invUnitId} onChange={(e) => fillUnitTerms(e.target.value, "invite")} className={inputClass}>
                    {units.map((u) => {
                      const pr = properties.find((p) => p.id === u.property_id);
                      return <option key={u.id} value={u.id}>{pr?.building_name} · {t("ui.doc.unit", { code: u.unit_number })} ({t(statusTranslationKey(u.status))})</option>;
                    })}
                  </select>
                </div>
                <div><label className={labelClass}>{t("owner.tenantName")}</label><input required value={invFullName} onChange={(e) => setInvFullName(e.target.value)} className={inputClass} placeholder={t("ui.pay.fullLegalNamePlaceholder")} /></div>
                <div><label className={labelClass}>{t("owner.phone")}</label><input required type="tel" value={invPhone} onChange={(e) => setInvPhone(e.target.value)} className={inputClass} placeholder="+250 7XX XXX XXX" /></div>
                <div><label className={labelClass}>{t("owner.nationalId16")}</label><input required inputMode="numeric" maxLength={16} value={invNid} onChange={(e) => setInvNid(e.target.value.replace(/\D/g, ""))} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.monthlyRent")}</label><input required type="number" min={1} value={invRent} onChange={(e) => setInvRent(e.target.value)} placeholder="150000" className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.serviceCharge")}</label><input type="number" min={0} value={invService} onChange={(e) => setInvService(e.target.value)} placeholder="0" className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.deposit")}</label><input type="number" min={0} value={invDeposit} onChange={(e) => setInvDeposit(e.target.value)} placeholder={t("ui.owner.defaultsOneMonth")} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.dueDayInvite")}</label><input required type="number" min={1} max={28} value={invDueDay} onChange={(e) => setInvDueDay(e.target.value)} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.gracePeriodDays")}</label><input required type="number" min={0} max={15} value={invGrace} onChange={(e) => setInvGrace(e.target.value)} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.advanceMonths")}</label><input required type="number" min={1} max={12} value={invAdvance} onChange={(e) => setInvAdvance(e.target.value)} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.startDate")}</label><input required type="date" value={invStart} onChange={(e) => setInvStart(e.target.value)} className={inputClass} /></div>
                <div><label className={labelClass}>{t("ui.owner.endDate")}</label><input required type="date" value={invEnd} onChange={(e) => setInvEnd(e.target.value)} className={inputClass} /></div>
              </div>
              <button type="submit" disabled={busy} className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
                {busy ? t("common.loading") : t("ui.owner.generateInvite")}
              </button>
            </form>
          )}
        </div>
      )}

      {latestInviteToken && (
        <section className="executive-card mt-5 border-emerald-trust/40 p-5">
          <p className="font-mono text-xs uppercase tracking-wider text-emerald-trust">{t("ui.owner.inviteReady")}</p>
          <p className="mt-2 break-all rounded-xl bg-surface-muted/60 p-3 font-mono text-xs text-ink">{origin}/invite/{latestInviteToken}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <ShareLinks kind="invite" code={latestInviteToken.slice(0, 8).toUpperCase()} url={`${origin}/invite/${latestInviteToken}`} />
            <button type="button" onClick={() => void copyText(`${origin}/invite/${latestInviteToken}`, latestInviteToken)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink">
              {copied === latestInviteToken ? <Check className="h-3.5 w-3.5 text-emerald-trust" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === latestInviteToken ? t("common.copied") : t("ui.owner.copyLink")}
            </button>
          </div>
        </section>
      )}

      {!properties.length ? (
        <div className="mt-5">
          <EmptyState title={t("empty.properties")} body={t("empty.propertiesBody")}
            action={<button type="button" onClick={() => setForm("property")} className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">{t("props.createProperty")}</button>} />
        </div>
      ) : (
        <section className="executive-card mt-5 p-5">
          <h2 className="font-display text-base font-bold text-ink">{t("ui.owner.portfolioSnapshot")}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {properties.map((p) => {
              const pUnits = units.filter((u) => u.property_id === p.id);
              return (
                <div key={p.id} className="rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
                  <p className="font-display font-bold text-ink">{p.building_name}</p>
                  <p className="mt-1 text-ink-muted">{p.district} · {p.sector}</p>
                  <p className="mt-1 font-mono text-emerald-trust">{t("ui.owner.unitsCount", { count: String(pUnits.length), occupied: String(pUnits.filter((u) => u.status === "occupied").length) })}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active & historical leases */}
      <section className="executive-card mt-5 p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-ink">{t("ui.owner.leasesTitle", { count: String(leases.length) })}</h2>
        {!leases.length ? (
          <p className="mt-3 text-xs text-ink-muted">{t("empty.leasesBody")}</p>
        ) : (
          <div className="mt-4 space-y-3">
            {leases.map((lease) => {
              const u = units.find((x) => x.id === lease.unit_id);
              const p = properties.find((pr) => pr.id === u?.property_id);
              const tenant = users.find((usr) => usr.id === lease.tenant_id);
              return (
                <div key={lease.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
                  <div>
                    <p className="font-mono font-bold text-ink">{lease.lease_ref} · {p?.building_name ?? t("ui.owner.unitFallback")} {t("ui.owner.unitLabel")} {u?.unit_number ?? "-"}</p>
                    <p className="mt-1 text-ink-muted">{t("ui.owner.tenantLabel")} <strong className="text-ink">{tenant?.full_name ?? t("ui.owner.tenantFallback")}</strong> · {tenant?.phone} · {formatRwf(lease.monthly_rent_rwf)}{t("ui.owner.perMonth")}</p>
                    <p className="mt-0.5 text-ink-muted">{t("check.signedByOwner")}: {lease.owner_signed_at ? t("ui.common.yes") : t("ui.common.no")} · {t("check.signedByTenant")}: {lease.tenant_signed_at ? t("ui.common.yes") : t("ui.common.pending")} · {lease.start_date} → {lease.end_date}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-emerald-trust/40 bg-accent-soft/50 px-2.5 py-1 font-semibold uppercase text-emerald-trust">{t(statusTranslationKey(lease.status))}</span>
                    <Link href="/checklist" className="rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold text-ink">{t("ui.common.viewSign")}</Link>
                    {lease.status === "active" && (
                      <button type="button" disabled={busy} onClick={() => void terminateLease(lease)}
                        className="rounded-lg border border-red-500/40 px-3 py-1.5 font-semibold text-red-500 disabled:opacity-50">
                        {t("ui.owner.terminate")}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Verified payment receipts quick export */}
      {!!verifiedPayments.length && (
        <section className="executive-card mt-5 p-5">
          <h2 className="font-display text-base font-bold text-ink">{t("ui.owner.recentVerifiedReceipts")}</h2>
          <div className="mt-3 space-y-2">
            {verifiedPayments.slice(0, 8).map((p) => {
              const lease = leases.find((l) => l.id === p.lease_id);
              const tenant = users.find((u) => u.id === p.tenant_id);
              return (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/40 px-3.5 py-2.5 text-xs">
                  <span className="font-mono font-semibold text-ink">{p.receipt_code} · {tenant?.full_name} · {formatRwf(Number(p.rent_amount_paid_rwf) || 0)}</span>
                  <button type="button"
                    onClick={() => void downloadPaymentReceiptPdf(p, lease ?? null, tenant ?? null, activeUser, window.location.origin, "verified")}
                    className="font-semibold text-emerald-trust hover:underline">
                    {t("ui.owner.receiptPdf")}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <EscrowTracker leases={leases} />
      <FeeLedgerPanel scope={{ owner_lease_ids: leases.map((l) => l.id) }} scopeLabel={t("ui.owner.feeLedgerScope", { name: activeUser?.full_name ?? "" })} />

      {!!invitations.length && (
        <section className="executive-card mt-5 p-5">
          <h2 className="font-display text-base font-bold text-ink">{t("owner3.invitationsLedger")}</h2>
          <div className="mt-3 space-y-2">
            {invitations.map((inv) => {
              const link = `${origin}/invite/${inv.invite_token}`;
              return (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/50 px-3.5 py-2.5 text-xs">
                  <div>
                    <span className="font-semibold text-ink">{inv.tenant_full_name}</span>
                    <span className="ml-3 text-ink-muted">{inv.tenant_phone} · {t("ui.owner.unitLabel")} {inv.unit_number} · {formatRwf(inv.monthly_rent_rwf)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/invite/${inv.invite_token}`} className="font-semibold text-emerald-trust underline">{t("ui.owner.open")}</Link>
                    <button type="button" onClick={() => void copyText(link, inv.id)} className="rounded-lg border border-line bg-surface px-2.5 py-1 font-semibold text-ink">
                      {copied === inv.id ? t("ui.owner.copied") : t("ui.owner.copyInviteLink")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* General owner invite code */}
      <section className="executive-card mt-5 flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="font-mono text-[0.64rem] uppercase tracking-[0.2em] text-emerald-trust">{t("share.inviteTitle")}</p>
          <h2 className="mt-1 font-display text-xl font-extrabold tracking-wider text-ink">{inviteCode}</h2>
          <p className="mt-1 max-w-xl text-xs text-ink-muted">{t("ui.owner.generalInviteHint", { url: inviteUrl })}</p>
        </div>
        <div className="flex flex-col items-start gap-2">
          <ShareLinks kind="invite" code={inviteCode} url={inviteUrl} />
          <button type="button" onClick={() => void copyText(inviteUrl, "general")} className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-trust">
            {copied === "general" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied === "general" ? t("common.copied") : t("owner.copyLink")}
          </button>
        </div>
      </section>
    </div>
  );
}
