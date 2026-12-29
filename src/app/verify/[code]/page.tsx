"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock3, Download, ShieldCheck, XCircle } from "lucide-react";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { tierTranslationKey } from "@/lib/i18n";
import { downloadPaymentReceiptPdf } from "@/lib/production-pdf";
import { formatRwf, type LeaseRow, type PaymentRow, type UserRow } from "@/lib/data";
import type { TranslationKey } from "@/lib/i18n";

interface VerifyPayload {
  found: boolean;
  kind?: "receipt" | "lease" | "screening" | "bank" | "fee" | "report" | "passport" | "invitation";
  code?: string;
  status?: string;
  verified?: boolean;
  headline?: string;
  explanation?: string;
  error?: string;
  [key: string]: unknown;
}

interface FeeRowItem {
  date?: string;
  category?: string;
  reference?: string;
  amount_rwf?: number;
  tenant?: string;
  property?: string;
}

function Row({ label, value }: { label: string; value: unknown }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="flex flex-wrap justify-between gap-2 border-b border-line py-2.5 text-xs last:border-b-0">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-mono font-semibold text-ink text-right">{String(value)}</dd>
    </div>
  );
}

function leaseStatusKey(status: string | undefined): TranslationKey {
  const s = (status ?? "").toLowerCase();
  if (s === "active" || s === "signed") return "ui.status.leaseActive";
  if (s === "terminated" || s === "cancelled" || s === "expired") return "ui.status.leaseTerminated";
  return "ui.status.leasePending";
}

