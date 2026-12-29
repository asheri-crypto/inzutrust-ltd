"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Clock3, Download, KeyRound, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { EscrowTracker } from "@/components/EscrowTracker";
import { GraceCountdownBanner } from "@/components/GraceCountdownBanner";
import { ShareLinks } from "@/components/ShareLinks";
import { EmptyState, ErrorBanner, PageHeader } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { apiFetch } from "@/lib/auth";
import { downloadPaymentReceiptPdf, resolveReceiptLifecycle } from "@/lib/production-pdf";
import { localizePaymentInstructions, paymentMethodTranslationKey } from "@/lib/ui-labels";
import {
  RENT_VERIFICATION_FEE_RWF,
  formatRwf,
  type LeaseRow,
  type PaymentRow,
  type PropertyRow,
  type UnitRow,
  type UserRow,
} from "@/lib/data";

interface EnrichedPayment extends PaymentRow {
  lifecycle_status?: string;
  meta?: { mode?: string; instructions?: string; state_note?: string | null } | null;
}

interface ConsentGrantItem {
  id: string;
  ref: string;
  label: string;
  expires_at: string;
  revoked: boolean;
  uses: number;
  max_uses: number;
  active: boolean;
}

interface AuditItem {
  id: string;
  reference?: string;
  actor_label?: string;
  scope?: string;
  consent_ref?: string;
  accessed_at?: string;
  created_at: string;
}

const inputClass = "w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-emerald-trust focus:outline-none";
const labelClass = "mb-1.5 block text-xs font-semibold text-ink-muted";

