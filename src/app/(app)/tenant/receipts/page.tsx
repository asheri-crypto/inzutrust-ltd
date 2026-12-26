"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Download, ExternalLink, QrCode } from "lucide-react";
import { QrVerifyIcon, ReceiptSealIcon, VerifiedSealIcon } from "@/components/Icons";
import { useAppContext } from "@/context/AppContext";
import { downloadReceiptPdf } from "@/lib/receiptPdf";
import { formatRwf, getPayments, type PaymentRecord } from "@/lib/store";

function ReceiptsContent() {
  const { t, language } = useAppContext();
  const searchParams = useSearchParams();
  const codeParam = searchParams.get("code");
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [selectedCode, setSelectedCode] = useState<string | null>(codeParam);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [origin, setOrigin] = useState("https://inzutrust.rw");

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setPayments(getPayments());
      if (typeof window !== "undefined") setOrigin(window.location.origin);
    });
    return () => {
      active = false;
    };
  }, []);

  const selected =
    payments.find((p) => p.code.toUpperCase() === selectedCode?.toUpperCase()) ?? payments[0];

  useEffect(() => {
    if (!selected) return;
    let active = true;
    const verifyUrl = `${origin}/verify/${encodeURIComponent(selected.code)}`;
    void import("qrcode").then(({ default: QRCode }) =>
      QRCode.toDataURL(verifyUrl, {
        width: 320,
        margin: 1,
        color: { dark: "#0F172A", light: "#FFFFFF" },
      }),
    ).then((url) => {
      if (active) setQrDataUrl(url);
    }).catch(() => {
      if (active) setQrDataUrl("");
    });
    return () => {
      active = false;
    };
  }, [selected, origin]);

  const verifyUrl = selected ? `${origin}/verify/${encodeURIComponent(selected.code)}` : "";
  const locale = { kiny: "rw", eng: "en-GB", fre: "fr-FR", kisw: "sw-TZ" }[language] ?? "en-GB";

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.2em] text-emerald-trust">
            {t("receipts.eyebrow")}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
              <ReceiptSealIcon size={24} />
            </span>
            <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-3xl">
              {t("receipts.title")}
            </h1>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">{t("receipts.subtitle")}</p>
        </div>
        <Link
          href="/tenant/pay"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0B7F75]"
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
          {t("tenant.payNow")}
        </Link>
      </div>

      {!selected ? (
        <div className="executive-card p-8 text-center text-sm text-ink-muted">
          {t("receipts.noReceipts")}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          {/* Verified receipt document */}
          <section className="executive-card overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-obsidian px-6 py-5 text-white">
              <div>
                <p className="font-mono text-[0.62rem] uppercase tracking-[0.2em] text-[#D97706]">
                  INZUTRUST LTD · KIGALI
                </p>
                <h2 className="mt-1 font-display text-lg font-bold">{t("receipts.selected")}</h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-trust/60 bg-emerald-trust/20 px-3 py-1 font-mono text-[0.65rem] font-bold text-emerald-200">
                <VerifiedSealIcon size={14} />
                VERIFIED
              </span>
            </div>

            <div className="p-6">
              <div className="rounded-xl border border-emerald-trust/40 bg-accent-soft/40 px-4 py-3 text-center">
                <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-emerald-trust">
                  VERIFIED AUTHENTIC DOCUMENT — INZUTRUST LTD
                </p>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-ink-muted">{t("receipts.code")}</p>
                  <p className="font-mono text-base font-bold text-ink">{selected.code}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">{t("receipts.date")}</p>
                  <p className="text-sm font-semibold text-ink">
                    {new Date(selected.created_at).toLocaleString(locale)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">{t("receipts.issuedTo")}</p>
                  <p className="text-sm font-semibold text-ink">{selected.tenant_name}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">{t("receipts.issuedBy")}</p>
                  <p className="text-sm font-semibold text-ink">{selected.owner_name}</p>
                </div>
              </div>

              <dl className="mt-6 space-y-2.5 border-t border-line pt-5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">{t("receipts.baseRent")}</dt>
                  <dd className="font-mono font-semibold text-ink">
                    {formatRwf(selected.base_rent_rwf)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">{t("receipts.serviceCharge")}</dt>
                  <dd className="font-mono font-semibold text-ink">
                    {formatRwf(selected.service_charge_rwf)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">{t("receipts.verificationFee")}</dt>
                  <dd className="font-mono font-semibold text-champagne">
                    {formatRwf(selected.verification_fee_rwf)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">{t("receipts.method")}</dt>
                  <dd className="font-mono font-semibold text-ink uppercase">{selected.method}</dd>
                </div>
                <div className="flex items-end justify-between gap-3 border-t border-line pt-3">
                  <dt className="font-display font-bold text-ink">{t("receipts.amount")}</dt>
                  <dd className="kpi-number text-2xl text-emerald-trust">
                    {formatRwf(selected.amount_rwf)}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void downloadReceiptPdf(selected, verifyUrl)}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0B7F75]"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t("receipts.downloadPdf")}
                </button>
                <Link
                  href={`/verify/${encodeURIComponent(selected.code)}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink hover:border-emerald-trust/60"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-emerald-trust" />
                  {t("receipts.verifyOnline")}
                </Link>
              </div>
              <p className="mt-4 text-[0.7rem] leading-relaxed text-ink-muted">
                {t("receipts.note")}
              </p>
            </div>
          </section>

          {/* Scannable QR + Ledger */}
          <div className="space-y-5">
            <section className="executive-card p-6">
              <div className="flex items-center gap-2.5">
                <QrVerifyIcon size={21} />
                <h2 className="font-display text-base font-bold text-ink">{t("receipts.scanQr")}</h2>
              </div>
              <div className="mt-4 flex flex-col items-center rounded-2xl border border-line bg-white p-5">
                {qrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrDataUrl}
                    alt={`QR verification code for ${selected.code}`}
                    className="h-52 w-52"
                  />
                ) : (
                  <div className="flex h-52 w-52 items-center justify-center text-ink-muted">
                    <QrCode className="h-12 w-12" />
                  </div>
                )}
                <p className="mt-3 font-mono text-xs font-bold text-ink">{selected.code}</p>
                <p className="mt-1 truncate font-mono text-[0.65rem] text-ink-muted">
                  /verify/{selected.code}
                </p>
              </div>
            </section>

            <section className="executive-card p-6">
              <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">
                {t("receipts.list")} ({payments.length})
              </h2>
              <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
                {payments.map((item) => {
                  const active = item.code === selected.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setSelectedCode(item.code)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        active
                          ? "border-emerald-trust bg-accent-soft/40"
                          : "border-line bg-canvas hover:border-emerald-trust/50"
                      }`}
                    >
                      <span>
                        <span className="block font-mono text-xs font-bold text-ink">
                          {item.code}
                        </span>
                        <span className="block text-[0.68rem] text-ink-muted">
                          {item.month} · {item.method.toUpperCase()}
                        </span>
                      </span>
                      <span className="font-mono text-xs font-bold text-emerald-trust">
                        {formatRwf(item.amount_rwf)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TenantReceiptsPage() {
  return (
    <Suspense fallback={<div className="executive-card p-8 text-sm text-ink-muted">Loading…</div>}>
      <ReceiptsContent />
    </Suspense>
  );
}
