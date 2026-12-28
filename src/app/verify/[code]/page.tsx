"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock3, Download, ShieldCheck, XCircle } from "lucide-react";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { downloadPaymentReceiptPdf } from "@/lib/production-pdf";
import { formatRwf, type LeaseRow, type PaymentRow, type UserRow } from "@/lib/data";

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

export default function VerifyCodePage({ params }: { params: Promise<{ code: string }> }) {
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
        setError(body.found ? null : body.error ?? "No matching record found.");
      } catch {
        if (active) setError("Could not reach the verification server. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [params]);

  const downloadReceiptSlip = async () => {
    if (!data || data.kind !== "receipt") return;
    const origin = window.location.origin;
    await downloadPaymentReceiptPdf(
      data.payment as PaymentRow,
      (data.lease as LeaseRow | null) ?? null,
      data.tenant ? ({ ...(data.tenant as UserRow), full_name: String(data.tenant_name ?? "Tenant") } as UserRow) : { full_name: String(data.tenant_name ?? "Tenant") } as UserRow,
      data.owner ? ({ ...(data.owner as UserRow), full_name: String(data.owner_name ?? "Landlord") } as UserRow) : { full_name: String(data.owner_name ?? "Landlord") } as UserRow,
      origin,
      data.status === "verified" ? "verified" : data.status === "rejected" ? "rejected" : "pending",
    );
  };

  const statusBadge = () => {
    if (!data?.found) return null;
    if (data.kind === "receipt") {
      if (data.status === "verified") {
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-trust px-3 py-1 text-xs font-bold text-white"><CheckCircle2 className="h-3.5 w-3.5" /> PAYMENT VERIFIED</span>;
      }
      if (data.status === "rejected") {
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white"><XCircle className="h-3.5 w-3.5" /> PAYMENT NOT CONFIRMED</span>;
      }
      return <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-obsidian"><Clock3 className="h-3.5 w-3.5" /> PENDING LANDLORD CONFIRMATION</span>;
    }
    if (data.kind === "lease") {
      return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase ${data.verified ? "bg-emerald-trust text-white" : "bg-amber-500 text-obsidian"}`}>{data.verified ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />} {data.headline}</span>;
    }
    return <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-trust px-3 py-1 text-xs font-bold text-white"><ShieldCheck className="h-3.5 w-3.5" /> LIVE RECORD VERIFIED</span>;
  };

  const items = Array.isArray(data?.items) ? (data.items as FeeRowItem[]) : [];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/verify" className="inline-flex items-center gap-2 text-xs font-semibold text-ink-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Verify another code
          </Link>
          <Link href="/"><InzuTrustLogo size="sm" /></Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <PageHeader
          eyebrow="PUBLIC VERIFICATION PORTAL"
          title={data?.headline ?? (loading ? "Checking live record…" : "Verification result")}
          subtitle={`Lookup code: ${code}`}
          actions={statusBadge()}
        />

        {loading && <div className="executive-card mt-5 p-8 text-center text-sm text-ink-muted">Querying live Supabase records…</div>}
        {!loading && error && (
          <div className="space-y-4">
            <ErrorBanner message={error} />
            <div className="executive-card p-5 text-xs text-ink-muted">
              <p>Only authentic documents issued and recorded on INZUTRUST resolve here.</p>
              <Link href="/verify" className="mt-3 inline-block font-semibold text-emerald-trust underline">Try a different code →</Link>
            </div>
          </div>
        )}

        {!loading && data?.found && (
          <div className="space-y-5">
            {data.explanation && (
              <div className={`rounded-xl border p-4 text-xs leading-relaxed ${
                data.status === "verified"
                  ? "border-emerald-trust/40 bg-accent-soft/50 text-emerald-trust"
                  : data.status === "rejected"
                    ? "border-red-500/40 bg-red-500/10 text-red-600"
                    : "border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-200"
              }`}>
                <strong>{data.headline}.</strong> {data.explanation}
              </div>
            )}

            {data.kind === "receipt" && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatCard label="Rent + service" value={formatRwf(Number(data.amount_rwf))} accent={data.status === "verified" ? "emerald" : "gold"} />
                  <StatCard label="Verification fee" value={formatRwf(Number(data.platform_fee_rwf))} accent="neutral" />
                  <StatCard label="Total" value={formatRwf(Number(data.total_rwf))} accent="neutral" />
                </div>
                <section className="executive-card p-5 sm:p-6">
                  <dl>
                    <Row label="Receipt code" value={data.receipt_code} />
                    <Row label="Tenant" value={data.tenant_name} />
                    <Row label="Property owner" value={data.owner_name} />
                    <Row label="Lease reference" value={data.lease_ref} />
                    <Row label="Billing month" value={data.billing_month} />
                    <Row label="Due date" value={data.due_date} />
                    <Row label="Payment method" value={data.payment_method} />
                    <Row label="Submitted at" value={data.submitted_at} />
                    <Row label="Verified paid at" value={data.paid_at ?? "Not yet confirmed"} />
                    {data.status === "verified" && <Row label="Days late" value={data.days_late} />}
                    <Row label="Transaction reference" value={data.transaction_ref ?? "Pending confirmation"} />
                    <Row label="Counted toward Trust Score" value={data.verified ? "YES" : "NO — pending/rejected payments never affect score"} />
                  </dl>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void downloadReceiptSlip()} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">
                      <Download className="h-3.5 w-3.5" /> {data.verified ? "Download receipt PDF" : "Download pending slip PDF"}
                    </button>
                    {data.lease_ref ? <Link href={`/verify/${encodeURIComponent(String(data.lease_ref))}`} className="rounded-xl border border-line px-4 py-2.5 text-xs font-semibold text-ink">Verify lease {String(data.lease_ref)}</Link> : null}
                  </div>
                </section>
              </>
            )}

            {data.kind === "lease" && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatCard label="Monthly rent" value={formatRwf(Number(data.monthly_rent_rwf))} />
                  <StatCard label="Deposit (caution)" value={formatRwf(Number(data.deposit_rwf))} accent="gold" />
                  <StatCard label="Lease status" value={String(data.status ?? "").toUpperCase()} accent="neutral" />
                </div>
                <section className="executive-card p-5 sm:p-6">
                  <dl>
                    <Row label="Lease reference" value={data.lease_ref} />
                    <Row label="Property / building" value={`${data.building_name ?? ""} · Unit ${data.unit_number ?? ""}`} />
                    <Row label="Location" value={[data.district, data.sector].filter(Boolean).join(" / ")} />
                    <Row label="Landlord" value={data.owner_name} />
                    <Row label="Tenant" value={data.tenant_name} />
                    <Row label="Service charge" value={formatRwf(Number(data.service_charge_rwf))} />
                    <Row label="Term" value={`${data.start_date} → ${data.end_date}`} />
                    <Row label="Due day / grace period" value={`Day ${data.due_day_of_month} (+${data.grace_period_days} days)`} />
                    <Row label="Landlord signature" value={data.owner_signed_at ? `Signed ${String(data.owner_signed_at).slice(0, 19).replace("T", " ")}` : "Pending"} />
                    <Row label="Tenant signature" value={data.tenant_signed_at ? `Signed ${String(data.tenant_signed_at).slice(0, 19).replace("T", " ")}` : "Pending"} />
                  </dl>
                </section>
              </>
            )}

            {data.kind === "screening" && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatCard label="Trust Score" value={`${data.score}/100`} />
                  <StatCard label="Tier" value={String(data.tier_label)} accent="gold" />
                  <StatCard label="Verified rent months" value={String(data.verified_count)} accent="neutral" />
                </div>
                <section className="executive-card p-5">
                  <dl>
                    <Row label="Report reference" value={data.code} />
                    <Row label="Applicant" value={data.tenant_name} />
                    <Row label="National ID (masked)" value={data.national_id_masked} />
                    <Row label="Requested by" value={data.requester_name} />
                    <Row label="Consent reference" value={data.consent_ref} />
                    <Row label="On-time / late months" value={`${data.on_time_count} on time · ${data.late_count} late past grace`} />
                    <Row label="Screening fee" value={formatRwf(Number(data.fee_rwf))} />
                    <Row label="Issued at" value={String(data.created_at ?? "").slice(0, 19).replace("T", " ")} />
                  </dl>
                </section>
              </>
            )}

            {data.kind === "bank" && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatCard label="Integrity score" value={`${data.integrity_score}/100`} />
                  <StatCard label="Verdict" value={String(data.verdict_label)} accent="gold" />
                  <StatCard label="Consecutive on-time" value={`${data.consecutive_on_time_months} months`} accent="neutral" />
                </div>
                <section className="executive-card p-5">
                  <dl>
                    <Row label="Certificate reference" value={data.code} />
                    <Row label="Applicant" value={data.tenant_name} />
                    <Row label="National ID (masked)" value={data.national_id_masked} />
                    <Row label="Institution" value={data.institution_name} />
                    <Row label="Verified monthly rent" value={formatRwf(Number(data.verified_monthly_rent_rwf))} />
                    {Number(data.loan_amount_requested_rwf) > 0 && <Row label="Loan requested" value={formatRwf(Number(data.loan_amount_requested_rwf))} />}
                    <Row label="Check fee" value={formatRwf(Number(data.fee_rwf))} />
                    <Row label="Issued at" value={String(data.created_at ?? "").slice(0, 19).replace("T", " ")} />
                  </dl>
                </section>
              </>
            )}

            {(data.kind === "fee" || data.kind === "report") && (
              <section className="executive-card overflow-x-auto p-5 sm:p-6">
                <dl className="mb-4">
                  <Row label="Reference" value={data.code} />
                  <Row label="Scope" value={data.scope} />
                  <Row label="Issued to" value={data.issued_to} />
                  <Row label="Issued at" value={String(data.created_at ?? "").slice(0, 19).replace("T", " ")} />
                </dl>
                <table className="w-full min-w-[420px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-ink-muted">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Reference / Detail</th>
                      <th className="py-2 pr-3 text-right">Amount</th>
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
                    {!items.length && <tr><td colSpan={3} className="py-4 text-ink-muted">No line items recorded on this snapshot.</td></tr>}
                  </tbody>
                </table>
                <div className="mt-4 flex justify-between border-t-2 border-emerald-trust pt-3 font-display text-sm font-bold">
                  <span>Total</span>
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
                  <Row label="Passport code" value={String(data.passport_code ?? "")} />
                  <Row label="Identity status" value={String(data.kyc_status ?? "pending").toUpperCase()} />
                  <Row label="Verified rent months" value={data.verified_payment_months} />
                  <Row label="On-time verified months" value={data.on_time_months} />
                  <Row label="Score last updated" value={String(data.updated_at ?? "").slice(0, 10)} />
                </dl>
                <p className="mt-5 text-[0.68rem] text-ink-muted">Protected under Rwanda Law N° 058/2021 — National ID and phone numbers are never exposed on public passport scans.</p>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