export default function PayRentPage() {
  const { t, language, activeUser, activeScore, refresh } = useAppContext();
  const locale = { kiny: "rw", eng: "en-GB", fre: "fr-FR", kisw: "sw-TZ" }[language] ?? "en-GB";
  const [payments, setPayments] = useState<EnrichedPayment[]>([]);
  const [allowedMonths, setAllowedMonths] = useState<string[]>([]);
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [properties, setProperties] = useState<PropertyRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);

  const [leaseId, setLeaseId] = useState("");
  const [method, setMethod] = useState<"momo" | "airtel" | "bank">("momo");
  const [phone, setPhone] = useState("");
  const [month, setMonth] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successBox, setSuccessBox] = useState<{ title: string; body: string; pending: boolean; code?: string } | null>(null);

  // Consent manager state
  const [grants, setGrants] = useState<ConsentGrantItem[]>([]);
  const [audit, setAudit] = useState<AuditItem[]>([]);
  const [grantLabel, setGrantLabel] = useState("");
  const [grantTtl, setGrantTtl] = useState("60");
  const [grantUses, setGrantUses] = useState("5");
  const [newGrant, setNewGrant] = useState<{ code: string; expiresAt: string; label: string } | null>(null);
  const [grantBusy, setGrantBusy] = useState(false);
  const [consentMsg, setConsentMsg] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    try {
      const [payRes, leaseRes] = await Promise.all([
        apiFetch<{ payments: EnrichedPayment[]; allowedMonths: string[] }>("/api/payments"),
        apiFetch<{ leases: LeaseRow[]; units: UnitRow[]; properties: PropertyRow[]; users: UserRow[] }>("/api/leases"),
      ]);
      setPayments(payRes.payments);
      setAllowedMonths(payRes.allowedMonths);
      setLeases(leaseRes.leases);
      setUnits(leaseRes.units);
      setProperties(leaseRes.properties);
      setUsers(leaseRes.users);
      setMonth((prev) => (prev && payRes.allowedMonths.includes(prev) ? prev : payRes.allowedMonths.find((m) => m === new Date().toISOString().slice(0, 7)) ?? payRes.allowedMonths[0] ?? ""));
      setLeaseId((prev) => (prev && leaseRes.leases.some((l) => l.id === prev) ? prev : leaseRes.leases.find((l) => l.status === "active")?.id ?? leaseRes.leases[0]?.id ?? ""));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.err.loadPayments"));
    }
  }, [t]);

  const loadConsent = useCallback(async () => {
    try {
      const [gRes, aRes] = await Promise.all([
        apiFetch<{ grants: ConsentGrantItem[] }>("/api/consent/grants"),
        apiFetch<{ audit: AuditItem[] }>("/api/consent/audit"),
      ]);
      setGrants(gRes.grants);
      setAudit(aRes.audit);
    } catch {
      // Non-fatal: payments still work.
    }
  }, []);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setPhone((prev) => prev || activeUser.phone);
      await Promise.all([loadPayments(), loadConsent()]);
    });
    return () => { active = false; };
  }, [activeUser, loadPayments, loadConsent]);

  const selectedLease = leases.find((l) => l.id === leaseId) ?? null;
  const selectedUnit = units.find((u) => u.id === selectedLease?.unit_id);
  const selectedProperty = properties.find((p) => p.id === selectedUnit?.property_id);
  const baseRent = selectedLease ? selectedLease.monthly_rent_rwf + (selectedLease.service_charge_rwf ?? 0) : 0;

  const submitPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLease) {
      setError(t("ui.pay.noActiveLease"));
      return;
    }
    setBusy(true);
    setError(null);
    setSuccessBox(null);
    try {
      const res = await apiFetch<{
        payment: EnrichedPayment;
        lifecycle_status: string;
        mode: string;
        instructions: string;
        meta?: unknown;
      }>("/api/payments/request", {
        method: "POST",
        body: JSON.stringify({ lease_id: selectedLease.id, method, phone, billing_month: month }),
      });
      const p = res.payment;
      if (res.lifecycle_status === "verified") {
        setSuccessBox({
          title: t("ui.pay.verifiedTitle"),
          body: localizePaymentInstructions(res.instructions, res.meta, language, t) || t("ui.pay.verifiedBody", { code: p.receipt_code }),
          pending: false,
          code: p.receipt_code,
        });
      } else {
        setSuccessBox({
          title: t("ui.pay.pendingTitle"),
          body: localizePaymentInstructions(res.instructions, res.meta, language, t) || t("ui.pay.pendingSlipFallback"),
          pending: true,
          code: p.receipt_code,
        });
      }
      await loadPayments();
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.err.paymentRequest"));
    } finally {
      setBusy(false);
    }
  };

  const reconcilePayment = async (paymentId: string) => {
    setBusyPaymentId(paymentId);
    try {
      await apiFetch("/api/payments/reconcile", { method: "POST", body: JSON.stringify({ payment_id: paymentId }) });
      await loadPayments();
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ui.err.reconcile"));
    } finally {
      setBusyPaymentId(null);
    }
  };

  const downloadSlip = async (p: EnrichedPayment) => {
    const lease = leases.find((l) => l.id === p.lease_id) ?? null;
    const unit = units.find((u) => u.id === lease?.unit_id);
    const prop = properties.find((pr) => pr.id === unit?.property_id);
    void prop;
    const owner = users.find((u) => u.id === lease?.owner_id) ?? null;
    await downloadPaymentReceiptPdf(p, lease, activeUser, owner, window.location.origin, resolveReceiptLifecycle(p));
  };

  const createGrant = async (e: FormEvent) => {
    e.preventDefault();
    setGrantBusy(true);
    setConsentMsg(null);
    try {
      const res = await apiFetch<{ code: string; expiresAt: string; message: string }>("/api/consent/grants", {
        method: "POST",
        body: JSON.stringify({ label: grantLabel.trim() || t("ui.pay.defaultGrantLabel"), ttlMinutes: Number(grantTtl), maxUses: Number(grantUses) }),
      });
      setNewGrant({ code: res.code, expiresAt: res.expiresAt, label: grantLabel.trim() || t("ui.pay.verificationPin") });
      setGrantLabel("");
      await loadConsent();
    } catch (e) {
      setConsentMsg(e instanceof Error ? e.message : t("ui.err.genPin"));
    } finally {
      setGrantBusy(false);
    }
  };

  const revokeGrant = async (id: string) => {
    try {
      await apiFetch("/api/consent/revoke", { method: "POST", body: JSON.stringify({ id }) });
      await loadConsent();
      setConsentMsg(t("ui.pay.consentRevoked"));
    } catch (e) {
      setConsentMsg(e instanceof Error ? e.message : t("ui.err.revokePin"));
    }
  };

  const rotateMasterCode = async () => {
    setGrantBusy(true);
    try {
      await apiFetch("/api/consent/rotate", { method: "POST", body: JSON.stringify({}) });
      refresh();
      setConsentMsg(t("ui.pay.masterPinRotated"));
    } catch (e) {
      setConsentMsg(e instanceof Error ? e.message : t("ui.err.rotatePin"));
    } finally {
      setGrantBusy(false);
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader eyebrow={t("pay.eyebrow")} title={t("pay.title")} subtitle={t("pay.subtitle")} />
      {error && <ErrorBanner message={error} title={t("ui.common.actionNotice")} onRetry={() => void loadPayments()} />}
      <GraceCountdownBanner lease={selectedLease ?? leases.find((l) => l.status === "active") ?? leases[0] ?? null} />

      {successBox && (
        <div className={`mb-5 rounded-2xl border p-5 ${
          successBox.pending
            ? "border-amber-500/50 bg-amber-500/10 text-amber-900 dark:text-amber-200"
            : "border-emerald-trust/40 bg-accent-soft/60 text-emerald-trust"
        }`}>
          <p className="flex items-center gap-2 font-display text-sm font-bold">
            {successBox.pending ? <Clock3 className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
            {successBox.title} {successBox.code ? `· ${successBox.code}` : ""}
          </p>
          <p className="mt-2 text-xs leading-relaxed">{successBox.body}</p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-5">
        <form onSubmit={(e) => void submitPayment(e)} className="executive-card space-y-4 p-5 sm:p-6 lg:col-span-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-trust" />
            <h2 className="font-display text-base font-bold text-ink">{t("ui.pay.submitRent")}</h2>
          </div>

          {!leases.length ? (
            <EmptyState title={t("empty.leases")} body={t("ui.pay.emptyLeaseBody")} />
          ) : (
            <>
              <div>
                <label htmlFor="pay-lease" className={labelClass}>{t("ui.pay.leaseUnit")}</label>
                <select id="pay-lease" value={leaseId} onChange={(e) => setLeaseId(e.target.value)} className={inputClass}>
                  {leases.map((l) => {
                    const u = units.find((x) => x.id === l.unit_id);
                    const p = properties.find((pr) => pr.id === u?.property_id);
                    return <option key={l.id} value={l.id}>{l.lease_ref} · {p?.building_name ?? t("ui.pay.property")} · {t("ui.doc.unit", { code: u?.unit_number ?? "-" })} ({l.status})</option>;
                  })}
                </select>
              </div>

              <div>
                <label className={labelClass}>{t("pay.method")}</label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {([
                    ["momo", t("pay.momo"), t("pay.momoDesc")],
                    ["airtel", t("pay.airtel"), t("pay.airtelDesc")],
                    ["bank", t("pay.bank"), t("pay.bankDesc")],
                  ] as const).map(([val, label, desc]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setMethod(val)}
                      className={`rounded-xl border p-3 text-left ${method === val ? "border-emerald-trust bg-accent-soft/50" : "border-line bg-surface"}`}
                    >
                      <p className="text-xs font-bold text-ink">{label}</p>
                      <p className="mt-1 text-[0.65rem] leading-snug text-ink-muted">{desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pay-phone" className={labelClass}>{t("pay.phone")}</label>
                  <input id="pay-phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+250 7XX XXX XXX" className={inputClass} />
                </div>
                <div>
                  <label htmlFor="pay-month" className={labelClass}>{t("ui.doc.billingMonth")}</label>
                  <select id="pay-month" value={month} onChange={(e) => setMonth(e.target.value)} className={inputClass}>
                    {(allowedMonths.length ? allowedMonths : [new Date().toISOString().slice(0, 7)]).map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-line bg-surface-muted/50 p-4 text-xs space-y-2">
                <div className="flex justify-between"><span className="text-ink-muted">{t("ui.pay.rentPlusService")}</span><span className="font-mono font-semibold text-ink">{formatRwf(baseRent)}</span></div>
                <div className="flex justify-between"><span className="text-ink-muted">{t("ui.pay.rentVerificationFee", { note: t("pay.feeNote") })}</span><span className="font-mono font-semibold text-ink">{formatRwf(RENT_VERIFICATION_FEE_RWF)}</span></div>
                <div className="flex justify-between border-t border-line pt-2 text-sm font-bold"><span>{t("ui.pay.totalDue")}</span><span className="font-mono text-emerald-trust">{formatRwf(baseRent + RENT_VERIFICATION_FEE_RWF)}</span></div>
              </div>

              <p className="text-[0.7rem] leading-relaxed text-ink-muted">
                {t("ui.pay.pendingExplainer")}
              </p>

              <button type="submit" disabled={busy || !selectedLease} className="w-full rounded-xl bg-emerald-trust px-4 py-3 text-sm font-semibold text-white hover:bg-[#0B7F75] disabled:opacity-50">
                {busy ? t("pay.processing") : `${t("pay.confirm")} · ${formatRwf(baseRent + RENT_VERIFICATION_FEE_RWF)}`}
              </button>
            </>
          )}
        </form>

        <div className="space-y-4 lg:col-span-2">
          <section className="executive-card p-5">
            <h2 className="font-display text-sm font-bold text-ink">{t("ui.pay.recentSubmissions")}</h2>
            {!payments.length ? (
              <p className="mt-3 text-xs text-ink-muted">{t("empty.paymentsBody")}</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {payments.slice(0, 6).map((p) => {
                  const st = resolveReceiptLifecycle(p);
                  return (
                    <li key={p.id} className="rounded-xl border border-line bg-surface-muted/40 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-ink">{p.receipt_code}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase ${
                          st === "verified" ? "bg-emerald-trust text-white" : st === "rejected" ? "bg-red-600 text-white" : "bg-amber-500 text-obsidian"
                        }`}>
                          {st === "verified" ? t("ui.pay.statusVerified") : st === "rejected" ? t("ui.pay.statusNotConfirmed") : t("ui.pay.statusPending")}
                        </span>
                      </div>
                      <p className="mt-1 text-ink-muted">
                        {p.billing_month ?? "-"} · {formatRwf(Number(p.rent_amount_paid_rwf ?? 0) || baseRent)} + {formatRwf(p.platform_fee_rwf)} {t("ui.pay.feeSuffix")} · {t(paymentMethodTranslationKey(p.payment_method))}
                      </p>
                      {st === "pending" && p.meta?.mode === "momo_api" && (
                        <button type="button" disabled={busyPaymentId === p.id} onClick={() => void reconcilePayment(p.id)}
                          className="mt-2 inline-flex items-center gap-1 text-[0.68rem] font-semibold text-emerald-trust">
                          <RefreshCw className={`h-3 w-3 ${busyPaymentId === p.id ? "animate-spin" : ""}`} /> {t("ui.pay.checkMomo")}
                        </button>
                      )}
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <button type="button" onClick={() => void downloadSlip(p)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-trust px-2.5 py-1.5 text-[0.66rem] font-semibold text-white">
                          <Download className="h-3 w-3" /> {st === "verified" ? t("ui.pay.receiptPdf") : t("ui.pay.pendingSlipPdf")}
                        </button>
                        <Link href={`/verify/${p.receipt_code}`} className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[0.66rem] font-semibold text-ink">
                          {t("ui.pay.verifyQrOnline")}
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <Link href="/tenant/receipts" className="mt-4 inline-block text-xs font-semibold text-emerald-trust">{t("ui.pay.viewAllReceipts")}</Link>
          </section>

          {selectedProperty && (
            <section className="executive-card p-5 text-xs text-ink-muted">
              <p className="font-semibold text-ink">{t("ui.pay.leaseSummary")}</p>
              <p className="mt-1">{selectedProperty.building_name} · {selectedProperty.district} ({selectedProperty.sector})</p>
              {selectedLease && <p className="mt-1 font-mono">{t("ui.pay.dueGrace", { due: String(selectedLease.due_day_of_month), grace: String(selectedLease.grace_period_days) })}</p>}
            </section>
          )}
        </div>
      </div>

      {/* Consent & privacy manager */}
      <section className="executive-card mt-6 p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-emerald-trust" />
          <h2 className="font-display text-lg font-bold text-ink">{t("ui.pay.consentTitle")}</h2>
        </div>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-ink-muted">
          {t("ui.pay.consentDesc")}
        </p>
        {consentMsg && <p className="mt-3 text-xs font-semibold text-emerald-trust">{consentMsg}</p>}

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface-muted/40 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t("ui.pay.masterPin")}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
              <span className="font-mono text-2xl font-bold tracking-[0.3em] text-emerald-trust">{activeScore?.passport_code ?? "------"}</span>
              <button type="button" disabled={grantBusy} onClick={() => void rotateMasterCode()}
                className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink hover:border-emerald-trust">
                {t("ui.pay.rotatePin")}
              </button>
            </div>
            {activeScore?.passport_code && (
              <div className="mt-3">
                <ShareLinks kind="consent" code={activeScore.passport_code} url={`${origin}/verify/${activeScore.passport_code}`} />
              </div>
            )}

            <form onSubmit={(e) => void createGrant(e)} className="mt-5 space-y-3 border-t border-line pt-4">
              <p className="text-xs font-bold text-ink">{t("ui.pay.createExpiringPin")}</p>
              <input value={grantLabel} onChange={(e) => setGrantLabel(e.target.value)} placeholder={t("ui.pay.partnerNamePlaceholder")} className={inputClass} />
              <div className="grid grid-cols-2 gap-3">
                <select value={grantTtl} onChange={(e) => setGrantTtl(e.target.value)} className={inputClass}>
                  <option value="30">{t("ui.pay.expires30m")}</option>
                  <option value="60">{t("ui.pay.expires1h")}</option>
                  <option value="360">{t("ui.pay.expires6h")}</option>
                  <option value="1440">{t("ui.pay.expires24h")}</option>
                </select>
                <select value={grantUses} onChange={(e) => setGrantUses(e.target.value)} className={inputClass}>
                  <option value="1">{t("ui.pay.useOnce")}</option>
                  <option value="3">{t("ui.pay.upTo3Checks")}</option>
                  <option value="5">{t("ui.pay.upTo5Checks")}</option>
                </select>
              </div>
              <button type="submit" disabled={grantBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
                <Plus className="h-3.5 w-3.5" /> {t("ui.pay.generatePin")}
              </button>
            </form>

            {newGrant && (
              <div className="mt-4 rounded-xl border-2 border-emerald-trust bg-accent-soft/60 p-4">
                <p className="text-xs font-bold text-emerald-trust">{t("ui.pay.newPinFor", { label: newGrant.label })}</p>
                <p className="mt-2 font-mono text-3xl font-extrabold tracking-[0.35em] text-ink">{newGrant.code}</p>
                <p className="mt-1 text-xs text-ink-muted">{t("ui.pay.expiresAt", { date: new Date(newGrant.expiresAt).toLocaleString(locale) })}</p>
                <div className="mt-3">
                  <ShareLinks kind="consent" code={newGrant.code} url={`${origin}/verify`} />
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t("ui.pay.activePins", { count: String(grants.length) })}</p>
              {!grants.length ? (
                <p className="mt-2 text-xs text-ink-muted">{t("ui.pay.noExpiringPins")}</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {grants.slice(0, 8).map((g) => (
                    <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/40 px-3.5 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-ink">{g.label}</p>
                        <p className="text-ink-muted">{t("ui.pay.usesExpiry", { uses: String(g.uses), max: String(g.max_uses), date: g.expires_at.slice(0, 16).replace("T", " ") })}</p>
                      </div>
                      {g.active ? (
                        <button type="button" onClick={() => void revokeGrant(g.id)} className="rounded-lg border border-red-500/40 px-2.5 py-1 text-[0.68rem] font-semibold text-red-500">
                          {t("ui.pay.revokeNow")}
                        </button>
                      ) : (
                        <span className="text-[0.68rem] font-semibold uppercase text-ink-muted">{g.revoked ? t("ui.pay.revoked") : t("ui.pay.expired")}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t("ui.pay.consentAuditLog")}</p>
              {!audit.length ? (
                <p className="mt-2 text-xs text-ink-muted">{t("ui.pay.noConsentUses")}</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {audit.slice(0, 6).map((a) => (
                    <li key={a.id} className="rounded-xl border border-line bg-surface-muted/40 px-3.5 py-2.5 text-xs">
                      <p className="font-semibold text-ink">{a.actor_label ?? t("ui.pay.authorizedPartner")}</p>
                      <p className="text-ink-muted">{a.scope === "bank_integrity" ? t("ui.pay.scopeBank") : t("ui.pay.scopeScreening")} · {a.reference} · {(a.accessed_at ?? a.created_at).slice(0, 16).replace("T", " ")}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      <EscrowTracker leases={leases} />
    </div>
  );
}
