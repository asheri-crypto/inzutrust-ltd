"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Building2, Plus } from "lucide-react";
import { EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ProductionUI";
import { useAppContext } from "@/context/AppContext";
import { statusTranslationKey } from "@/lib/ui-labels";
import { unitTypeTranslationKey } from "@/lib/i18n";
import { fetchRows, formatRwf, insertRow, type PropertyRow, type UnitRow } from "@/lib/data";

const inputClass = "w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-emerald-trust focus:outline-none";
const labelClass = "mb-1 block text-xs font-semibold text-ink-muted";
const DISTRICTS = ["Gasabo", "Kicukiro", "Nyarugenge"];
const CATEGORIES = [
  { value: "residential", label: "Residential" },
  { value: "commercial", label: "Commercial" },
];
const UNIT_TYPES = [
  { value: "apartment", label: "Apartment" },
  { value: "house", label: "House" },
  { value: "shop", label: "Shop" },
  { value: "office", label: "Office" },
  { value: "stall", label: "Stall" },
];

export default function OwnerPropertiesPage() {
  const { t, activeUser } = useAppContext();
  const [properties, setProperties] = useState<PropertyRow[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<"none" | "property" | "unit">("none");

  const [name, setName] = useState("");
  const [category, setCategory] = useState("residential");
  const [district, setDistrict] = useState("Gasabo");
  const [sector, setSector] = useState("");

  const [propertyId, setPropertyId] = useState("");
  const [unitCode, setUnitCode] = useState("");
  const [unitType, setUnitType] = useState("apartment");
  const [rent, setRent] = useState("");
  const [serviceCharge, setServiceCharge] = useState("0");

  const load = useCallback(async () => {
    if (!activeUser) return;
    const propResult = await fetchRows<PropertyRow>("properties", {
      eq: { owner_id: activeUser.id },
      order: ["created_at", { ascending: false }],
    });
    const props = propResult.rows.filter((p) => p.owner_id === activeUser.id);
    const propIds = props.map((p) => p.id);
    const unitResult = propIds.length
      ? await fetchRows<UnitRow>("units", { in: { property_id: propIds }, limit: 500 })
      : { rows: [] as UnitRow[], error: null };
    setProperties(props);
    setUnits(unitResult.rows);
    setPropertyId((prev) => (prev && props.some((p) => p.id === prev) ? prev : props[0]?.id ?? ""));
    setError(propResult.error ?? unitResult.error);
  }, [activeUser]);

  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void Promise.resolve().then(() => (active ? load() : undefined));
    return () => { active = false; };
  }, [activeUser, load]);

  const ownerUnits = units.filter((u) => properties.some((p) => p.id === u.property_id));
  const expectedMonthly = ownerUnits.filter((u) => u.status === "vacant").reduce((s, u) => s + u.monthly_rent_rwf + u.service_charge_rwf, 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    if (form === "property" && activeUser) {
      if (!sector.trim()) { setBusy(false); setError(t("ui.props.enterSector")); return; }
      const { error: insertError } = await insertRow<PropertyRow>("properties", {
        owner_id: activeUser.id,
        building_name: name.trim(),
        property_category: category,
        district,
        sector: sector.trim(),
      });
      if (insertError) { setBusy(false); setError(insertError); return; }
      setName("");
      setSector("");
      setNotice(t("props.createdProperty"));
    } else if (form === "unit" && propertyId) {
      const { error: insertError } = await insertRow<UnitRow>("units", {
        property_id: propertyId,
        unit_number: unitCode.trim(),
        unit_type: unitType,
        monthly_rent_rwf: Math.max(0, Math.round(Number(rent) || 0)),
        service_charge_rwf: Math.max(0, Math.round(Number(serviceCharge) || 0)),
        status: "vacant",
      });
      if (insertError) { setBusy(false); setError(insertError); return; }
      setUnitCode("");
      setRent("");
      setNotice(t("props.createdUnit"));
    }
    setForm("none");
    setBusy(false);
    await load();
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        eyebrow={t("props.eyebrow")}
        title={t("props.title")}
        subtitle={t("props.subtitle")}
        actions={
          <div className="flex gap-2">
            <button type="button" onClick={() => setForm(form === "property" ? "none" : "property")} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-trust px-3.5 py-2.5 text-xs font-semibold text-white">
              <Plus className="h-3.5 w-3.5" /> {t("props.addProperty")}
            </button>
            {!!properties.length && (
              <button type="button" onClick={() => setForm(form === "unit" ? "none" : "unit")} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink">
                <Plus className="h-3.5 w-3.5" /> {t("props.addUnit")}
              </button>
            )}
          </div>
        }
      />
      {error && <ErrorBanner message={error} title={t("ui.common.notice")} onRetry={() => void load()} />}
      {notice && <p className="mb-4 rounded-xl border border-emerald-trust/30 bg-accent-soft/50 px-4 py-2.5 text-xs font-semibold text-emerald-trust">{notice}</p>}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("props.portfolio")} value={String(properties.length)} />
        <StatCard label={t("owner3.kpiUnits")} value={String(ownerUnits.length)} accent="gold" />
        <StatCard label={t("ui.props.vacantPotential")} value={formatRwf(expectedMonthly)} accent="neutral" />
      </div>

      {form !== "none" && (
        <form onSubmit={(e) => void submit(e)} className="executive-card mt-5 space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-ink">{form === "property" ? t("props.createProperty") : t("props.createUnit")}</h2>
            <button type="button" onClick={() => setForm("none")} className="text-xs font-semibold text-ink-muted">{t("common.cancel")}</button>
          </div>
          {form === "property" ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className={labelClass}>{t("props.propertyName")}</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={t("ui.checklist.buildingExample")} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t("ui.checklist.category")}</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                  {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{t(c.value === "residential" ? "ui.owner.residential" : "ui.owner.commercial")}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t("props.district")}</label>
                <select value={district} onChange={(e) => setDistrict(e.target.value)} className={inputClass}>
                  {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t("ui.checklist.sector")}</label>
                <input required value={sector} onChange={(e) => setSector(e.target.value)} placeholder={t("ui.checklist.sectorExample")} className={inputClass} />
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className={labelClass}>{t("ui.checklist.property")}</label>
                <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className={inputClass}>
                  {properties.map((p) => <option key={p.id} value={p.id}>{p.building_name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t("props.unitCode")}</label>
                <input required value={unitCode} onChange={(e) => setUnitCode(e.target.value)} placeholder={t("ui.checklist.unitPlaceholder")} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t("props.unitKind")}</label>
                <select value={unitType} onChange={(e) => setUnitType(e.target.value)} className={inputClass}>
                  {UNIT_TYPES.map((u) => <option key={u.value} value={u.value}>{t(unitTypeTranslationKey(u.value))}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t("props.monthlyRent")} (RWF)</label>
                <input required type="number" min={1} value={rent} onChange={(e) => setRent(e.target.value)} placeholder="150000" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t("props.serviceCharge")} (RWF)</label>
                <input type="number" min={0} value={serviceCharge} onChange={(e) => setServiceCharge(e.target.value)} className={inputClass} />
              </div>
            </div>
          )}
          <button type="submit" disabled={busy} className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">
            {busy ? t("common.loading") : t("common.save")}
          </button>
        </form>
      )}

      {!properties.length ? (
        <div className="mt-5">
          <EmptyState
            title={t("empty.properties")}
            body={t("empty.propertiesBody")}
            action={<button type="button" onClick={() => setForm("property")} className="rounded-xl bg-emerald-trust px-4 py-2.5 text-xs font-semibold text-white">{t("props.createProperty")}</button>}
          />
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {properties.map((property) => {
            const propertyUnits = ownerUnits.filter((u) => u.property_id === property.id);
            return (
              <section key={property.id} className="executive-card p-5">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-soft text-champagne">
                    <Building2 className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold text-ink">{property.building_name}</h2>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {property.district} · {property.sector} · {property.property_category === "commercial" ? t("ui.owner.commercial") : t("ui.owner.residential")}
                    </p>
                  </div>
                </div>
                {!propertyUnits.length ? (
                  <p className="mt-4 rounded-xl border border-line bg-surface-muted/50 p-3.5 text-xs text-ink-muted">{t("props.noUnits")}</p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-line text-[0.65rem] uppercase tracking-wider text-ink-muted">
                          <th className="py-2 pr-3">{t("props.unitCode")}</th>
                          <th className="py-2 pr-3">{t("props.unitKind")}</th>
                          <th className="py-2 pr-3">{t("owner3.rent")}</th>
                          <th className="py-2 pr-3">{t("ui.props.service")}</th>
                          <th className="py-2 pr-3">{t("owner3.status")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {propertyUnits.map((unit) => (
                          <tr key={unit.id}>
                            <td className="py-2.5 pr-3 font-mono font-semibold text-ink">{unit.unit_number}</td>
                            <td className="py-2.5 pr-3 capitalize text-ink-muted">{unit.unit_type ?? "-"}</td>
                            <td className="py-2.5 pr-3 font-mono text-ink">{formatRwf(unit.monthly_rent_rwf)}</td>
                            <td className="py-2.5 pr-3 font-mono text-ink">{formatRwf(unit.service_charge_rwf)}</td>
                            <td className="py-2.5 uppercase text-emerald-trust">{t(statusTranslationKey(unit.status))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
