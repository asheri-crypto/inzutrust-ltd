import type { jsPDF } from "jspdf";
import { formatRwf, type PaymentRecord } from "@/lib/store";
import type {
  BankIntegrityCheckRecord,
  OwnerCollectionRecord,
  PassportCheckRecord,
  UnitRecord,
} from "@/lib/sprint3-store";

const EMERALD: [number, number, number] = [13, 148, 136];
const GOLD: [number, number, number] = [217, 119, 6];
const OBSIDIAN: [number, number, number] = [15, 23, 42];
const SLATE: [number, number, number] = [71, 85, 105];

function header(doc: jsPDF, title: string) {
  const width = doc.internal.pageSize.getWidth();
  doc.setFillColor(...OBSIDIAN);
  doc.rect(0, 0, width, 104, "F");
  doc.setTextColor(248, 250, 252);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(21);
  doc.text("INZUTRUST LTD", 44, 48);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text("Verified Rental Trust Infrastructure • Kigali, Rwanda • Law N° 058/2021", 44, 70);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...GOLD);
  doc.text(title, width - 44, 48, { align: "right" });
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(1.8);
  doc.line(44, 104, width - 44, 104);
  return width;
}

function seal(doc: jsPDF, ref: string, width: number, y: number) {
  const accent = [...EMERALD] as [number, number, number];
  doc.setFillColor(204, 251, 241);
  doc.setDrawColor(...accent);
  doc.roundedRect(44, y, width - 88, 44, 8, 8, "FD");
  doc.setTextColor(...accent);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("VERIFIED AUTHENTIC DOCUMENT — INZUTRUST LTD", width / 2, y + 21, { align: "center" });
  doc.setFontSize(8);
  doc.setTextColor(...SLATE);
  doc.setFont("helvetica", "normal");
  doc.text(`Reference: ${ref}  •  Issued ${new Date().toISOString().slice(0, 10)}`, width / 2, y + 35, {
    align: "center",
  });
}

function row(doc: jsPDF, label: string, value: string, y: number, width: number) {
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...SLATE);
  doc.setFontSize(10);
  doc.text(label, 56, y);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...OBSIDIAN);
  doc.text(value, width - 56, y, { align: "right" });
  doc.setDrawColor(226, 232, 240);
  doc.line(56, y + 9, width - 56, y + 9);
}

/** Screen 7 — Notarized Verified Rental Passport screening report. */
export async function downloadScreeningReportPdf(
  check: PassportCheckRecord,
  tenantIdentity: { full_name: string; national_id: string; tin: string; score: number; streak_months: number },
) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const width = header(doc, "NOTARIZED PASSPORT REPORT");

  doc.setTextColor(...OBSIDIAN);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text("Verified Rental Passport Report", 56, 152);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...SLATE);
  doc.text("Issued under tenant consent (Law N° 058/2021) following 6-digit approval PIN verification.", 56, 172);

  const rows: [string, string][] = [
    ["Tenant", tenantIdentity.full_name],
    ["National ID", tenantIdentity.national_id],
    ["RDB TIN", tenantIdentity.tin],
    ["Verified trust score", `${check.trust_score} / 1000`],
    ["Consecutive on-time months", String(tenantIdentity.streak_months)],
    ["Risk level", check.risk_level.toUpperCase()],
    ["Recommended advance months", String(check.recommended_advance_months)],
    ["Requested by", check.owner_name],
    ["Consent verification fee", formatRwf(check.fee_rwf)],
    ["Check reference", check.report_ref],
  ];
  let y = 216;
  for (const [label, value] of rows) {
    row(doc, label, value, y, width);
    y += 32;
  }

  seal(doc, check.report_ref, width, y + 16);
  doc.save(`${check.report_ref}-INZUTRUST-passport-report.pdf`);
}

