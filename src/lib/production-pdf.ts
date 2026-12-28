"use client";

import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import {
  BANK_INTEGRITY_FEE_RWF,
  RENT_VERIFICATION_FEE_RWF,
  TENANT_SCREENING_FEE_RWF,
  formatRwf,
  makeCode,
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
  doc.text(value, 553, y, { align: "right" });
}

function footer(doc: jsPDF, verifyUrl: string, qrDataUrl: string) {
  doc.addImage(qrDataUrl, "PNG", 42, 730, 62, 62);
  doc.setFontSize(8);
  doc.setFont("courier", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text("SCAN TO VERIFY ON INZUTRUST.RW", 116, 752);
  doc.text(verifyUrl, 116, 765);
  doc.text(`Issued ${new Date().toISOString()}  •  Live Supabase record`, 116, 778);
}

async function qr(url: string) {
  return QRCode.toDataURL(url, { width: 180, margin: 1, color: { dark: OBS, light: "#FFFFFF" } });
}

function save(doc: jsPDF, filename: string) {
  doc.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}

export async function downloadPaymentReceiptPdf(
  payment: PaymentRow,
  lease: LeaseRow | null,
  tenant: UserRow | null,
  owner: UserRow | null,
  origin = "https://inzutrust.rw",
) {
  const doc = baseDoc("Verified Rent Receipt", payment.receipt_code);
  let y = 128;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(INZ);
  doc.text("PAYMENT VERIFIED", 42, y);
  y += 28;
  line(doc, "Receipt code", payment.receipt_code, y); y += 20;
  line(doc, "Tenant", tenant?.full_name ?? payment.tenant_id, y); y += 20;
  line(doc, "Property owner", owner?.full_name ?? lease?.owner_id ?? "-", y); y += 20;
  line(doc, "Lease reference", lease?.lease_ref ?? payment.lease_id, y); y += 20;
  line(doc, "Rent (base + service charge)", formatRwf((lease?.monthly_rent_rwf ?? 0) + (lease?.service_charge_rwf ?? 0)), y); y += 20;
  line(doc, "Rent verification fee", formatRwf(payment.platform_fee_rwf || RENT_VERIFICATION_FEE_RWF), y); y += 20;
  line(doc, "Payment method", payment.payment_method.toUpperCase(), y); y += 20;
  line(doc, "Billing month", payment.billing_month ?? "-", y); y += 20;
  line(doc, "Due date", payment.due_date ?? "-", y); y += 20;
  line(doc, "Paid at", payment.paid_at ?? payment.created_at, y); y += 20;
  line(doc, "Days late", String(payment.days_late ?? 0), y); y += 20;
  line(doc, "Transaction reference", payment.transaction_ref ?? payment.receipt_code, y); y += 20;
  line(doc, "Status", payment.status.toUpperCase(), y);
  footer(doc, `${origin}/verify/${payment.receipt_code}`, await qr(`${origin}/verify/${payment.receipt_code}`));
  save(doc, `${payment.receipt_code}-INZUTRUST-receipt.pdf`);
}

export async function downloadDigitalLeasePdf(
  lease: LeaseRow,
  property: PropertyRow | null,
  unitLabel: string,
  tenant: UserRow | null,
  owner: UserRow | null,
  origin = "https://inzutrust.rw",
) {
  const doc = baseDoc("Digital Lease Agreement", lease.lease_ref);
  let y = 128;
  line(doc, "Property", property?.building_name ?? lease.business_name ?? lease.unit_id, y); y += 20;
  line(doc, "District / Sector", [property?.district, property?.sector].filter(Boolean).join(" / ") || "-", y); y += 20;
  line(doc, "Unit", unitLabel, y); y += 20;
  line(doc, "Landlord", owner?.full_name ?? lease.owner_id, y); y += 20;
  line(doc, "Tenant", tenant?.full_name ?? lease.tenant_id, y); y += 20;
  line(doc, "Monthly rent", formatRwf(lease.monthly_rent_rwf), y); y += 20;
  line(doc, "Service charge", formatRwf(lease.service_charge_rwf), y); y += 20;
  line(doc, "Security deposit (caution)", formatRwf(lease.deposit_rwf), y); y += 20;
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
    "2. A verified rent payment creates an immutable receipt and updates the Trust Score.",
    "3. The security deposit (caution) is held in escrow until move-out inspection.",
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
  line(doc, "Tenant signed at", lease.tenant_signed_at ?? "Pending", y); y += 20;
  line(doc, "Owner signed at", lease.owner_signed_at ?? "Pending", y);
  footer(doc, `${origin}/verify/${lease.lease_ref}`, await qr(`${origin}/verify/${lease.lease_ref}`));
  save(doc, `${lease.lease_ref}-INZUTRUST-digital-lease.pdf`);
}

export async function downloadScreeningReportPdf(
  check: PassportCheckRow,
  tenant: UserRow | null,
  score: TrustScoreRow | null,
  origin = "https://inzutrust.rw",
) {
  const doc = baseDoc("Notarized Tenant Screening Report", `PSP-${check.id.slice(0, 8).toUpperCase()}`);
  let y = 128;
  line(doc, "Applicant", tenant?.full_name ?? check.tenant_id, y); y += 20;
  line(doc, "National ID", tenant?.national_id ?? "-", y); y += 20;
  line(doc, "Phone", tenant?.phone ?? "-", y); y += 20;
  line(doc, "RDB TIN", tenant?.tin_number ?? "Not provided", y); y += 20;
  line(doc, "Trust score", score ? `${score.total_score} / 1000 · ${score.tier}` : "No score record", y); y += 20;
  line(doc, "Passport code", score?.passport_code ?? "-", y); y += 20;
  line(doc, "Screening fee", formatRwf(check.screening_fee_rwf || TENANT_SCREENING_FEE_RWF), y); y += 20;
  line(doc, "Checked at", check.created_at, y);
  const ref = `PSP-${check.id.slice(0, 8).toUpperCase()}`;
  footer(doc, `${origin}/verify/${ref}`, await qr(`${origin}/verify/${ref}`));
  save(doc, `${ref}-INZUTRUST-screening-report.pdf`);
}

export async function downloadBankCertificatePdf(
  check: BankIntegrityCheckRow,
  tenant: UserRow | null,
  institutionName: string,
  origin = "https://inzutrust.rw",
) {
  const doc = baseDoc("Bank Loan Integrity Certificate", `BIC-${check.id.slice(0, 8).toUpperCase()}`);
  let y = 128;
  line(doc, "Applicant", tenant?.full_name ?? check.tenant_id, y); y += 20;
  line(doc, "National ID", tenant?.national_id ?? "-", y); y += 20;
  line(doc, "Financial institution", institutionName, y); y += 20;
  line(doc, "Integrity score", `${check.integrity_score} / 100`, y); y += 20;
  line(doc, "Bank integrity check fee", formatRwf(BANK_INTEGRITY_FEE_RWF), y); y += 20;
  line(doc, "Issued at", check.created_at, y);
  const ref = `BIC-${check.id.slice(0, 8).toUpperCase()}`;
  footer(doc, `${origin}/verify/${ref}`, await qr(`${origin}/verify/${ref}`));
  save(doc, `${ref}-INZUTRUST-bank-certificate.pdf`);
}

export async function downloadRentalReportPdf(
  scopeLabel: string,
  items: { date: string; reference: string; tenant: string; property: string; amount_rwf: number; status: string }[],
  origin = "https://inzutrust.rw",
) {
  const reportCode = makeCode("RPT", 6);
  const doc = baseDoc("RRA / Bank Rental Report", reportCode);
  let y = 122;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text(scopeLabel, 42, y);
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
  let total = 0;
  doc.setFont("helvetica", "normal");
  for (const item of items) {
    total += item.amount_rwf;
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
  y += 12;
  doc.setDrawColor(GOLD);
  doc.line(42, y, 553, y);
  y += 22;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("TOTAL VERIFIED RENT", 42, y);
  doc.setTextColor(INZ);
  doc.text(formatRwf(total), 545, y, { align: "right" });
  footer(doc, `${origin}/verify/${reportCode}`, await qr(`${origin}/verify/${reportCode}`));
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
  origin = "https://inzutrust.rw",
) {
  const doc = baseDoc("Itemized Platform Fee Statement", statementCode);
  let y = 122;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text(scopeLabel, 42, y);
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
  footer(doc, `${origin}/verify/${statementCode}`, await qr(`${origin}/verify/${statementCode}`));
  save(doc, `${statementCode}-INZUTRUST-fee-statement.pdf`);
}
