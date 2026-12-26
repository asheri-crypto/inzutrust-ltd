"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, ShieldAlert } from "lucide-react";
import { QrVerifyIcon, VerifiedSealIcon } from "@/components/Icons";
import { InzuTrustLogo } from "@/components/InzuTrustLogo";
import { useAppContext } from "@/context/AppContext";
import { downloadReceiptPdf } from "@/lib/receiptPdf";
import { formatRwf, getReceiptByCode, type PaymentRecord } from "@/lib/store";

export default function PublicVerifyPage() {
  const params = useParams<{ code: string }>();
  const code = Array.isArray(params?.code) ? params.code[0] : params?.code ?? "";
  const { t, language } = useAppContext();
  const [receipt, setReceipt] = useState<PaymentRecord | undefined>();
  const [checked, setChecked] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [origin, setOrigin] = useState("https://inzutrust.rw");

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setReceipt(getReceiptByCode(code));
      setChecked(true);
      if (typeof window !== "undefined") setOrigin(window.location.origin);
    });
    return () => {
      active = false;
    };
  }, [code]);

  useEffect(() => {
    if (!receipt) return;
    let active = true;
    const verifyUrl = `${origin}/verify/${encodeURIComponent(receipt.code)}`;
    void import("qrcode").then(({ default: QRCode }) =>
      QRCode.toDataURL(verifyUrl, {
        width: 260,
        margin: 1,
        color: { dark: "#0D9488", light: "#FFFFFF" },
      }),
    ).then((url) => {
      if (active) setQrDataUrl(url);
    }).catch(() => {
      if (active) setQrDataUrl("");
    });
    return () => {
      active = false;
    };
  }, [receipt, origin]);

  const locale = { kiny: "rw", eng: "en-GB", fre: "fr-FR", kisw: "sw-TZ" }[language] ?? "en-GB";

  return (
    <div className="min-h-screen bg-canvas px-4 py-8 text-ink sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" aria-label="INZUTRUST LTD home">
            <InzuTrustLogo tone="auto" size="md" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("verify.backHome")}
          </Link>
        </div>

        <p className="font-mono text-[0.68rem] uppercase tracking-[0.2em] text-emerald-trust">
          {t("verify.eyebrow")}
        </p>

        {!checked ? (
          <div className="executive-card mt-4 p-8 text-center text-sm text-ink-muted">
            {t("common.loading")}
          </div>
        ) : !receipt ? (
          <div className="executive-card mt-4 p-8">
            <div className="flex items-center gap-3 text-champagne">
              <ShieldAlert className="h-7 w-7" />
              <h1 className="font-display text-2xl font-extrabold text-ink">
                {t("verify.invalidTitle")}
              </h1>
            </div>
            <p className="mt-3 text-sm text-ink-muted">{t("verify.invalidBody")}</p>
            <p className="mt-4 font-mono text-xs text-ink-muted">Code: {code}</p>
          </div>
        ) : (
          <div className="executive-card mt-4 overflow-hidden p-0">
            {/* Large Emerald Teal authenticity seal */}
            <div className="border-b-4 border-emerald-trust bg-emerald-trust px-6 py-8 text-center text-white">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-white/70 bg-white/10">
                <VerifiedSealIcon size={48} className="text-white" />
              </div>
              <h1 className="mt-4 font-display text-xl font-extrabold tracking-[0.02em] sm:text-2xl">
                {t("verify.seal")}
              </h1>
              <p className="mt-2 text-sm text-emerald-50">{t("verify.sealSub")}</p>
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-mono text-[0.65rem] uppercase tracking-wider">
                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                {t("verify.verifiedNow")}
              </p>
            </div>

            <div className="grid gap-6 p-6 sm:grid-cols-[minmax(0,1fr)_210px]">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">
                  {t("verify.details")}
                </h2>
                <dl className="mt-4 divide-y divide-line text-sm">
                  {[
                    [t("verify.receiptCode"), receipt.code, true],
                    [t("verify.issuedTo"), receipt.tenant_name, false],
                    [t("verify.collectedBy"), receipt.owner_name, false],
                    [t("verify.amount"), formatRwf(receipt.amount_rwf), true],
                    [t("verify.issuedAt"), new Date(receipt.created_at).toLocaleString(locale), false],
                    [t("verify.method"), receipt.method.toUpperCase(), true],
                    [t("receipts.status"), "VERIFIED", true],
                  ].map(([label, value, mono]) => (
                    <div key={String(label)} className="flex items-center justify-between gap-3 py-3">
                      <dt className="text-ink-muted">{String(label)}</dt>
                      <dd
                        className={`text-right font-semibold ${mono ? "font-mono text-emerald-trust" : "text-ink"}`}
                      >
                        {String(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
                <button
                  type="button"
                  onClick={() =>
                    void downloadReceiptPdf(
                      receipt,
                      `${origin}/verify/${encodeURIComponent(receipt.code)}`,
                    )
                  }
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0B7F75]"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t("verify.downloadPdf")}
                </button>
              </div>

              <div className="flex flex-col items-center rounded-2xl border border-line bg-white p-4">
                <QrVerifyIcon size={20} />
                {qrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qrDataUrl} alt="Official verification QR" className="mt-2 h-40 w-40" />
                ) : (
                  <div className="mt-2 h-40 w-40" />
                )}
                <p className="mt-2 text-center text-[0.68rem] font-semibold text-ink-muted">
                  {t("verify.qrCaption")}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
