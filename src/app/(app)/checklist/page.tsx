"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Download, ImagePlus, ShieldCheck, X } from "lucide-react";
import {
  ConsentKeyIcon,
  ReceiptSealIcon,
  ScreenLeaseIcon,
  VerifiedSealIcon,
} from "@/components/Icons";
import { Badge, Field, PageHeader, S3 } from "@/components/Sprint3UI";
import { useAppContext } from "@/context/AppContext";
import {
  formatMoney,
  getLeases,
  getUnits,
  saveLease,
  syncLeases,
  syncUnits,
  type LeaseRecord,
  type UnitRecord,
} from "@/lib/sprint3-store";
import { downloadDigitalLeasePdf } from "@/lib/sprint3-pdf";

type ConditionValue = "good" | "fair" | "damage";
const CHECKLIST_ITEM_KEYS = [
  "check.item1", "check.item2", "check.item3",
  "check.item4", "check.item5", "check.item6",
] as const;
const CONDITION_TONES: Record<ConditionValue, "emerald" | "gold" | "red"> = {
  good: "emerald",
  fair: "gold",
  damage: "red",
};

export default function ChecklistPage() {
  const { t, activeUser } = useAppContext();
  const [tab, setTab] = useState<"lease" | "condition">("lease");
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [leases, setLeases] = useState<LeaseRecord[]>([]);
  const [unitId, setUnitId] = useState("");
  const [tenantName, setTenantName] = useState("Jean Claude Mugisha");
  const [contractType, setContractType] = useState<"residential" | "commercial">("residential");
  const [deposit, setDeposit] = useState("450000");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10));
  const [tenantOtp, setTenantOtp] = useState("");
  const [ownerOtp, setOwnerOtp] = useState("");
  const [tenantSignedAt, setTenantSignedAt] = useState("");
  const [ownerSignedAt, setOwnerSignedAt] = useState("");
  const [otpError, setOtpError] = useState("");
  const [conditions, setConditions] = useState<Record<string, ConditionValue>>({});
  const [notes, setNotes] = useState("");
  const [photo, setPhoto] = useState<string>("");
  const [depositSignOff, setDepositSignOff] = useState(false);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(() => {
    setUnits(getUnits());
    setLeases(getLeases());
  }, []);

  useEffect(() => {
    let mounted = true;
    void Promise.resolve().then(async () => {
      if (mounted) refresh();
      await Promise.allSettled([syncUnits(), syncLeases()]);
      if (mounted) refresh();
    });
    return () => {
      mounted = false;
    };
  }, [refresh]);

  const selectedUnit = units.find((u) => u.id === unitId) ?? units[0];

  const applyStamp = (party: "tenant" | "owner") => {
    const expected = party === "tenant" ? "849210" : "909123";
    const value = party === "tenant" ? tenantOtp : ownerOtp;
    if (value.trim() !== expected) {
      setOtpError(t("check.invalidOtp"));
      return;
    }
    setOtpError("");
    const stamp = new Date().toISOString();
    if (party === "tenant") {
      setTenantSignedAt(stamp);
      setTenantOtp("");
    } else {
      setOwnerSignedAt(stamp);
      setOwnerOtp("");
    }
  };

  const handlePhoto = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPhoto(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const saveRecord = () => {
    if (!selectedUnit) return;
    const conditionNotes = CHECKLIST_ITEM_KEYS.map((key) =>
      `${t(key)}: ${(conditions[key] ?? "good").toUpperCase()}`,
    ).join(" | ");
    saveLease({
      unit_id: selectedUnit.id,
      property_name: selectedUnit.property_name,
      unit_code: selectedUnit.unit_code,
      tenant_name: tenantName.trim() || selectedUnit.tenant_name || "Tenant",
      owner_name: activeUser.full_name,
      contract_type: contractType,
      monthly_rent_rwf: selectedUnit.monthly_rent_rwf,
      deposit_rwf: Number(deposit) || 0,
      start_date: startDate,
      end_date: endDate,
      tenant_otp: tenantSignedAt ? "849210 • STAMPED" : undefined,
      owner_otp: ownerSignedAt ? "909123 • STAMPED" : undefined,
      tenant_signed_at: tenantSignedAt || undefined,
      owner_signed_at: ownerSignedAt || undefined,
      checklist_signed_at: depositSignOff ? new Date().toISOString() : undefined,
      condition_notes: [conditionNotes, notes.trim()].filter(Boolean).join(" — "),
      photo_data_url: photo || undefined,
      status: tenantSignedAt && ownerSignedAt ? "signed" : "draft",
    });
    setNotice(t("check.saved"));
    refresh();
  };

  const clauses = [
    t("check.clause1"),
    t("check.clause2"),
    t("check.clause3"),
    t("check.clause4"),
    t("check.clause5"),
    ...(contractType === "commercial" ? [t("check.commercialClause1"), t("check.commercialClause2")] : []),
  ];

  const exportLeasePdf = () => {
    if (!selectedUnit) return;
    const latest = leases[0];
    void downloadDigitalLeasePdf({
      reference: latest?.id ?? `INZ-LEASE-${selectedUnit.unit_code}`,
      contractType: contractType,
      propertyName: selectedUnit.property_name,
      unitCode: selectedUnit.unit_code,
      floor: selectedUnit.floor,
      tenantName: tenantName.trim() || selectedUnit.tenant_name || "Tenant",
      ownerName: activeUser.full_name,
      depositRwf: Number(deposit) || 0,
      monthlyRentRwf: selectedUnit.monthly_rent_rwf,
      serviceChargeRwf: selectedUnit.service_charge_rwf,
      startDate,
      endDate,
      clauses,
      tenantSignedAt: tenantSignedAt || latest?.tenant_signed_at,
      ownerSignedAt: ownerSignedAt || latest?.owner_signed_at,
    });
  };

  return (
    <div>
      <PageHeader
        eyebrow={t("check.eyebrow")}
        title={t("check.title")}
        subtitle={t("check.subtitle")}
      />

      {notice && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-trust/40 bg-accent-soft/40 px-4 py-3 text-xs font-semibold text-emerald-trust">
          <span className="inline-flex items-center gap-2"><Check className="h-4 w-4" />{notice}</span>
          <button type="button" onClick={() => setNotice("")}>×</button>
        </div>
      )}

      <div className="mb-5 inline-flex rounded-xl border border-line bg-surface p-1">
        <button
          type="button"
          onClick={() => setTab("lease")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold ${tab === "lease" ? S3.tabActive : S3.tabIdle}`}
        >
          <ScreenLeaseIcon size={16} />
          {t("check.leaseTab")}
        </button>
        <button
          type="button"
          onClick={() => setTab("condition")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold ${tab === "condition" ? S3.tabActive : S3.tabIdle}`}
        >
          <ReceiptSealIcon size={16} />
          {t("check.conditionTab")}
        </button>
      </div>

      {tab === "lease" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <section className="executive-card p-5 lg:col-span-2">
            <h2 className="font-display text-base font-bold text-ink">{t("check.clausesTitle")}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t("check.contractType")}>
                <select
                  className={S3.input}
                  value={contractType}
                  onChange={(e) => setContractType(e.target.value as "residential" | "commercial")}
                >
                  <option value="residential">{t("props.residential")}</option>
                  <option value="commercial">{t("props.commercial")}</option>
                </select>
              </Field>
              <Field label={t("check.selectUnit")}>
                <select className={S3.input} value={selectedUnit?.id ?? ""} onChange={(e) => setUnitId(e.target.value)}>
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.unit_code} · {unit.property_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("check.selectTenant")}>
                <input className={S3.input} value={tenantName} onChange={(e) => setTenantName(e.target.value)} />
              </Field>
              <Field label={t("check.deposit")}>
                <input
                  type="number"
                  min={0}
                  className={`${S3.input} font-mono`}
                  value={deposit}
                  onChange={(e) => setDeposit(e.target.value)}
                />
              </Field>
              <Field label={t("check.startDate")}>
                <input type="date" className={S3.input} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </Field>
              <Field label={t("check.endDate")}>
                <input type="date" className={S3.input} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </Field>
            </div>

            {selectedUnit && (
              <div className="mt-4 rounded-xl border border-line bg-surface-muted/50 p-3 text-xs">
                <p className="font-semibold text-ink">
                  {selectedUnit.property_name} · {selectedUnit.floor} · {selectedUnit.unit_code}
                </p>
                <p className="mt-1 text-ink-muted">
                  {t("owner3.rent")}: {formatMoney(selectedUnit.monthly_rent_rwf)} + {formatMoney(selectedUnit.service_charge_rwf)}
                </p>
              </div>
            )}

            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-emerald-trust/30 bg-accent-soft/30 p-3.5">
                <p className="mb-2 font-mono text-[0.62rem] font-semibold uppercase tracking-wider text-emerald-trust">
                  {t("check.tenantOtp")}
                </p>
                <div className="flex gap-2">
                  <input
                    inputMode="numeric"
                    maxLength={6}
                    className={`${S3.input} font-mono tracking-widest`}
                    placeholder="849210"
                    value={tenantOtp}
                    onChange={(e) => setTenantOtp(e.target.value.replace(/\D/g, ""))}
                  />
                  <button type="button" onClick={() => applyStamp("tenant")} className={`${S3.btnPrimary} shrink-0`}>
                    {t("check.signTenant")}
                  </button>
                </div>
                {tenantSignedAt && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[0.7rem] font-semibold text-emerald-trust">
                    <VerifiedSealIcon size={14} />
                    {t("check.signedByTenant")} · {new Date(tenantSignedAt).toLocaleTimeString()}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-champagne/30 bg-gold-soft/30 p-3.5">
                <p className="mb-2 font-mono text-[0.62rem] font-semibold uppercase tracking-wider text-champagne">
                  {t("check.ownerOtp")}
                </p>
                <div className="flex gap-2">
                  <input
                    inputMode="numeric"
                    maxLength={6}
                    className={`${S3.input} font-mono tracking-widest`}
                    placeholder="909123"
                    value={ownerOtp}
                    onChange={(e) => setOwnerOtp(e.target.value.replace(/\D/g, ""))}
                  />
                  <button type="button" onClick={() => applyStamp("owner")} className={`${S3.btnDark} shrink-0`}>
                    {t("check.signOwner")}
                  </button>
                </div>
                {ownerSignedAt && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[0.7rem] font-semibold text-champagne">
                    <VerifiedSealIcon size={14} />
                    {t("check.signedByOwner")} · {new Date(ownerSignedAt).toLocaleTimeString()}
                  </p>
                )}
              </div>
              <p className="text-[0.7rem] text-ink-muted">{t("check.otpHint")}</p>
              {otpError && <p className="text-xs font-semibold text-red-600 dark:text-red-400">{otpError}</p>}
            </div>
          </section>

          {/* Bilingual clauses */}
          <section className="executive-card p-5 lg:col-span-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-ink">{t("check.clausesTitle")}</h2>
              <Badge tone={contractType === "commercial" ? "gold" : "emerald"}>
                {contractType === "commercial" ? t("props.commercial") : t("props.residential")}
              </Badge>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {clauses.map((clause, index) => (
                <div key={index} className="rounded-xl border border-line bg-surface-muted/40 p-3.5">
                  <p className="font-mono text-[0.6rem] font-semibold uppercase tracking-wider text-emerald-trust">
                    {contractType === "commercial" && index >= 5 ? "COMMERCIAL CLAUSE" : "CLAUSE"} {index + 1} · KINY / ENG
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink">{clause}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <ConsentKeyIcon size={17} />
                {t("check.dualStamp")}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={exportLeasePdf} className={S3.btnSecondary}>
                  <Download className="h-4 w-4" />
                  {t("check.downloadLeasePdf")}
                </button>
                <button type="button" onClick={saveRecord} className={S3.btnPrimary}>
                  <ShieldCheck className="h-4 w-4" />
                  {t("check.saveLease")}
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <section className="executive-card p-5 lg:col-span-3">
            <h2 className="font-display text-base font-bold text-ink">{t("check.conditionTitle")}</h2>
            <p className="mt-1 text-xs text-ink-muted">{t("check.conditionDesc")}</p>
            <div className="mt-4 space-y-3">
              {CHECKLIST_ITEM_KEYS.map((key) => {
                const value = conditions[key] ?? "good";
                return (
                  <div key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/40 px-3.5 py-2.5">
                    <span className="text-xs font-semibold text-ink">{t(key)}</span>
                    <div className="flex items-center gap-1.5">
                      {(["good", "fair", "damage"] as ConditionValue[]).map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setConditions({ ...conditions, [key]: option })}
                          className={`rounded-lg border px-2.5 py-1 font-mono text-[0.62rem] font-semibold uppercase ${
                            value === option
                              ? "border-emerald-trust bg-emerald-trust text-white"
                              : "border-line bg-surface text-ink-muted"
                          }`}
                        >
                          {option}
                        </button>
                      ))}
                      <Badge tone={CONDITION_TONES[value]}>{value}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4">
              <Field label={t("check.notes")}>
                <textarea
                  rows={3}
                  className={S3.input}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Key count, meter readings, repairs required…"
                />
              </Field>
            </div>
          </section>

          <section className="executive-card p-5 lg:col-span-2">
            <h2 className="font-display text-base font-bold text-ink">{t("check.depositSignOff")}</h2>
            <div className="mt-4 rounded-xl border border-dashed border-line bg-surface-muted/40 p-4 text-center">
              {photo ? (
                <div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo} alt={t("check.photoPreview")} className="mx-auto max-h-48 rounded-lg object-contain" />
                  <p className="mt-2 text-[0.7rem] text-ink-muted">{t("check.photoPreview")}</p>
                  <button type="button" onClick={() => setPhoto("")} className="mt-2 inline-flex items-center gap-1 text-[0.68rem] font-semibold text-red-600">
                    <X className="h-3 w-3" /> ×
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center gap-2 py-4">
                  <ImagePlus className="h-8 w-8 text-emerald-trust" />
                  <span className="text-xs font-semibold text-ink">{t("check.photoUpload")}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhoto(e.target.files?.[0])} />
                </label>
              )}
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-champagne/40 bg-gold-soft/40 p-3.5">
              <input
                type="checkbox"
                checked={depositSignOff}
                onChange={(e) => setDepositSignOff(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#0D9488]"
              />
              <span className="text-xs text-ink">
                <strong className="block">{t("check.depositSignOff")}</strong>
                <span className="text-ink-muted">
                  {formatMoney(Number(deposit) || 0)} · {t("check.clause3")}
                </span>
              </span>
            </label>
            <button type="button" onClick={saveRecord} className={`${S3.btnPrimary} mt-4 w-full`}>
              <ShieldCheck className="h-4 w-4" />
              {t("check.saveLease")}
            </button>
          </section>
        </div>
      )}

      {/* Saved leases */}
      <section className="executive-card mt-6 p-5">
        <h2 className="font-display text-base font-bold text-ink">{t("check.leaseStatus")}</h2>
        {leases.length === 0 ? (
          <p className="mt-3 text-xs text-ink-muted">{t("check.otpHint")}</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse">
              <thead>
                <tr className="border-b border-line">
                  <th className={S3.th}>{t("props.unitCode")}</th>
                  <th className={S3.th}>{t("check.selectTenant")}</th>
                  <th className={S3.th}>{t("check.contractType")}</th>
                  <th className={S3.th}>{t("check.deposit")}</th>
                  <th className={S3.th}>{t("check.dualStamp")}</th>
                  <th className={S3.th}>{t("check.conditionTab")}</th>
                </tr>
              </thead>
              <tbody>
                {leases.map((lease) => (
                  <tr key={lease.id} className="border-b border-line/70 last:border-0">
                    <td className={`${S3.td} font-mono font-semibold`}>{lease.unit_code}</td>
                    <td className={S3.td}>{lease.tenant_name}</td>
                    <td className={S3.td}>{t(lease.contract_type === "commercial" ? "props.commercial" : "props.residential")}</td>
                    <td className={`${S3.td} font-mono`}>{formatMoney(lease.deposit_rwf)}</td>
                    <td className={S3.td}>
                      <div className="flex gap-1.5">
                        <Badge tone={lease.tenant_signed_at ? "emerald" : "neutral"}>TENANT {lease.tenant_signed_at ? "✓" : "—"}</Badge>
                        <Badge tone={lease.owner_signed_at ? "gold" : "neutral"}>OWNER {lease.owner_signed_at ? "✓" : "—"}</Badge>
                      </div>
                    </td>
                    <td className={S3.td}>
                      <Badge tone={lease.checklist_signed_at ? "emerald" : "neutral"}>
                        {lease.checklist_signed_at ? t("common.done") : "PENDING"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
