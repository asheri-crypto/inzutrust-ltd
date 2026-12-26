"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
  LinkInviteIcon,
  OwnerBuildingIcon,
  ReceiptSealIcon,
  RentWalletIcon,
  ScoreGaugeIcon,
  UssdPhoneIcon,
  VerifiedSealIcon,
} from "@/components/Icons";
import { UssdSimulator } from "@/components/UssdSimulator";
import { Badge, EmptyState, Field, KpiCard, Modal, PageHeader, S3 } from "@/components/Sprint3UI";
import { useAppContext } from "@/context/AppContext";
import {
  formatMoney,
  getInvitations,
  getOwnerMetrics,
  getOwnerPayments,
  getProperties,
  getUnits,
  makeInvitationToken,
  markInvitationConfirmed,
  OWNER_INVITE_LINK,
  saveInvitation,
  syncInvitations,
  syncProperties,
  syncUnits,
  updateUnit,
  type InviteChannel,
  type OwnerCollectionRecord,
  type PropertyRecord,
  type TenantInvitationRecord,
  type UnitRecord,
} from "@/lib/sprint3-store";
import { completeInviteRegistration, formatRwf, makeOtpCode, saveInvite, type InviteRecord } from "@/lib/store";

type ModalMode = "create" | "edit" | "remove" | null;

interface TenantForm {
  tenant_name: string;
  national_id: string;
  phone: string;
  unit_id: string;
  monthly_rent_rwf: string;
  lease_start: string;
  lease_end: string;
  channel: InviteChannel;
}

const EMPTY_FORM: TenantForm = {
  tenant_name: "",
  national_id: "",
  phone: "",
  unit_id: "",
  monthly_rent_rwf: "",
  lease_start: new Date().toISOString().slice(0, 10),
  lease_end: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10),
  channel: "sms",
};

