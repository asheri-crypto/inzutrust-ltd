"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import {
  BankLandmarkIcon,
  MoMoIcon,
  RentWalletIcon,
  UssdPhoneIcon,
  VerifiedSealIcon,
} from "@/components/Icons";
import { UssdSimulator } from "@/components/UssdSimulator";
import { useAppContext } from "@/context/AppContext";
import {
  createPayment,
  formatRwf,
  SERVICE_CHARGE_RWF,
  VERIFICATION_FEE_RWF,
} from "@/lib/store";
import type { TranslationKey } from "@/lib/i18n";

type Method = "momo" | "airtel" | "bank" | "ussd";

interface MethodOption {
  id: Method;
  nameKey: TranslationKey;
  descKey: TranslationKey;
  icon: (props: { size?: number; className?: string }) => React.ReactElement;
}

const METHODS: MethodOption[] = [
  { id: "momo", nameKey: "pay.momo", descKey: "pay.momoDesc", icon: MoMoIcon },
  { id: "airtel", nameKey: "pay.airtel", descKey: "pay.airtelDesc", icon: MoMoIcon },
  { id: "bank", nameKey: "pay.bank", descKey: "pay.bankDesc", icon: BankLandmarkIcon },
  { id: "ussd", nameKey: "pay.ussdPush", descKey: "pay.ussdPushDesc", icon: UssdPhoneIcon },
];