/** Screen 11 — RRA rental tax statement and bank loan income proof. */
export async function downloadRentalReportPdf(options: {
  kind: "rra" | "bank";
  ownerName: string;
  ownerTin: string;
  units: UnitRecord[];
  payments: PaymentRecord[];
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const width = header(
    doc,
    options.kind === "rra" ? "RRA RENTAL TAX STATEMENT" : "BANK LOAN INCOME PROOF",
  );
  const year = new Date().getFullYear();

  doc.setTextColor(...OBSIDIAN);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text(
    options.kind === "rra"
      ? "Annual Rental Income Statement"
      : "Verified Rental Income Proof",
    56,
    150,
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE);
  doc.text(
    options.kind === "rra"
      ? "Prepared for Rwanda Revenue Authority rental income declaration."
      : "Prepared as complementary verified rental income evidence for lending review (Non-CRB).",
    56,
    170,
  );

  let y = 206;
  row(doc, "Property owner", options.ownerName, y, width);
  y += 30;
  row(doc, "Owner RDB TIN", options.ownerTin, y, width);
  y += 30;
  row(doc, "Tax / reporting year", String(year), y, width);
  y += 30;
  row(doc, "Managed units", `${options.units.length} (${options.units.filter((u) => u.status === "occupied").length} occupied)`, y, width);
  y += 42;

  const monthly = new Map<string, number>();
  for (const payment of options.payments) {
    if (!payment.month.startsWith(String(year))) continue;
    monthly.set(payment.month, (monthly.get(payment.month) ?? 0) + payment.amount_rwf);
  }
  const months = Array.from(monthly.keys()).sort();
  const total = months.reduce((sum, m) => sum + (monthly.get(m) ?? 0), 0);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...OBSIDIAN);
  doc.text("Monthly verified collections", 56, y);
  y += 22;

  for (const month of months) {
    row(doc, month, formatRwf(monthly.get(month) ?? 0), y, width);
    y += 26;
    if (y > 700) {
      doc.addPage();
      y = 70;
    }
  }
  y += 16;
  doc.setFillColor(204, 251, 241);
  doc.roundedRect(56, y - 12, width - 112, 38, 6, 6, "F");
  doc.setTextColor(...EMERALD);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Total verified rental income", 72, y + 12);
  doc.text(formatRwf(total), width - 72, y + 12, { align: "right" });

  const ref = `INZ-${options.kind === "rra" ? "RRA" : "BNK"}-${year}-${options.ownerTin.slice(-5)}`;
  seal(doc, ref, width, Math.min(y + 58, 730));
  doc.save(`${ref}-INZUTRUST-${options.kind === "rra" ? "rra-statement" : "income-proof"}.pdf`);
}

/** Screen 14 — Bank integrity certificate with embedded QR verification code. */
export async function downloadBankIntegrityCertificatePdf(
  check: BankIntegrityCheckRecord,
  tenantIdentity: { full_name: string; national_id: string; tin: string; branch?: string },
  verifyUrl: string,
) {
  const { jsPDF } = await import("jspdf");
  const QRCode = await import("qrcode");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const width = header(doc, "BANK INTEGRITY CERTIFICATE");

  doc.setDrawColor(...GOLD);
  doc.setLineWidth(2);
  doc.rect(44, 130, width - 88, 570);

  doc.setTextColor(...OBSIDIAN);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Verified Tenant Financial Integrity Certificate", width / 2, 180, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE);
  doc.text(
    "Consent-Based Rental Integrity Verification (Complementary Behavioral Data — Non-CRB)",
    width / 2,
    202,
    { align: "center" },
  );

  const rows: [string, string][] = [
    ["Applicant", tenantIdentity.full_name],
    ["National ID (verified)", tenantIdentity.national_id],
    ["RDB TIN (verified)", tenantIdentity.tin],
    ["Integrity Score (0–100)", `${check.integrity_score} / 100`],
    ["Verified monthly rent commitment", formatRwf(check.monthly_rent_commitment_rwf)],
    ["Consecutive on-time streak", `${check.on_time_streak_months} months`],
    ["Estimated monthly instalment", formatRwf(Math.round((check.debt_to_rent_pct / 100) * check.monthly_rent_commitment_rwf))],
    ["Debt-to-rent affordability", `${check.debt_to_rent_pct}% • ${check.affordability}`],
    ["Requested loan amount", formatRwf(check.loan_amount_rwf)],
    ["Institution / branch", `${check.institution_name}${tenantIdentity.branch ? ` — ${tenantIdentity.branch}` : ""}`],
    ["Loan officer", check.loan_officer],
    ["Institutional check fee", formatRwf(check.fee_rwf)],
    ["Certificate reference", check.certificate_ref],
  ];

  let y = 248;
  for (const [label, value] of rows) {
    row(doc, label, value, y, width);
    y += 31;
  }

  try {
    const qr = await QRCode.toDataURL(verifyUrl, { width: 180, margin: 1, color: { dark: "#0F172A", light: "#FFFFFF" } });
    doc.addImage(qr, "PNG", width - 150, y + 8, 92, 92);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...SLATE);
    doc.text("Scan to verify certificate", width - 104, y + 112, { align: "center" });
  } catch {
    // QR rendering is best-effort; the certificate reference remains valid.
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE);
  doc.text("Non-CRB complementary behavioral data. Not a credit bureau score.", 72, y + 34);
  doc.text("Issued with the applicant's 6-digit consent PIN under Law N° 058/2021.", 72, y + 50);
  doc.text(verifyUrl, 72, y + 70);

  seal(doc, check.certificate_ref, width, y + 128);
  doc.save(`${check.certificate_ref}-INZUTRUST-integrity-certificate.pdf`);
}

