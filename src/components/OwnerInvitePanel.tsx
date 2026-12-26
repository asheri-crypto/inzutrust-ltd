"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink } from "lucide-react";
import { LinkInviteIcon, VerifiedSealIcon } from "@/components/Icons";
import { useAppContext } from "@/context/AppContext";
import {
  DEMO_INVITE_TOKEN,
  getInvites,
  makeInviteToken,
  makeOtpCode,
  saveInvite,
  type InviteRecord,
} from "@/lib/store";

export function OwnerInvitePanel() {
  const { t, activeUser } = useAppContext();
  const [tenantName, setTenantName] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [phone, setPhone] = useState("");
  const [unit, setUnit] = useState("");
  const [rent, setRent] = useState("");
  const [error, setError] = useState("");
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [created, setCreated] = useState<InviteRecord | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setInvites(getInvites());
    });
    return () => {
      active = false;
    };
  }, []);

  const inviteUrl = (token: string) =>
    typeof window === "undefined"
      ? `inzutrust.rw/invite/${token}`
      : `${window.location.origin}/invite/${token}`;

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = nationalId.replace(/\D/g, "");
    const rentValue = Number(rent.replace(/[^\d]/g, ""));
    if (
      !tenantName.trim() ||
      digits.length !== 16 ||
      phone.replace(/\D/g, "").length < 9 ||
      !unit.trim() ||
      !Number.isFinite(rentValue) ||
      rentValue <= 0
    ) {
      setError(t("owner.formError"));
      return;
    }

    setError("");
    const token = makeInviteToken(tenantName, getInvites().length);
    const record = saveInvite({
      token,
      owner_id: activeUser.id,
      owner_name: activeUser.full_name,
      owner_phone: activeUser.phone,
      tenant_name: tenantName.trim(),
      national_id: digits,
      phone: phone.trim(),
      unit: unit.trim(),
      monthly_rent_rwf: rentValue,
      created_at: new Date().toISOString(),
      status: "pending",
      otp_code: makeOtpCode(),
      source: "owner",
    });
    setInvites(getInvites());
    setCreated(record);
    setCopied(false);
  };

  const copyLink = async (token: string) => {
    try {
      await navigator.clipboard.writeText(inviteUrl(token));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mt-8 border-t border-line pt-7">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.2em] text-champagne">
            {DEMO_INVITE_TOKEN}
          </p>
          <h2 className="card-heading mt-1 text-ink">{t("owner.inviteTitle")}</h2>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">{t("owner.inviteDesc")}</p>
        </div>
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-emerald-trust">
          <LinkInviteIcon size={24} />
        </span>
      </div>

      <form
        onSubmit={handleGenerate}
        className="grid gap-4 rounded-2xl border border-line bg-canvas p-5 sm:grid-cols-2"
      >
        <label className="block">
          <span className="text-xs font-semibold text-ink-muted">{t("owner.tenantName")}</span>
          <input
            value={tenantName}
            onChange={(e) => setTenantName(e.target.value)}
            placeholder="Claudine Uwimana"
            className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-emerald-trust"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-ink-muted">{t("owner.nationalId16")}</span>
          <input
            value={nationalId}
            onChange={(e) => setNationalId(e.target.value)}
            inputMode="numeric"
            maxLength={22}
            placeholder="1 98 05 1994 002 71 6"
            className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 font-mono text-sm text-ink outline-none focus:border-emerald-trust"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-ink-muted">{t("owner.phone")}</span>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            type="tel"
            placeholder="+250 788 412 900"
            className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-emerald-trust"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-ink-muted">{t("owner.unit")}</span>
          <input
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="KG7-KACYIRU-B04"
            className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 font-mono text-sm text-ink outline-none focus:border-emerald-trust"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-ink-muted">{t("owner.monthlyRent")}</span>
          <input
            value={rent}
            onChange={(e) => setRent(e.target.value)}
            inputMode="numeric"
            placeholder="450000"
            className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 font-mono text-sm text-ink outline-none focus:border-emerald-trust"
          />
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-trust px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B7F75]"
          >
            <LinkInviteIcon size={18} className="text-white" />
            {t("owner.generateLink")}
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-champagne">
          {error}
        </p>
      )}

      {created && (
        <div className="mt-5 rounded-2xl border border-emerald-trust/40 bg-accent-soft/40 p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-trust">
            <VerifiedSealIcon size={16} />
            {t("owner.linkReady")}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2.5 font-mono text-xs text-ink sm:text-sm">
              inzutrust.rw/invite/{created.token}
            </code>
            <button
              type="button"
              onClick={() => copyLink(created.token)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-obsidian px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? t("owner.copied") : t("owner.copyLink")}
            </button>
            <Link
              href={`/invite/${created.token}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-trust bg-surface px-3 py-2.5 text-xs font-semibold text-emerald-trust hover:bg-accent-soft/50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {t("owner.openLink")}
            </Link>
          </div>
          <p className="mt-3 text-xs text-ink-muted">{t("owner.inviteHint")}</p>
          <p className="mt-1 font-mono text-[0.68rem] text-champagne">
            {t("invite.otpDemoHint")} {created.otp_code}
          </p>
        </div>
      )}

      <div className="mt-6">
        <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">
          {t("owner.invitesList")}
        </h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {invites.map((invite) => (
            <Link
              key={invite.token}
              href={`/invite/${invite.token}`}
              className="group flex flex-col gap-2 rounded-xl border border-line bg-canvas p-4 transition-colors hover:border-emerald-trust/60"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-emerald-trust">
                  inzutrust.rw/invite/{invite.token}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[0.65rem] font-semibold ${
                    invite.status === "registered"
                      ? "bg-accent-soft text-emerald-trust"
                      : "bg-gold-soft text-champagne"
                  }`}
                >
                  {invite.status === "registered"
                    ? t("invite.statusRegistered")
                    : t("invite.statusPending")}
                </span>
              </div>
              <p className="text-sm font-semibold text-ink">{invite.tenant_name}</p>
              <p className="text-xs text-ink-muted">
                {invite.unit} · {invite.national_id.slice(-4)} ·{" "}
                {invite.monthly_rent_rwf.toLocaleString("en-US")} RWF
              </p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
