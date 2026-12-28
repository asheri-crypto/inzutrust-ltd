"use client";

import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { apiFetch } from "@/lib/auth";
import {
  BANK_INTEGRITY_FEE_RWF,
  RENT_VERIFICATION_FEE_RWF,
  TENANT_SCREENING_FEE_RWF,
  formatRwf,
  isPaymentVerified,
  makeCode,
  paymentMethodLabel,
  tierLabel,
  type BankIntegrityCheckRow,
  type LeaseRow,
  type PassportCheckRow,
  type PaymentRow,
  type PropertyRow,
  type TrustScoreRow,
  type UserRow,
} from "@/lib/data";

const INZ = "#0D9488";
const OBS = "#0F172A";
const GOLD = "#D97706";
const AMBER_DARK = "#B45309";
const RED = "#DC2626";

export function resolvePdfOrigin(origin?: string): string {
  if (origin && origin.trim()) return origin.replace(/\/$/, "");
  if (typeof window !== "undefined" && window.location?.origin) return window.location.origin;
  return "http://localhost:3000";
}

function baseDoc(title: string, reference: string) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setFillColor(OBS);
  doc.rect(0, 0, 595, 92, "F");
  doc.setTextColor(248, 250, 252);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19);
  doc.text("INZUTRUST LTD", 42, 42);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(203, 213, 225);
  doc.text("Kigali, Rwanda  •  Compliant with Law N° 058/2021", 42, 60);
  doc.text(title.toUpperCase(), 42, 76);
  doc.setTextColor(252, 211, 77);
  doc.setFont("courier", "bold");
  doc.setFontSize(9);
  doc.text(reference, 553, 42, { align: "right" });
  doc.setTextColor(OBS);
  return doc;
}

function line(doc: jsPDF, label: string, value: string, y: number) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text(label, 42, y);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(OBS);
  doc.text(String(value), 553, y, { align: "right", maxWidth: 360 });
}