export default function VerifyCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { t } = useAppContext();
  const [code, setCode] = useState("");
  const [data, setData] = useState<VerifyPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { code: raw } = await params;
      if (!active) return;
      setCode(raw);
      setLoading(true);
      try {
        const res = await fetch(`/api/verify/${encodeURIComponent(raw)}`, { cache: "no-store" });
        const body = (await res.json()) as VerifyPayload;
        if (!active) return;
        setData(body);
        setError(body.found ? null : res.status === 404 ? t("ui.verifyDoc.notFound") : String(body.error ?? t("ui.verifyDoc.notFound")));
      } catch {
        if (active) setError(t("ui.verifyDoc.serverUnreachable"));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [params, t]);

  const downloadReceiptSlip = async () => {
    if (!data || data.kind !== "receipt") return;
    const origin = window.location.origin;
    await downloadPaymentReceiptPdf(
      data.payment as PaymentRow,
      (data.lease as LeaseRow | null) ?? null,
      data.tenant ? ({ ...(data.tenant as UserRow), full_name: String(data.tenant_name ?? t("ui.doc.tenant")) } as UserRow) : { full_name: String(data.tenant_name ?? t("ui.doc.tenant")) } as UserRow,
      data.owner ? ({ ...(data.owner as UserRow), full_name: String(data.owner_name ?? t("ui.doc.landlord")) } as UserRow) : { full_name: String(data.owner_name ?? t("ui.doc.landlord")) } as UserRow,
      origin,
      data.status === "verified" ? "verified" : data.status === "rejected" ? "rejected" : "pending",
    );
  };

  const headline = () => {
    if (!data?.found) return loading ? t("ui.verifyDoc.checking") : t("ui.verifyDoc.result");
    if (data.kind === "receipt") {
      if (data.status === "verified") return t("ui.status.paymentVerified");
      if (data.status === "rejected") return t("ui.status.paymentNotConfirmed");
      return t("ui.status.pendingConfirmation");
    }
    if (data.kind === "lease") return t(leaseStatusKey(String(data.status)));
    return t("ui.status.liveVerified");
  };

  const detailExplanation = () => {
    if (!data?.found || data.kind !== "receipt") return data?.explanation ?? "";
    if (data.status === "verified") return t("ui.verifyDoc.explanationVerified");
    if (data.status === "rejected") {
      const note = String(data.explanation ?? "").replace(/^This payment request could not be verified\.\s*/, "").trim();
      return note ? `${t("ui.verifyDoc.explanationRejected")} ${note}` : t("ui.verifyDoc.explanationRejected");
    }
    return t("ui.verifyDoc.explanationPending");
  };

  const statusBadge = () => {
    if (!data?.found) return null;
    if (data.kind === "receipt") {
      if (data.status === "verified") {
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-trust px-3 py-1 text-xs font-bold text-white"><CheckCircle2 className="h-3.5 w-3.5" /> {t("ui.status.paymentVerified")}</span>;
      }
      if (data.status === "rejected") {
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white"><XCircle className="h-3.5 w-3.5" /> {t("ui.status.paymentNotConfirmed")}</span>;
      }
      return <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-obsidian"><Clock3 className="h-3.5 w-3.5" /> {t("ui.status.pendingConfirmation")}</span>;
    }
    if (data.kind === "lease") {
      return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase ${data.verified ? "bg-emerald-trust text-white" : "bg-amber-500 text-obsidian"}`}>{data.verified ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />} {headline()}</span>;
    }
    return <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-trust px-3 py-1 text-xs font-bold text-white"><ShieldCheck className="h-3.5 w-3.5" /> {t("ui.status.liveVerified")}</span>;
  };

  const items = Array.isArray(data?.items) ? (data.items as FeeRowItem[]) : [];
  const explanation = detailExplanation();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/verify" className="inline-flex items-center gap-2 text-xs font-semibold text-ink-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> {t("verify.checkAnother")}
          </Link>
          <Link href="/"><InzuTrustLogo size="sm" /></Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <PageHeader
          eyebrow={t("ui.verifyDoc.eyebrow")}
          title={headline()}
          subtitle={t("ui.verifyDoc.lookupCode", { code })}
          actions={statusBadge()}
        />

        {loading && <div className="executive-card mt-5 p-8 text-center text-sm text-ink-muted">{t("ui.verifyDoc.querying")}</div>}
        {!loading && error && (
          <div className="space-y-4">
            <ErrorBanner message={error} title={t("ui.common.notice")} />
            <div className="executive-card p-5 text-xs text-ink-muted">
              <p>{t("ui.verifyDoc.authenticOnly")}</p>
              <Link href="/verify" className="mt-3 inline-block font-semibold text-emerald-trust underline">{t("ui.verifyDoc.tryAnother")}</Link>
            </div>
          </div>
        )}

        {!loading && data?.found && (
          <div className="space-y-5">
            {explanation && (
              <div className={`rounded-xl border p-4 text-xs leading-relaxed ${
                data.status === "verified"
                  ? "border-emerald-trust/40 bg-accent-soft/50 text-emerald-trust"
                  : data.status === "rejected"
                    ? "border-red-500/40 bg-red-500/10 text-red-600"
                    : "border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-200"
              }`}>
                <strong>{headline()}.</strong> {explanation}
              </div>
            )}

            {data.kind === "receipt" && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatCard label={t("ui.doc.rentService")} value={formatRwf(Number(data.amount_rwf))} accent={data.status === "verified" ? "emerald" : "gold"} />
                  <StatCard label={t("ui.doc.verificationFee")} value={formatRwf(Number(data.platform_fee_rwf))} accent="neutral" />
                  <StatCard label={t("ui.doc.total")} value={formatRwf(Number(data.total_rwf))} accent="neutral" />
                </div>
                <section className="executive-card p-5 sm:p-6">
                  <dl>
                    <Row label={t("ui.doc.receiptCode")} value={data.receipt_code} />
                    <Row label={t("ui.doc.tenant")} value={data.tenant_name} />
                    <Row label={t("ui.doc.owner")} value={data.owner_name} />
                    <Row label={t("ui.doc.leaseRef")} value={data.lease_ref} />
                    <Row label={t("ui.doc.billingMonth")} value={data.billing_month} />
                    <Row label={t("ui.doc.dueDate")} value={data.due_date} />
                    <Row label={t("ui.doc.paymentMethod")} value={data.payment_method} />
                    <Row label={t("ui.doc.submittedAt")} value={data.submitted_at} />
                    <Row label={t("ui.doc.verifiedPaidAt")} value={data.paid_at ?? t("ui.doc.notYetConfirmed")} />
                    {data.status === "verified" && <Row label={t("ui.doc.daysLate")} value={data.days_late} />}
                    <Row label={t("ui.doc.transactionRef")} value={data.transaction_ref ?? t("ui.doc.pendingConfirmation")} />
                    <Row label={t("ui.doc.countedTowardScore")} value={data.verified ? t("ui.doc.yes") : t("ui.doc.noPending")} />
                  </dl>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void downloadReceiptSlip()} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">
                      <Download className="h-3.5 w-3.5" /> {data.verified ? t("ui.doc.downloadReceiptPdf") : t("ui.doc.downloadPendingSlipPdf")}
                    </button>
                    {data.lease_ref ? <Link href={`/verify/${encodeURIComponent(String(data.lease_ref))}`} className="rounded-xl border border-line px-4 py-2.5 text-xs font-semibold text-ink">{t("ui.doc.verifyLease", { code: String(data.lease_ref) })}</Link> : null}
                  </div>
                </section>
              </>
            )}

            {data.kind === "lease" && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatCard label={t("ui.doc.monthlyRent")} value={formatRwf(Number(data.monthly_rent_rwf))} />
                  <StatCard label={t("ui.doc.deposit")} value={formatRwf(Number(data.deposit_rwf))} accent="gold" />
                  <StatCard label={t("ui.doc.leaseStatus")} value={headline()} accent="neutral" />
                </div>
                <section className="executive-card p-5 sm:p-6">
                  <dl>
                    <Row label={t("ui.doc.leaseRef")} value={data.lease_ref} />
                    <Row label={t("ui.doc.propertyUnit")} value={`${String(data.building_name ?? "")} · ${t("ui.doc.unit", { code: String(data.unit_number ?? "") })}`} />
                    <Row label={t("ui.doc.location")} value={[data.district, data.sector].filter(Boolean).join(" / ")} />
                    <Row label={t("ui.doc.landlord")} value={data.owner_name} />
                    <Row label={t("ui.doc.tenant")} value={data.tenant_name} />
                    <Row label={t("ui.doc.serviceCharge")} value={formatRwf(Number(data.service_charge_rwf))} />
                    <Row label={t("ui.doc.term")} value={`${data.start_date} → ${data.end_date}`} />
                    <Row label={t("ui.doc.dueDayGrace")} value={t("ui.doc.dayPlusGrace", { day: String(data.due_day_of_month ?? ""), days: String(data.grace_period_days ?? "") })} />
                    <Row label={t("ui.doc.landlordSignature")} value={data.owner_signed_at ? t("ui.doc.signedAt", { date: String(data.owner_signed_at).slice(0, 19).replace("T", " ") }) : t("ui.doc.signaturePending")} />
                    <Row label={t("ui.doc.tenantSignature")} value={data.tenant_signed_at ? t("ui.doc.signedAt", { date: String(data.tenant_signed_at).slice(0, 19).replace("T", " ") }) : t("ui.doc.signaturePending")} />
                  </dl>
                </section>
              </>
            )}

            {data.kind === "screening" && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatCard label={t("nav.score")} value={`${data.score}/100`} />
                  <StatCard label={t("ui.doc.tier")} value={t(tierTranslationKey(String(data.tier ?? "")))} accent="gold" />
                  <StatCard label={t("ui.doc.verifiedRentMonths")} value={String(data.verified_count)} accent="neutral" />
                </div>
                <section className="executive-card p-5">
                  <dl>
                    <Row label={t("ui.doc.reportRef")} value={data.code} />
                    <Row label={t("ui.doc.applicant")} value={data.tenant_name} />
                    <Row label={t("ui.doc.nidMasked")} value={data.national_id_masked} />
                    <Row label={t("ui.doc.requestedBy")} value={data.requester_name} />
                    <Row label={t("ui.doc.consentRef")} value={data.consent_ref} />
                    <Row label={t("ui.doc.onTimeLateMonths")} value={t("ui.doc.onTimeLateValues", { onTime: String(data.on_time_count ?? ""), late: String(data.late_count ?? "") })} />
                    <Row label={t("ui.doc.screeningFee")} value={formatRwf(Number(data.fee_rwf))} />
                    <Row label={t("ui.doc.issuedAt")} value={String(data.created_at ?? "").slice(0, 19).replace("T", " ")} />
                  </dl>
                </section>
              </>
            )}

            {data.kind === "bank" && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatCard label={t("ui.doc.integrityScore")} value={`${data.integrity_score}/100`} />
                  <StatCard label={t("ui.doc.verdict")} value={String(data.verdict_label)} accent="gold" />
                  <StatCard label={t("ui.doc.consecutiveOnTime")} value={t("ui.doc.monthsCount", { count: String(data.consecutive_on_time_months ?? "") })} accent="neutral" />
                </div>
                <section className="executive-card p-5">
                  <dl>
                    <Row label={t("ui.doc.certificateRef")} value={data.code} />
                    <Row label={t("ui.doc.applicant")} value={data.tenant_name} />
                    <Row label={t("ui.doc.nidMasked")} value={data.national_id_masked} />
                    <Row label={t("ui.doc.institution")} value={data.institution_name} />
                    <Row label={t("ui.doc.verifiedMonthlyRent")} value={formatRwf(Number(data.verified_monthly_rent_rwf))} />
                    {Number(data.loan_amount_requested_rwf) > 0 && <Row label={t("ui.doc.loanRequested")} value={formatRwf(Number(data.loan_amount_requested_rwf))} />}
                    <Row label={t("ui.doc.checkFee")} value={formatRwf(Number(data.fee_rwf))} />
                    <Row label={t("ui.doc.issuedAt")} value={String(data.created_at ?? "").slice(0, 19).replace("T", " ")} />
                  </dl>
                </section>
              </>
            )}

            {(data.kind === "fee" || data.kind === "report") && (
              <section className="executive-card overflow-x-auto p-5 sm:p-6">
                <dl className="mb-4">
                  <Row label={t("ui.doc.reference")} value={data.code} />
                  <Row label={t("ui.doc.scope")} value={data.scope} />
                  <Row label={t("ui.doc.issuedTo")} value={data.issued_to} />
                  <Row label={t("ui.doc.issuedAt")} value={String(data.created_at ?? "").slice(0, 19).replace("T", " ")} />
                </dl>
                <table className="w-full min-w-[420px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-ink-muted">
                      <th className="py-2 pr-3">{t("ui.doc.date")}</th>
                      <th className="py-2 pr-3">{t("ui.doc.refDetail")}</th>
                      <th className="py-2 pr-3 text-right">{t("ui.doc.amount")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-2 pr-3 font-mono text-ink-muted">{String(it.date ?? "").slice(0, 10)}</td>
                        <td className="py-2 pr-3 text-ink">{it.reference ? `${it.category ?? ""} · ${it.reference}` : `${it.tenant ?? ""} · ${it.property ?? ""}`}</td>
                        <td className="py-2 text-right font-mono font-bold text-ink">{formatRwf(Number(it.amount_rwf) || 0)}</td>
                      </tr>
                    ))}
                    {!items.length && <tr><td colSpan={3} className="py-4 text-ink-muted">{t("ui.doc.noLineItems")}</td></tr>}
                  </tbody>
                </table>
                <div className="mt-4 flex justify-between border-t-2 border-emerald-trust pt-3 font-display text-sm font-bold">
                  <span>{t("ui.doc.total")}</span>
                  <span className="text-emerald-trust">{formatRwf(Number(data.total_rwf))}</span>
                </div>
              </section>
            )}

            {data.kind === "passport" && (
              <section className="executive-card p-6 text-center">
                <p className="font-mono text-xs uppercase tracking-widest text-emerald-trust">{String(data.full_name ?? "")}</p>
                <p className="mt-3 font-display text-5xl font-extrabold text-ink">{Number(data.score ?? 0)}<span className="text-lg text-ink-muted"> / 100</span></p>
                <p className="mt-2 text-sm font-bold text-champagne">{String(data.tier_label)}</p>
                <dl className="mx-auto mt-6 max-w-md text-left">
                  <Row label={t("ui.doc.passportCode")} value={String(data.passport_code ?? "")} />
                  <Row label={t("ui.doc.identityStatus")} value={String(data.kyc_status ?? "pending").toUpperCase()} />
                  <Row label={t("ui.doc.verifiedRentMonths")} value={data.verified_payment_months} />
                  <Row label={t("ui.doc.onTimeVerifiedMonths")} value={data.on_time_months} />
                  <Row label={t("ui.doc.scoreLastUpdated")} value={String(data.updated_at ?? "").slice(0, 10)} />
                </dl>
                <p className="mt-5 text-[0.68rem] text-ink-muted">{t("ui.doc.passportPrivacy")}</p>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