/** Screen 8 — Bilingual digital lease with dual OTP signature stamps. */
export async function downloadDigitalLeasePdf(options: {
  reference: string;
  contractType: "residential" | "commercial";
  propertyName: string;
  unitCode: string;
  floor: string;
  tenantName: string;
  ownerName: string;
  depositRwf: number;
  monthlyRentRwf: number;
  serviceChargeRwf: number;
  startDate: string;
  endDate: string;
  clauses: string[];
  tenantSignedAt?: string;
  ownerSignedAt?: string;
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const width = header(doc, "DIGITAL LEASE • KINY / ENG");

  doc.setTextColor(...OBSIDIAN);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Verified Digital Rental Lease", 56, 146);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE);
  doc.text(
    "Bilingual lease record (KINY / ENG) archived under tenant consent • Law N° 058/2021",
    56,
    164,
  );

  const details: [string, string][] = [
    ["Lease reference", options.reference],
    ["Contract type", options.contractType.toUpperCase()],
    ["Property / unit", `${options.propertyName} · ${options.unitCode} (${options.floor})`],
    ["Tenant", options.tenantName],
    ["Property owner", options.ownerName],
    ["Monthly rent + service", formatRwf(options.monthlyRentRwf + options.serviceChargeRwf)],
    ["Caution deposit", formatRwf(options.depositRwf)],
    ["Lease term", `${options.startDate} → ${options.endDate}`],
    ["Tenant OTP stamp", options.tenantSignedAt ? `SIGNED · ${new Date(options.tenantSignedAt).toLocaleString()}` : "PENDING"],
    ["Owner OTP stamp", options.ownerSignedAt ? `SIGNED · ${new Date(options.ownerSignedAt).toLocaleString()}` : "PENDING"],
  ];

  let y = 198;
  for (const [label, value] of details) {
    row(doc, label, value.slice(0, 72), y, width);
    y += 28;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...OBSIDIAN);
  doc.text("Lease clauses / Ibingo by'Amasezerano", 56, y + 16);
  y += 32;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE);
  for (const clause of options.clauses) {
    const lines = doc.splitTextToSize(`• ${clause}`, width - 112) as string[];
    if (y + lines.length * 12 > 730) {
      doc.addPage();
      y = 64;
    }
    doc.text(lines, 56, y);
    y += lines.length * 12 + 6;
  }

  if (y + 60 > 780) {
    doc.addPage();
    y = 64;
  }
  seal(doc, options.reference, width, y + 12);
  doc.save(`${options.reference}-INZUTRUST-digital-lease.pdf`);
}

/** Helper for building a compact ledger slice in PDFs if needed. */
export function sumCollections(rows: OwnerCollectionRecord[]) {
  return rows.reduce((sum, row) => sum + (row as PaymentRecord).amount_rwf, 0);
}