export default function OwnerControlCenterPage() {
  const { t, activeUser } = useAppContext();
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [invitations, setInvitations] = useState<TenantInvitationRecord[]>([]);
  const [payments, setPayments] = useState<OwnerCollectionRecord[]>([]);
  const [building, setBuilding] = useState("all");
  const [floor, setFloor] = useState("all");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<ModalMode>(null);
  const [directAdd, setDirectAdd] = useState(false);
  const [selected, setSelected] = useState<UnitRecord | null>(null);
  const [form, setForm] = useState<TenantForm>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [ussdInvite, setUssdInvite] = useState<InviteRecord | null>(null);
  const [linkedUnitId, setLinkedUnitId] = useState("");

  const buildingNames = useMemo(() => properties.map((p) => p.name), [properties]);
  const floorNames = useMemo(() => Array.from(new Set(units.map((u) => u.floor))).sort(), [units]);

  const refresh = useCallback(() => {
    setProperties(getProperties());
    setUnits(getUnits());
    setInvitations(getInvitations());
    setPayments(getOwnerPayments());
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (active) refresh();
      await Promise.allSettled([syncProperties(), syncUnits(), syncInvitations()]);
      if (active) refresh();
    });
    return () => {
      active = false;
    };
  }, [refresh]);

  const metrics = useMemo(() => getOwnerMetrics(units, payments), [units, payments]);
  const filteredUnits = useMemo(
    () =>
      units.filter((unit) => {
        if (building !== "all" && unit.property_name !== building) return false;
        if (floor !== "all" && unit.floor !== floor) return false;
        if (search.trim()) {
          const hay = `${unit.tenant_name ?? ""} ${unit.unit_code} ${unit.tenant_phone ?? ""}`.toLowerCase();
          if (!hay.includes(search.trim().toLowerCase())) return false;
        }
        return true;
      }),
    [units, building, floor, search],
  );
  const pendingCount = invitations.filter((i) => i.status === "pending").length;
  const confirmedCount = invitations.filter((i) => i.status === "confirmed").length;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`https://${OWNER_INVITE_LINK}`);
    } catch {
      // Clipboard may be blocked; still show the share affordance.
    }
    setCopied(true);
    setNotice(t("owner3.inviteCreated"));
  };

  const openCreate = (direct: boolean) => {
    setDirectAdd(direct);
    setSelected(null);
    setForm({ ...EMPTY_FORM, unit_id: units.find((u) => u.status === "vacant")?.id ?? "" });
    setFormError("");
    setModal("create");
  };

  const openEdit = (unit: UnitRecord) => {
    setDirectAdd(false);
    setSelected(unit);
    setForm({
      tenant_name: unit.tenant_name ?? "",
      national_id: unit.tenant_national_id ?? "",
      phone: unit.tenant_phone ?? "",
      unit_id: unit.id,
      monthly_rent_rwf: String(unit.monthly_rent_rwf),
      lease_start: unit.lease_start ?? new Date().toISOString().slice(0, 10),
      lease_end: unit.lease_end ?? new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10),
      channel: "sms",
    });
    setFormError("");
    setModal("edit");
  };

  const assignTenant = (unitId: string, patch: Partial<UnitRecord>) => {
    updateUnit(unitId, patch);
    refresh();
  };

  const confirmInvitation = (invite: TenantInvitationRecord) => {
    markInvitationConfirmed(invite.token);
    const target = units.find((u) => u.id === invite.unit_id);
    if (target) {
      updateUnit(target.id, {
        status: "occupied",
        tenant_name: invite.tenant_name,
        tenant_national_id: invite.national_id,
        tenant_phone: invite.phone,
        monthly_rent_rwf: invite.monthly_rent_rwf,
        lease_start: new Date().toISOString().slice(0, 10),
      });
    }
    refresh();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = form.national_id.replace(/\D/g, "");
    const rent = Number(form.monthly_rent_rwf);
    const unit = units.find((u) => u.id === form.unit_id);
    if (!form.tenant_name.trim() || (digits.length !== 15 && digits.length !== 16) || form.phone.trim().length < 9 || !unit || !Number.isFinite(rent) || rent <= 0) {
      setFormError(t("owner3.formRequired"));
      return;
    }
    const nationalId = `${digits.slice(0, 4)} ${digits.slice(4, 6)} ${digits.slice(6, 10)} ${digits.slice(10, 13)} ${digits.slice(13, 16)}`;

    if (modal === "edit" && selected) {
      updateUnit(selected.id, {
        tenant_name: form.tenant_name.trim(),
        tenant_national_id: nationalId,
        tenant_phone: form.phone.trim(),
        monthly_rent_rwf: rent,
        lease_start: form.lease_start,
        lease_end: form.lease_end,
      });
      setNotice(t("owner3.editTitle"));
      setModal(null);
      refresh();
      return;
    }

    if (directAdd) {
      assignTenant(unit.id, {
        status: "occupied",
        tenant_name: form.tenant_name.trim(),
        tenant_national_id: nationalId,
        tenant_phone: form.phone.trim(),
        monthly_rent_rwf: rent,
        lease_start: form.lease_start,
        lease_end: form.lease_end,
      });
      setNotice(t("owner3.inviteCreated"));
      setModal(null);
      return;
    }

    const token = makeInvitationToken(form.tenant_name);
    const inviteRecord: InviteRecord = {
      token,
      owner_id: activeUser.id,
      owner_name: activeUser.full_name,
      owner_phone: activeUser.phone,
      tenant_name: form.tenant_name.trim(),
      national_id: nationalId,
      phone: form.phone.trim(),
      unit: `${unit.property_name} · ${unit.floor} · ${unit.unit_code}`,
      monthly_rent_rwf: rent,
      created_at: new Date().toISOString(),
      status: "pending",
      otp_code: makeOtpCode(),
      source: "owner",
    };
    // Legacy invite ledger powers /invite/[token]; Sprint 3 ledger powers live status.
    saveInvite(inviteRecord);
    saveInvitation({
      token,
      owner_id: activeUser.id,
      owner_name: activeUser.full_name,
      tenant_name: inviteRecord.tenant_name,
      national_id: nationalId,
      phone: inviteRecord.phone,
      property_name: unit.property_name,
      unit_id: unit.id,
      unit_label: `${unit.floor} · ${unit.unit_code}`,
      monthly_rent_rwf: rent,
      channel: form.channel,
      status: "pending",
      otp_code: inviteRecord.otp_code ?? "849210",
      created_at: new Date().toISOString(),
    });
    setLinkedUnitId(unit.id);
    refresh();
    setNotice(`${t("owner3.inviteCreated")} · inzutrust.rw/invite/${token}`);
    setModal(null);
    if (form.channel === "ussd") {
      setUssdInvite(inviteRecord);
    }
  };

  const handleRemove = () => {
    if (!selected) return;
    updateUnit(selected.id, {
      status: "vacant",
      tenant_id: undefined,
      tenant_name: undefined,
      tenant_national_id: undefined,
      tenant_phone: undefined,
      tenant_score: undefined,
      lease_start: undefined,
      lease_end: undefined,
      migrated_at: new Date().toISOString(),
    });
    setNotice(`${t("owner3.migrated")} · ${selected.unit_code}`);
    setModal(null);
    refresh();
  };

  return (
    <div>
      <PageHeader
        eyebrow={t("owner3.eyebrow")}
        title={t("owner3.title")}
        subtitle={t("owner3.subtitle")}
        actions={
          <>
            <button type="button" className={S3.btnSecondary} onClick={() => openCreate(true)}>
              <Plus className="h-4 w-4" />
              {t("owner3.migrateRemove")}
            </button>
            <button type="button" className={S3.btnPrimary} onClick={() => openCreate(false)}>
              <Plus className="h-4 w-4" />
              {t("owner3.registerTenant")}
            </button>
          </>
        }
      />

      {notice && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-trust/40 bg-accent-soft/40 px-4 py-3 text-xs font-semibold text-emerald-trust">
          <span className="inline-flex items-center gap-2">
            <Check className="h-4 w-4" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice("")} className="text-[0.65rem] uppercase">
            ×
          </button>
        </div>
      )}

      {/* Six KPI cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <KpiCard
          label={t("owner3.kpiUnits")}
          value={`${metrics.totalUnits} / ${metrics.occupiedUnits}`}
          sub={`${metrics.totalShops} ${t("owner3.shopsSuffix")} · ${metrics.vacantUnits} ${t("owner3.vacant")}`}
          icon={<OwnerBuildingIcon size={20} />}
        />
        <KpiCard
          label={t("owner3.kpiExpected")}
          value={formatMoney(metrics.expectedMonthlyRent)}
          sub={`${metrics.occupiedUnits} ${t("owner3.occupied")}`}
          icon={<RentWalletIcon size={20} />}
          accent="obsidian"
        />
        <KpiCard
          label={t("owner3.kpiCollected")}
          value={formatMoney(metrics.collectedThisMonth)}
          sub={`${metrics.collectionRate}% ${t("owner3.collectionRate")}`}
          icon={<ReceiptSealIcon size={20} />}
        />
        <KpiCard
          label={t("owner3.kpiArrears")}
          value={formatMoney(metrics.overdueArrears)}
          sub={metrics.overdueArrears > 0 ? "Action required" : "Fully collected"}
          icon={<VerifiedSealIcon size={20} />}
          accent="gold"
        />
        <KpiCard
          label={t("owner3.kpiYield")}
          value={`${metrics.annualizedRentalYield}%`}
          sub="Annualised on portfolio valuation"
          icon={<OwnerBuildingIcon size={20} />}
        />
        <KpiCard
          label={t("owner3.kpiAvgScore")}
          value={`${metrics.averageTrustScore} / 1000`}
          sub="Verified INZUTRUST scores"
          icon={<ScoreGaugeIcon size={20} />}
          accent="gold"
        />
      </div>

      {/* Unique owner invite link banner */}
      <section className="executive-card decorative mt-6 overflow-hidden bg-obsidian p-0 text-white">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#D97706]/20 text-[#FCD34D]">
              <LinkInviteIcon size={26} />
            </span>
            <div>
              <p className="font-mono text-[0.62rem] uppercase tracking-[0.2em] text-[#FCD34D]">
                {t("owner3.inviteBannerTitle")}
              </p>
              <h2 className="mt-1 font-display text-lg font-bold">{t("owner3.registerTenant")}</h2>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-300">
                {t("owner3.inviteBannerDesc")}
              </p>
              <p className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#D97706]/40 bg-white/5 px-3 py-1.5 font-mono text-xs font-semibold text-[#FCD34D]">
                {OWNER_INVITE_LINK}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 sm:flex-col">
            <button type="button" onClick={copyLink} className={S3.btnPrimary}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {t("owner3.copySend")}
            </button>
            <a
              href={`sms:?body=${encodeURIComponent(`Join INZUTRUST under ${activeUser.full_name}: https://${OWNER_INVITE_LINK}`)}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              <UssdPhoneIcon size={16} />
              {t("common.sms")}
            </a>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Verified rental onboarding: https://${OWNER_INVITE_LINK}`)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-trust/50 bg-emerald-trust/20 px-4 py-2.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-trust/30"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {t("common.whatsapp")}
            </a>
          </div>
        </div>
      </section>

      {/* Live invitation status */}
      <section className="executive-card mt-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              {t("owner3.invitationsLedger")}
            </h2>
            <p className="text-xs text-ink-muted">{t("owner3.liveStatus")}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone="gold">{pendingCount} {t("owner3.pendingCount")}</Badge>
            <Badge tone="emerald">{confirmedCount} {t("owner3.confirmedCount")}</Badge>
          </div>
        </div>
        {invitations.length === 0 ? (
          <div className="mt-4">
            <EmptyState>{t("owner3.noInvitations")}</EmptyState>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse">
              <thead>
                <tr className="border-b border-line">
                  <th className={S3.th}>{t("owner3.tenant")}</th>
                  <th className={S3.th}>{t("owner3.unit")}</th>
                  <th className={S3.th}>{t("owner3.onboardingChannel")}</th>
                  <th className={S3.th}>{t("owner3.status")}</th>
                  <th className={S3.th}>{t("owner3.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((invite) => (
                  <tr key={invite.token} className="border-b border-line/70 last:border-0">
                    <td className={S3.td}>
                      <p className="font-semibold">{invite.tenant_name}</p>
                      <p className="font-mono text-[0.65rem] text-ink-muted">inzutrust.rw/invite/{invite.token}</p>
                    </td>
                    <td className={S3.td}>{invite.unit_label}</td>
                    <td className={S3.td}>
                      <Badge tone="neutral">
                        {invite.channel === "ussd" ? t("owner3.ussdKeypad") : t("owner3.smsLink")}
                      </Badge>
                    </td>
                    <td className={S3.td}>
                      <Badge tone={invite.status === "confirmed" ? "emerald" : "gold"}>
                        {invite.status === "confirmed" ? t("owner3.confirmedCount") : t("owner3.pendingCount")}
                      </Badge>
                    </td>
                    <td className={S3.td}>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/invite/${invite.token}`}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-trust hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          {t("common.continue")}
                        </Link>
                        {invite.status === "pending" && (
                          <button
                            type="button"
                            onClick={() => confirmInvitation(invite)}
                            className="inline-flex items-center gap-1 font-semibold text-champagne hover:underline"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {t("common.done")}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Tenant lifecycle CRUD */}
      <section className="executive-card mt-6 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              {t("owner3.tenantLifecycle")}
            </h2>
            <p className="text-xs text-ink-muted">
              {t("owner3.filterBuilding")} · {t("owner3.filterFloor")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-ink-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("common.search")}
                className={`${S3.input} !py-2 !pl-8 text-xs`}
              />
            </label>
            <select
              aria-label={t("owner3.filterBuilding")}
              value={building}
              onChange={(e) => setBuilding(e.target.value)}
              className={`${S3.input} w-auto !py-2 text-xs`}
            >
              <option value="all">{t("owner3.allBuildings")}</option>
              {buildingNames.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            <select
              aria-label={t("owner3.filterFloor")}
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              className={`${S3.input} w-auto !py-2 text-xs`}
            >
              <option value="all">{t("owner3.allFloors")}</option>
              {floorNames.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse">
            <thead>
              <tr className="border-b border-line">
                <th className={S3.th}>{t("owner3.tenant")}</th>
                <th className={S3.th}>{t("owner3.unit")}</th>
                <th className={S3.th}>{t("owner3.rent")}</th>
                <th className={S3.th}>{t("owner3.score")}</th>
                <th className={S3.th}>{t("owner3.status")}</th>
                <th className={S3.th}>{t("owner3.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredUnits.map((unit) => (
                <tr key={unit.id} className="border-b border-line/70 last:border-0">
                  <td className={S3.td}>
                    <p className="font-semibold">{unit.tenant_name ?? "—"}</p>
                    <p className="font-mono text-[0.65rem] text-ink-muted">
                      {unit.tenant_national_id ?? unit.tenant_phone ?? "No tenant on record"}
                    </p>
                  </td>
                  <td className={S3.td}>
                    <p className="font-semibold">{unit.unit_code}</p>
                    <p className="text-[0.68rem] text-ink-muted">
                      {unit.property_name} · {unit.floor}
                    </p>
                  </td>
                  <td className={`${S3.td} font-mono font-semibold`}>{formatRwf(unit.monthly_rent_rwf)}</td>
                  <td className={`${S3.td} font-mono`}>{unit.tenant_score ?? "—"}</td>
                  <td className={S3.td}>
                    <Badge tone={unit.status === "occupied" ? "emerald" : "neutral"}>
                      {unit.status === "occupied" ? t("owner3.occupied") : t("owner3.vacant")}
                    </Badge>
                  </td>
                  <td className={S3.td}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {unit.status === "vacant" && (
                        <button
                          type="button"
                          onClick={() => {
                            setDirectAdd(true);
                            setSelected(unit);
                            setForm({ ...EMPTY_FORM, unit_id: unit.id, monthly_rent_rwf: String(unit.monthly_rent_rwf) });
                            setFormError("");
                            setModal("create");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-trust/40 px-2 py-1 text-[0.68rem] font-semibold text-emerald-trust hover:bg-accent-soft/50"
                        >
                          <Plus className="h-3 w-3" />
                          {t("owner3.tenant")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(unit)}
                        className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[0.68rem] font-semibold text-ink hover:border-emerald-trust/50"
                      >
                        <Pencil className="h-3 w-3" />
                        {t("owner3.editTenant")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(unit);
                          setModal("remove");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-400/40 px-2 py-1 text-[0.68rem] font-semibold text-red-600 hover:bg-red-500/10 dark:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" />
                        {t("owner3.migrateRemove")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredUnits.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-xs text-ink-muted">
                    {t("props.noUnits")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create / Invite / Edit modal */}
      <Modal
        open={modal === "create" || modal === "edit"}
        title={
          modal === "edit"
            ? t("owner3.editTitle")
            : directAdd
              ? t("owner3.registerTenant")
              : t("owner3.registerTenant")
        }
        subtitle={modal === "edit" ? t("owner3.editDesc") : t("owner3.inviteBannerDesc")}
        onClose={() => setModal(null)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t("owner3.tenant")}>
              <input
                required
                className={S3.input}
                value={form.tenant_name}
                onChange={(e) => setForm({ ...form, tenant_name: e.target.value })}
                placeholder="Jean Claude Mugisha"
              />
            </Field>
            <Field label="16-digit National ID">
              <input
                required
                inputMode="numeric"
                maxLength={22}
                className={`${S3.input} font-mono`}
                value={form.national_id}
                onChange={(e) => setForm({ ...form, national_id: e.target.value })}
                placeholder="1 97 04 1989 003 42 8"
              />
            </Field>
            <Field label="Phone">
              <input
                required
                type="tel"
                className={S3.input}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+250 788 312 440"
              />
            </Field>
            <Field label={t("owner3.unit")}>
              <select
                required
                className={S3.input}
                value={form.unit_id}
                onChange={(e) => {
                  const unit = units.find((u) => u.id === e.target.value);
                  setForm({
                    ...form,
                    unit_id: e.target.value,
                    monthly_rent_rwf: String(unit?.monthly_rent_rwf ?? ""),
                  });
                }}
              >
                <option value="">—</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.property_name} · {unit.floor} · {unit.unit_code}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("props.monthlyRent")}>
              <input
                required
                type="number"
                min={1000}
                className={`${S3.input} font-mono`}
                value={form.monthly_rent_rwf}
                onChange={(e) => setForm({ ...form, monthly_rent_rwf: e.target.value })}
              />
            </Field>
            <Field label={t("owner3.leaseDates")}>
              <div className="flex gap-2">
                <input
                  type="date"
                  className={S3.input}
                  value={form.lease_start}
                  onChange={(e) => setForm({ ...form, lease_start: e.target.value })}
                />
                <input
                  type="date"
                  className={S3.input}
                  value={form.lease_end}
                  onChange={(e) => setForm({ ...form, lease_end: e.target.value })}
                />
              </div>
            </Field>
          </div>

          {modal === "create" && !directAdd && (
            <div>
              <span className={S3.label}>{t("owner3.onboardingChannel")}</span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(["sms", "ussd"] as InviteChannel[]).map((channel) => (
                  <button
                    key={channel}
                    type="button"
                    onClick={() => setForm({ ...form, channel })}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold ${
                      form.channel === channel
                        ? "border-emerald-trust bg-accent-soft/50 text-ink"
                        : "border-line bg-surface text-ink-muted hover:border-emerald-trust/40"
                    }`}
                  >
                    {channel === "sms" ? <LinkInviteIcon size={18} /> : <UssdPhoneIcon size={18} />}
                    {channel === "sms" ? t("owner3.smsLink") : t("owner3.ussdKeypad")}
                  </button>
                ))}
              </div>
            </div>
          )}

          {formError && <p className="text-xs font-semibold text-red-600 dark:text-red-400">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModal(null)} className={S3.btnSecondary}>
              {t("common.back")}
            </button>
            <button type="submit" className={S3.btnPrimary}>
              <Check className="h-4 w-4" />
              {modal === "edit" ? t("owner3.editTenant") : t("owner3.registerTenant")}
            </button>
          </div>
        </form>
      </Modal>

      {/* Remove / migrate confirmation */}
      <Modal
        open={modal === "remove"}
        title={t("owner3.removeTitle")}
        subtitle={t("owner3.removeDesc")}
        onClose={() => setModal(null)}
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-surface-muted/60 p-4 text-xs">
              <p className="font-semibold text-ink">{selected.tenant_name ?? "Vacant unit"}</p>
              <p className="mt-1 text-ink-muted">
                {selected.property_name} · {selected.floor} · {selected.unit_code}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModal(null)} className={S3.btnSecondary}>
                {t("common.back")}
              </button>
              <button type="button" onClick={handleRemove} className={S3.btnDark}>
                <Trash2 className="h-4 w-4" />
                {t("owner3.confirmRemove")}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {ussdInvite && (
        <UssdSimulator
          open
          mode="register"
          invite={ussdInvite}
          onClose={() => setUssdInvite(null)}
          onRegisterConfirmed={() => {
            completeInviteRegistration(ussdInvite.token);
            const inv = getInvitations().find((i) => i.token.toUpperCase() === ussdInvite.token.toUpperCase());
            if (inv) confirmInvitation(inv);
            else if (linkedUnitId) {
              updateUnit(linkedUnitId, {
                status: "occupied",
                tenant_name: ussdInvite.tenant_name,
                tenant_national_id: ussdInvite.national_id,
                tenant_phone: ussdInvite.phone,
                monthly_rent_rwf: ussdInvite.monthly_rent_rwf,
              });
              refresh();
            }
            setNotice(`${t("owner3.inviteCreated")} · ${ussdInvite.token}`);
          }}
        />
      )}
    </div>
  );
}