export default function TenantPayPage() {
  const { t, tenantUser } = useAppContext();
  const router = useRouter();
  const baseRent = tenantUser.monthly_amount_rwf > 0 ? tenantUser.monthly_amount_rwf : 450000;
  const total = baseRent + SERVICE_CHARGE_RWF + VERIFICATION_FEE_RWF;

  const [paymentType, setPaymentType] = useState<"full" | "partial">("full");
  const [partialAmount, setPartialAmount] = useState(String(Math.round(total / 2)));
  const [method, setMethod] = useState<Method>("momo");
  const [phone, setPhone] = useState(tenantUser.phone);
  const [accountRef, setAccountRef] = useState("");
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [ussdOpen, setUssdOpen] = useState(false);
  const [localFallback, setLocalFallback] = useState(false);

  const amountDue =
    paymentType === "full"
      ? total
      : Math.max(VERIFICATION_FEE_RWF, Number(partialAmount.replace(/[^\d]/g, "")) || 0);

  const submitPayment = async (override?: {
    paymentType: "full" | "partial";
    amountRwf: number;
    method: Method;
  }) => {
    const type = override?.paymentType ?? paymentType;
    const amount = override?.amountRwf ?? amountDue;
    const channel = override?.method ?? method;

    if (type === "partial" && amount < VERIFICATION_FEE_RWF) {
      setError(t("pay.invalidAmount"));
      return;
    }
    if ((channel === "momo" || channel === "airtel") && phone.replace(/\D/g, "").length < 9) {
      setError(t("pay.invalidPhone"));
      return;
    }

    setError("");
    setProcessing(true);
    try {
      const { payment, synced } = await createPayment({
        user_id: tenantUser.id,
        tenant_name: tenantUser.full_name,
        owner_name: "Patrick Niyonzima",
        base_rent_rwf: baseRent,
        service_charge_rwf: SERVICE_CHARGE_RWF,
        amount_rwf: amount,
        payment_type: type,
        method: channel,
        phone: phone.trim(),
      });
      if (!synced) setLocalFallback(true);
      router.push(`/tenant/receipts?code=${encodeURIComponent(payment.code)}`);
    } catch {
      setProcessing(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.2em] text-emerald-trust">
            {t("pay.eyebrow")}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
              <RentWalletIcon size={24} />
            </span>
            <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-3xl">
              {t("pay.title")}
            </h1>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">{t("pay.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => setUssdOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-champagne/60 bg-gold-soft/50 px-4 py-2.5 text-xs font-semibold text-ink hover:border-champagne"
        >
          <UssdPhoneIcon size={18} />
          {t("pay.ussdSimulator")}
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {/* Itemised breakdown */}
          <section className="executive-card p-6">
            <h2 className="card-heading text-ink">{t("pay.total")}</h2>
            <div className="mt-4 flex rounded-xl bg-surface-muted p-1">
              <button
                type="button"
                onClick={() => setPaymentType("full")}
                className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  paymentType === "full"
                    ? "bg-surface text-emerald-trust shadow-sm"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {t("pay.fullPayment")}
              </button>
              <button
                type="button"
                onClick={() => setPaymentType("partial")}
                className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  paymentType === "partial"
                    ? "bg-surface text-champagne shadow-sm"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {t("pay.partialPayment")}
              </button>
            </div>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">{t("pay.baseRent")}</dt>
                <dd className="font-mono font-semibold text-ink">{formatRwf(baseRent)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">{t("pay.serviceCharge")}</dt>
                <dd className="font-mono font-semibold text-ink">{formatRwf(SERVICE_CHARGE_RWF)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">{t("pay.verificationFee")}</dt>
                <dd className="font-mono font-semibold text-champagne">
                  {formatRwf(VERIFICATION_FEE_RWF)}
                </dd>
              </div>
              {paymentType === "partial" && (
                <div className="rounded-xl border border-champagne/40 bg-gold-soft/40 p-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-ink">{t("pay.partialAmount")}</span>
                    <input
                      type="number"
                      min={VERIFICATION_FEE_RWF}
                      value={partialAmount}
                      onChange={(e) => setPartialAmount(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-sm text-ink outline-none focus:border-champagne"
                    />
                  </label>
                  <p className="mt-2 text-xs text-ink-muted">{t("pay.partialHint")}</p>
                </div>
              )}
              <div className="flex items-end justify-between gap-3 border-t border-line pt-4">
                <dt className="font-display text-base font-bold text-ink">{t("pay.total")}</dt>
                <dd className="kpi-number text-2xl text-emerald-trust">{formatRwf(amountDue)}</dd>
              </div>
            </dl>
            <p className="mt-4 flex items-center gap-1.5 text-xs text-ink-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-trust" />
              {t("pay.feeNote")}
            </p>
          </section>

          {/* Payment method */}
          <section className="executive-card p-6">
            <h2 className="card-heading text-ink">{t("pay.method")}</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {METHODS.map((option) => {
                const Icon = option.icon;
                const active = option.id === method;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setMethod(option.id)}
                    className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      active
                        ? "border-emerald-trust bg-accent-soft/40 ring-1 ring-emerald-trust/40"
                        : "border-line bg-canvas hover:border-emerald-trust/50"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        active ? "bg-emerald-trust text-white" : "bg-surface text-emerald-trust"
                      }`}
                    >
                      <Icon size={20} className={active ? "text-white" : undefined} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink">{t(option.nameKey)}</span>
                      <span className="block text-[0.7rem] text-ink-muted">{t(option.descKey)}</span>
                    </span>
                    {active && <Check className="h-4 w-4 shrink-0 text-emerald-trust" />}
                  </button>
                );
              })}
            </div>

            {(method === "momo" || method === "airtel") && (
              <label className="mt-5 block">
                <span className="text-xs font-semibold text-ink-muted">{t("pay.phone")}</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+250 788 312 440"
                  className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none focus:border-emerald-trust"
                />
              </label>
            )}
            {method === "bank" && (
              <label className="mt-5 block">
                <span className="text-xs font-semibold text-ink-muted">{t("pay.accountRef")}</span>
                <input
                  value={accountRef}
                  onChange={(e) => setAccountRef(e.target.value)}
                  placeholder="BK-RW-104982731"
                  className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 font-mono text-sm text-ink outline-none focus:border-emerald-trust"
                />
              </label>
            )}
            {method === "ussd" && (
              <div className="mt-5 rounded-xl border border-champagne/40 bg-gold-soft/40 p-4">
                <p className="text-sm font-semibold text-ink">{t("pay.ussdHint")}</p>
                <button
                  type="button"
                  onClick={() => setUssdOpen(true)}
                  className="mt-3 inline-flex items-center gap-2 rounded-lg bg-obsidian px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <UssdPhoneIcon size={16} />
                  {t("pay.ussdSimulator")}
                </button>
              </div>
            )}

            {error && (
              <p role="alert" className="mt-4 text-sm font-semibold text-champagne">
                {error}
              </p>
            )}
            {localFallback && (
              <p className="mt-4 text-xs font-semibold text-champagne">{t("pay.savedLocal")}</p>
            )}

            <button
              type="button"
              disabled={processing}
              onClick={() => submitPayment()}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-trust px-5 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#0B7F75] disabled:opacity-60"
            >
              {processing ? t("pay.processing") : t("pay.confirm")}
              {!processing && <ArrowRight className="h-4 w-4" />}
            </button>
          </section>
        </div>

        {/* Trust note sidebar */}
        <aside className="executive-card h-fit p-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-emerald-trust">
            <VerifiedSealIcon size={24} />
          </span>
          <h2 className="card-heading mt-4 text-ink">{t("receipts.selected")}</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {t("pay.subtitle")}
          </p>
          <div className="mt-5 space-y-2.5 border-t border-line pt-4 text-xs text-ink-muted">
            <p className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-emerald-trust" />
              {t("pay.baseRent")}: {formatRwf(baseRent)}
            </p>
            <p className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-emerald-trust" />
              {t("pay.serviceCharge")}: {formatRwf(SERVICE_CHARGE_RWF)}
            </p>
            <p className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-champagne" />
              {t("pay.verificationFee")}: {formatRwf(VERIFICATION_FEE_RWF)}
            </p>
          </div>
          <div className="mt-5 rounded-xl bg-surface-muted/70 p-4 text-[0.7rem] leading-relaxed text-ink-muted">
            {t("brand.compliance")}
          </div>
        </aside>
      </div>

      <UssdSimulator
        open={ussdOpen}
        onClose={() => setUssdOpen(false)}
        mode="pay"
        totalRwf={total}
        onPaymentCompleted={async ({ paymentType: type }) => {
          const amount = type === "full" ? total : Math.max(VERIFICATION_FEE_RWF, Math.round(total / 2));
          const { payment } = await createPayment({
            user_id: tenantUser.id,
            tenant_name: tenantUser.full_name,
            owner_name: "Patrick Niyonzima",
            base_rent_rwf: baseRent,
            service_charge_rwf: SERVICE_CHARGE_RWF,
            amount_rwf: amount,
            payment_type: type,
            method: "ussd",
            phone: phone.trim(),
          });
          setTimeout(() => {
            router.push(`/tenant/receipts?code=${encodeURIComponent(payment.code)}`);
          }, 1400);
          return payment.code;
        }}
      />
    </div>
  );
}
