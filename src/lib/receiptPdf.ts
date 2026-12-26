import { formatRwf, type PaymentRecord } from "@/lib/store";

export interface CertificateData {
  holder: string;
  nationalId: string;
  tin: string;
  score: number;
  onTimeMonths: number;
  issuedAt: string;
  reference: string;
}

/** Generate and download a signed, verifiable rent receipt PDF. */
export async function downloadReceiptPdf(
  receipt: PaymentRecord,
  verifyUrl: string,
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 110, "F");
  doc.setTextColor(248, 250, 252);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("INZUTRUST LTD", 44, 52);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.text("Kigali, Rwanda  •  Compliant with Law N° 058/2021", 44, 72);
  doc.setTextColor(217, 119, 6);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("VERIFIED RENT RECEIPT", pageWidth - 44, 52, { align: "right" });

  // Authenticity seal
  doc.setDrawColor(13, 148, 136);
  doc.setFillColor(204, 251, 241);
  doc.roundedRect(44, 134, pageWidth - 88, 46, 8, 8, "FD");
  doc.setTextColor(13, 148, 136);
  doc.setFontSize(11);
  doc.text("VERIFIED AUTHENTIC DOCUMENT — INZUTRUST LTD", pageWidth / 2, 162, {
    align: "center",
  });

  const rows: [string, string][] = [
    ["Receipt code", receipt.code],
    ["Issued to", receipt.tenant_name],
    ["Property owner", receipt.owner_name],
    ["Period", receipt.month],
    ["Base rent", formatRwf(receipt.base_rent_rwf)],
    ["Service charge", formatRwf(receipt.service_charge_rwf)],
    ["INZUTRUST verification fee", formatRwf(receipt.verification_fee_rwf)],
    ["Total paid", formatRwf(receipt.amount_rwf)],
    ["Payment type", receipt.payment_type === "full" ? "Full payment" : "Partial payment"],
    ["Payment channel", receipt.method.toUpperCase()],
    ["Issued on", new Date(receipt.created_at).toLocaleString("en-GB")],
    ["Status", "VERIFIED"],
  ];

  let y = 214;
  doc.setFontSize(10);
  for (const [label, value] of rows) {
    doc.setTextColor(71, 85, 105);
    doc.setFont("helvetica", "normal");
    doc.text(label, 48, y);
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.text(value, pageWidth - 48, y, { align: "right" });
    doc.setDrawColor(226, 232, 240);
    doc.line(44, y + 10, pageWidth - 44, y + 10);
    y += 27;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "This receipt is referenced in the INZUTRUST immutable rent ledger and complies with Law N° 058/2021.",
    44,
    y + 18,
  );
  doc.text(`Verify authenticity: ${verifyUrl}`, 44, y + 34);

  doc.setFont("helvetica", "bold");
  doc.setTextColor(13, 148, 136);
  doc.text(`AUTHENTICITY CODE: ${receipt.code}`, 44, y + 62);

  doc.save(`${receipt.code}-INZUTRUST-receipt.pdf`);
}

/** Generate and download the Bank Integrity Certificate PDF. */
export async function downloadCertificatePdf(data: CertificateData): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 120, "F");
  doc.setTextColor(248, 250, 252);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("INZUTRUST LTD", 44, 54);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.text("Verified Rental Trust Infrastructure • Kigali, Rwanda", 44, 76);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(217, 119, 6);
  doc.setFontSize(11);
  doc.text("BANK INTEGRITY CERTIFICATE", pageWidth - 44, 54, { align: "right" });

  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(2);
  doc.rect(44, 146, pageWidth - 88, 470);

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Certificate of Rent Payment Integrity", pageWidth / 2, 196, {
    align: "center",
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    "Issued at the request of the holder for lending assessment under Law N° 058/2021 consent.",
    pageWidth / 2,
    220,
    { align: "center" },
  );

  const rows: [string, string][] = [
    ["Holder", data.holder],
    ["National ID (verified)", data.nationalId],
    ["RDB TIN (verified)", data.tin],
    ["Verified Trust Score", `${data.score} / 1000`],
    ["Consecutive on-time months", String(data.onTimeMonths)],
    ["Certificate reference", data.reference],
    ["Date issued", new Date(data.issuedAt).toLocaleString("en-GB")],
  ];

  let y = 274;
  for (const [label, value] of rows) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(label, 74, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(value, pageWidth - 74, y, { align: "right" });
    doc.setDrawColor(226, 232, 240);
    doc.line(74, y + 10, pageWidth - 74, y + 10);
    y += 32;
  }

  doc.setFillColor(204, 251, 241);
  doc.setDrawColor(13, 148, 136);
  doc.roundedRect(74, y + 18, pageWidth - 148, 46, 8, 8, "FD");
  doc.setTextColor(13, 148, 136);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("VERIFIED AUTHENTIC DOCUMENT — INZUTRUST LTD", pageWidth / 2, y + 46, {
    align: "center",
  });

  doc.save(`${data.reference}-INZUTRUST-certificate.pdf`);
}