function footer(doc: jsPDF, verifyUrl: string, qrDataUrl: string) {
  doc.addImage(qrDataUrl, "PNG", 42, 730, 62, 62);
  doc.setFontSize(8);
  doc.setFont("courier", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text("SCAN TO VERIFY LIVE ON INZUTRUST", 116, 752);
  doc.text(verifyUrl, 116, 765, { maxWidth: 430 });
  doc.text(`Issued ${new Date().toISOString()}  •  Live Supabase record`, 116, 778);
}

async function qr(url: string) {
  return QRCode.toDataURL(url, { width: 180, margin: 1, color: { dark: OBS, light: "#FFFFFF" } });
}

function save(doc: jsPDF, filename: string) {
  doc.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}

export type ReceiptLifecycle = "verified" | "pending" | "rejected";

export function resolveReceiptLifecycle(payment: PaymentRow, explicit?: ReceiptLifecycle): ReceiptLifecycle {
  if (explicit) return explicit;
  const ext = payment as PaymentRow & { lifecycle_status?: string; meta?: { state?: string } | null };
  if (ext.lifecycle_status === "verified" || ext.lifecycle_status === "pending" || ext.lifecycle_status === "rejected") {
    return ext.lifecycle_status;
  }
  if (ext.lifecycle_status === "failed") return "rejected";
  if (isPaymentVerified(payment)) return "verified";
  if (ext.meta?.state === "rejected") return "rejected";
  return "pending";
}

export async function downloadPaymentReceiptPdf(
  payment: PaymentRow,
  lease: LeaseRow | null,
  tenant: UserRow | null,
  owner: UserRow | null,
  origin?: string,
  explicitLifecycle?: ReceiptLifecycle,
) {
  const base = resolvePdfOrigin(origin);
  const lifecycle = resolveReceiptLifecycle(payment, explicitLifecycle);
  const verified = lifecycle === "verified";

  const doc = baseDoc(
    verified ? "Verified Rent Receipt" : lifecycle === "pending" ? "Payment Submission Slip (Pending)" : "Unconfirmed Payment Notice",
    payment.receipt_code,
  );
  let y = 128;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(verified ? INZ : lifecycle === "rejected" ? RED : AMBER_DARK);
  const headline = verified ? "PAYMENT VERIFIED" : lifecycle === "rejected" ? "PAYMENT NOT CONFIRMED" : "PENDING LANDLORD CONFIRMATION";
  doc.text(headline, 42, y);
  y += 16;

  if (!verified) {
    doc.setFillColor(lifecycle === "rejected" ? "#FEF2F2" : "#FFFBEB");
    doc.roundedRect(42, y - 4, 511, 46, 6, 6, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(lifecycle === "rejected" ? RED : AMBER_DARK);
    doc.text(
      lifecycle === "rejected"
        ? "The landlord could not confirm receipt of these funds. This document is not a valid rent receipt."
        : "This is a payment submission slip, NOT a verified rent receipt. The landlord must confirm receipt of funds before it counts toward Trust Score.",
      52,
      y + 10,
      { maxWidth: 490 },
    );
    y += 58;
  } else {
    y += 10;
  }

  const rentRw = Number(payment.rent_amount_paid_rwf ?? (lease ? lease.monthly_rent_rwf + lease.service_charge_rwf : 0));
  const feeRw = Number(payment.platform_fee_rwf || RENT_VERIFICATION_FEE_RWF);
  const totalRw = Number(payment.total_paid_rwf ?? rentRw + feeRw);

  line(doc, "Receipt / submission code", payment.receipt_code, y); y += 20;
  line(doc, "Tenant", tenant?.full_name ?? payment.tenant_id, y); y += 20;
  line(doc, "Property owner", owner?.full_name ?? lease?.owner_id ?? "-", y); y += 20;
  line(doc, "Lease reference", lease?.lease_ref ?? payment.lease_id, y); y += 20;
  line(doc, "Rent (base + service charge)", formatRwf(rentRw), y); y += 20;
  line(doc, "Rent verification fee", formatRwf(feeRw), y); y += 20;
  line(doc, "Total amount due", formatRwf(totalRw), y); y += 20;
  line(doc, "Payment method", paymentMethodLabel(payment.payment_method), y); y += 20;
  line(doc, "Billing month", payment.billing_month ?? "-", y); y += 20;
  line(doc, "Due date", payment.due_date ?? "-", y); y += 20;
  line(doc, "Submitted at", payment.created_at, y); y += 20;
  line(doc, verified ? "Verified paid at" : "Verified paid at", verified ? (payment.paid_at ?? "-") : "Awaiting confirmation", y); y += 20;
  if (verified) {
    line(doc, "Days late at confirmation", String(payment.days_late ?? 0), y); y += 20;
  }
  line(doc, "Transaction reference", verified ? (payment.transaction_ref ?? payment.receipt_code) : "Pending confirmation", y); y += 20;
  line(doc, "Trust Score impact", verified ? "Included in verified payment history" : "Not yet counted (unverified)", y);

  const verifyUrl = `${base}/verify/${payment.receipt_code}`;
  footer(doc, verifyUrl, await qr(verifyUrl));
  save(doc, `${payment.receipt_code}-INZUTRUST-${verified ? "receipt" : "PENDING-slip"}.pdf`);
}

export async function downloadDigitalLeasePdf(
  lease: LeaseRow,
  property: PropertyRow | null,
  unitLabel: string,
  tenant: UserRow | null,
  owner: UserRow | null,
  origin?: string,
) {
  const base = resolvePdfOrigin(origin);
  const doc = baseDoc("Digital Lease Agreement", lease.lease_ref);
  let y = 128;
  line(doc, "Lease status", lease.status.toUpperCase(), y); y += 20;
  line(doc, "Property", property?.building_name ?? lease.business_name ?? lease.unit_id, y); y += 20;
  line(doc, "District / Sector", [property?.district, property?.sector].filter(Boolean).join(" / ") || "-", y); y += 20;
  line(doc, "Unit", unitLabel, y); y += 20;
  line(doc, "Landlord", owner?.full_name ?? lease.owner_id, y); y += 20;
  line(doc, "Tenant", tenant?.full_name ?? lease.tenant_id, y); y += 20;
  line(doc, "Monthly rent", formatRwf(lease.monthly_rent_rwf), y); y += 20;
  line(doc, "Service charge", formatRwf(lease.service_charge_rwf), y); y += 20;
  line(doc, "Security deposit (caution)", formatRwf(lease.deposit_rwf), y); y += 20;
  line(doc, "Advance rent (months)", String(lease.advance_months ?? 1), y); y += 20;
  line(doc, "Term", `${lease.start_date} to ${lease.end_date}`, y); y += 20;
  line(doc, "Due day / Grace period", `Day ${lease.due_day_of_month} / ${lease.grace_period_days} days`, y); y += 24;
  doc.setDrawColor(226, 232, 240);
  doc.line(42, y, 553, y);
  y += 22;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(OBS);
  doc.text("Lease Clauses", 42, y);
  y += 18;
  const clauses = [
    "1. The tenant shall pay the agreed rent on or before the due day of each month.",
    "2. A verified rent payment creates a verifiable receipt and updates the Trust Score (0-100).",
    "3. The security deposit (caution) is tracked in escrow until move-out inspection and refund.",
    "4. Termination or renewal requires written notice consistent with Rwandan tenancy law.",
    "5. Personal data is processed under Law N° 058/2021 on the Protection of Personal Data.",
  ];
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  for (const clause of clauses) {
    doc.text(clause, 42, y, { maxWidth: 510 });
    y += 24;
  }
  y += 12;
  line(doc, "Tenant signed at", lease.tenant_signed_at ?? "Pending tenant signature", y); y += 20;
  line(doc, "Owner signed at", lease.owner_signed_at ?? "Pending landlord signature", y);
  const verifyUrl = `${base}/verify/${encodeURIComponent(lease.lease_ref)}`;
  footer(doc, verifyUrl, await qr(verifyUrl));
  save(doc, `${lease.lease_ref}-INZUTRUST-digital-lease.pdf`);
}

export interface ScreeningPdfMeta {
  ref?: string;
  scoreValue?: number;
  tierLabel?: string;
  verifiedCount?: number;
  onTimeCount?: number;
  lateCount?: number;
  requesterName?: string;
  consentRef?: string;
  nationalIdDisplay?: string;
}

export async function downloadScreeningReportPdf(
  check: PassportCheckRow,
  tenant: UserRow | null,
  score: TrustScoreRow | null,
  origin?: string,
  meta?: ScreeningPdfMeta,
) {
  const base = resolvePdfOrigin(origin);
  const ref = meta?.ref || `PSP-${check.id.slice(0, 8).toUpperCase()}`;
  const scoreVal = meta?.scoreValue ?? score?.total_score ?? 70;
  const tierStr = meta?.tierLabel ?? tierLabel(score?.tier ?? check.verdict_tier ?? "bronze");

  const doc = baseDoc("Notarized Tenant Screening Report", ref);
  let y = 128;
  line(doc, "Applicant", tenant?.full_name ?? check.tenant_id, y); y += 20;
  line(doc, "National ID", meta?.nationalIdDisplay ?? (tenant?.national_id ? tenant.national_id : "Protected (consent-gated)"), y); y += 20;
  line(doc, "Phone", tenant?.phone ?? "-", y); y += 20;
  line(doc, "KYC status", (tenant?.kyc_status ?? "pending").toUpperCase(), y); y += 20;
  line(doc, "Trust Score (0–100)", `${Math.round(scoreVal)} / 100`, y); y += 20;
  line(doc, "Trust tier", tierStr, y); y += 20;
  if (meta?.verifiedCount !== undefined) {
    line(doc, "Verified rent months", `${meta.verifiedCount} (${meta.onTimeCount ?? 0} on time, ${meta.lateCount ?? 0} late past grace)`, y); y += 20;
  }
  line(doc, "Consent reference", meta?.consentRef || "Tenant consent PIN verified", y); y += 20;
  if (meta?.requesterName) {
    line(doc, "Requested by (landlord)", meta.requesterName, y); y += 20;
  }
  line(doc, "Screening fee", formatRwf(check.screening_fee_rwf || TENANT_SCREENING_FEE_RWF), y); y += 20;
  line(doc, "Checked at", check.created_at, y);
  const verifyUrl = `${base}/verify/${ref}`;
  footer(doc, verifyUrl, await qr(verifyUrl));
  save(doc, `${ref}-INZUTRUST-screening-report.pdf`);
}

export interface BankPdfMeta {
  ref?: string;
  verdictLabel?: string;
  feeRwf?: number;
  verifiedMonthlyRent?: number;
  loanAmount?: number;
  consecutiveMonths?: number;
  nationalIdDisplay?: string;
  institutionType?: string;
}

export async function downloadBankCertificatePdf(
  check: BankIntegrityCheckRow,
  tenant: UserRow | null,
  institutionName: string,
  origin?: string,
  meta?: BankPdfMeta,
) {
  const base = resolvePdfOrigin(origin);
  const ref = meta?.ref || check.verification_ref || `BIC-${check.id.slice(0, 8).toUpperCase()}`;
  const doc = baseDoc("Bank Loan Integrity Certificate", ref);
  let y = 128;
  line(doc, "Applicant", tenant?.full_name ?? check.tenant_id, y); y += 20;
  line(doc, "National ID", meta?.nationalIdDisplay ?? (tenant?.national_id ? tenant.national_id : "Protected (consent-gated)"), y); y += 20;
  line(doc, "Financial institution", institutionName, y); y += 20;
  if (meta?.institutionType) {
    line(doc, "Institution category", meta.institutionType, y); y += 20;
  }
  line(doc, "Integrity score (0–100)", `${Math.round(check.integrity_score)} / 100`, y); y += 20;
  line(doc, "Integrity verdict", meta?.verdictLabel ?? check.integrity_verdict ?? "Moderate Reliability", y); y += 20;
  line(doc, "Verified monthly rent", formatRwf(meta?.verifiedMonthlyRent ?? check.verified_monthly_rent_rwf ?? 0), y); y += 20;
  line(doc, "Consecutive on-time months", String(meta?.consecutiveMonths ?? check.consecutive_on_time_months ?? 0), y); y += 20;
  if (meta?.loanAmount) {
    line(doc, "Loan amount requested", formatRwf(meta.loanAmount), y); y += 20;
  }
  line(doc, "Bank integrity check fee", formatRwf(meta?.feeRwf ?? BANK_INTEGRITY_FEE_RWF), y); y += 20;
  line(doc, "Issued at", check.created_at, y);
  const verifyUrl = `${base}/verify/${ref}`;
  footer(doc, verifyUrl, await qr(verifyUrl));
  save(doc, `${ref}-INZUTRUST-bank-certificate.pdf`);
}

export async function downloadRentalReportPdf(
  scopeLabel: string,
  items: { date: string; reference: string; tenant: string; property: string; amount_rwf: number; status: string }[],
  origin?: string,
) {
  const base = resolvePdfOrigin(origin);
  const reportCode = makeCode("RPT", 6);
  const total = items.reduce((s, i) => s + i.amount_rwf, 0);

  // Persist snapshot so the QR code resolves to the exact figures on this PDF.
  try {
    await apiFetch("/api/documents", {
      method: "POST",
      body: JSON.stringify({
        code: reportCode,
        kind: "report",
        payload: {
          kind: "report",
          scope: scopeLabel,
          items,
          total_rwf: total,
          issued_to: scopeLabel,
          summary: `${items.length} verified rent record(s), total ${formatRwf(total)}`,
        },
      }),
    });
  } catch {
    // PDF still downloads; verification page will report unregistered snapshot honestly if offline.
  }

  const doc = baseDoc("RRA / Bank Rental Report", reportCode);
  let y = 122;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text(scopeLabel, 42, y, { maxWidth: 510 });
  y += 26;
  doc.setFillColor(241, 245, 249);
  doc.rect(42, y - 12, 511, 22, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(OBS);
  doc.text("DATE", 48, y + 2);
  doc.text("RECEIPT / LEASE", 128, y + 2);
  doc.text("TENANT", 255, y + 2);
  doc.text("PROPERTY", 360, y + 2);
  doc.text("AMOUNT", 545, y + 2, { align: "right" });
  y += 24;
  doc.setFont("helvetica", "normal");
  for (const item of items) {
    if (y > 690) {
      doc.addPage();
      y = 60;
    }
    doc.text(item.date.slice(0, 10), 48, y);
    doc.text(item.reference.slice(0, 20), 128, y);
    doc.text(item.tenant.slice(0, 22), 255, y);
    doc.text(item.property.slice(0, 22), 360, y);
    doc.text(formatRwf(item.amount_rwf), 545, y, { align: "right" });
    y += 19;
  }
  if (!items.length) {
    doc.text("No verified rent payments recorded in this period.", 48, y);
    y += 19;
  }
  y += 12;
  doc.setDrawColor(GOLD);
  doc.line(42, y, 553, y);
  y += 22;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("TOTAL VERIFIED RENT", 42, y);
  doc.setTextColor(INZ);
  doc.text(formatRwf(total), 545, y, { align: "right" });
  const verifyUrl = `${base}/verify/${reportCode}`;
  footer(doc, verifyUrl, await qr(verifyUrl));
  save(doc, `${reportCode}-INZUTRUST-rental-report.pdf`);
  return reportCode;
}

export interface FeeLedgerItem {
  date: string;
  category: string;
  reference: string;
  amount_rwf: number;
}

export async function downloadFeeStatementPdf(
  statementCode: string,
  items: FeeLedgerItem[],
  scopeLabel: string,
  origin?: string,
) {
  const base = resolvePdfOrigin(origin);
  const doc = baseDoc("Itemized Platform Fee Statement", statementCode);
  let y = 122;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text(scopeLabel, 42, y, { maxWidth: 510 });
  y += 26;
  doc.setFillColor(241, 245, 249);
  doc.rect(42, y - 12, 511, 22, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(OBS);
  doc.text("DATE", 48, y + 2);
  doc.text("CATEGORY", 130, y + 2);
  doc.text("REFERENCE", 300, y + 2);
  doc.text("AMOUNT", 545, y + 2, { align: "right" });
  y += 24;
  let total = 0;
  doc.setFont("helvetica", "normal");
  for (const item of items) {
    total += item.amount_rwf;
    if (y > 690) {
      doc.addPage();
      y = 60;
    }
    doc.text(item.date.slice(0, 10), 48, y);
    doc.text(item.category.slice(0, 34), 130, y);
    doc.text(item.reference.slice(0, 28), 300, y);
    doc.text(formatRwf(item.amount_rwf), 545, y, { align: "right" });
    y += 19;
  }
  y += 12;
  doc.setDrawColor(GOLD);
  doc.line(42, y, 553, y);
  y += 22;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("TOTAL ITEMIZED FEES", 42, y);
  doc.setTextColor(INZ);
  doc.text(formatRwf(total), 545, y, { align: "right" });
  const verifyUrl = `${base}/verify/${statementCode}`;
  footer(doc, verifyUrl, await qr(verifyUrl));
  save(doc, `${statementCode}-INZUTRUST-fee-statement.pdf`);
}

export async function downloadPassportPdf(
  score: TrustScoreRow,
  user: UserRow,
  stats?: { verifiedMonths?: number; onTimeMonths?: number },
  origin?: string,
) {
  const base = resolvePdfOrigin(origin);
  const doc = baseDoc("INZUTRUST Digital Trust Passport", score.passport_code);
  let y = 132;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(INZ);
  doc.text("VERIFIABLE TRUST PASSPORT", 42, y);
  y += 22;
  doc.setFontSize(34);
  doc.setTextColor(OBS);
  doc.text(`${Math.round(Number(score.total_score))} / 100`, 42, y + 20);
  y += 50;
  line(doc, "Full legal name", user.full_name, y); y += 20;
  line(doc, "Account role", user.owner_invite_code || user.role_default === "owner" ? "Property Owner" : "Tenant", y); y += 20;
  line(doc, "Identity status", (user.kyc_status ?? "pending").toUpperCase(), y); y += 20;
  line(doc, "Trust tier", tierLabel(score.tier, Boolean(user.owner_invite_code)), y); y += 20;
  line(doc, "6-digit Passport / Consent code", score.passport_code, y); y += 20;
  if (stats?.verifiedMonths !== undefined) {
    line(doc, "Verified rent months", `${stats.verifiedMonths} (${stats.onTimeMonths ?? 0} on time)`, y); y += 20;
  }
  line(doc, "Score last updated", score.updated_at, y); y += 20;
  line(doc, "Data protection", "Law N° 058/2021 (no raw National ID on public scan)", y);
  const verifyUrl = `${base}/verify/${score.passport_code}`;
  footer(doc, verifyUrl, await qr(verifyUrl));
  save(doc, `INZUTRUST-passport-${score.passport_code}.pdf`);
}
