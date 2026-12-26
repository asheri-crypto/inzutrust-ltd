"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Plus, Trash2 } from "lucide-react";
import { OwnerBuildingIcon, VerifiedSealIcon } from "@/components/Icons";
import { Badge, EmptyState, Field, PageHeader, S3 } from "@/components/Sprint3UI";
import { useAppContext } from "@/context/AppContext";
import {
  deleteUnit,
  formatMoney,
  getProperties,
  getUnits,
  saveProperty,
  saveUnit,
  syncProperties,
  syncUnits,
  type PropertyRecord,
  type PropertyType,
  type UnitKind,
  type UnitRecord,
} from "@/lib/sprint3-store";

const FLOOR_OPTIONS = ["Ground Floor", "1st Floor", "2nd Floor", "3rd Floor"];
const KIND_OPTIONS: { value: UnitKind; labelKey: "props.kindApartment" | "props.kindHouse" | "props.kindShop" | "props.kindOffice" | "props.kindStall" }[] = [
  { value: "apartment", labelKey: "props.kindApartment" },
  { value: "house", labelKey: "props.kindHouse" },
  { value: "shop", labelKey: "props.kindShop" },
  { value: "office", labelKey: "props.kindOffice" },
  { value: "market_stall", labelKey: "props.kindStall" },
];

export default function PropertiesPage() {
  const { t, activeUser } = useAppContext();
  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [notice, setNotice] = useState("");
  const [propertyForm, setPropertyForm] = useState({
    name: "",
    type: "residential" as PropertyType,
    district: "Gasabo",
    address: "",
    floors: ["Ground Floor", "1st Floor", "2nd Floor"],
  });
  const [unitForm, setUnitForm] = useState({
    property_id: "",
    floor: "Ground Floor",
    unit_code: "",
    kind: "apartment" as UnitKind,
    monthly_rent_rwf: "",
    service_charge_rwf: "",
  });
  const [filterProperty, setFilterProperty] = useState("all");
  const [filterFloor, setFilterFloor] = useState("all");

  const refresh = useCallback(() => {
    setProperties(getProperties());
    setUnits(getUnits());
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (active) refresh();
      await Promise.allSettled([syncProperties(), syncUnits()]);
      if (active) refresh();
    });
    return () => {
      active = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (!propertyForm.floors.includes(unitForm.floor) && propertyForm.floors.length > 0) {
      // Keep local form selection consistent when the property floor set changes.
      Promise.resolve().then(() => setUnitForm((f) => ({ ...f, floor: propertyForm.floors[0] })));
    }
  }, [propertyForm.floors, unitForm.floor]);

  const selectedProperty = useMemo(
    () => properties.find((p) => p.id === unitForm.property_id),
    [properties, unitForm.property_id],
  );
  const availableFloors = selectedProperty?.floors ?? propertyForm.floors;
  const filteredUnits = useMemo(
    () =>
      units.filter((unit) => {
        if (filterProperty !== "all" && unit.property_name !== filterProperty) return false;
        if (filterFloor !== "all" && unit.floor !== filterFloor) return false;
        return true;
      }),
    [units, filterProperty, filterFloor],
  );

  const toggleFloor = (floor: string) => {
    setPropertyForm((current) => ({
      ...current,
      floors: current.floors.includes(floor)
        ? current.floors.filter((f) => f !== floor)
        : [...current.floors, floor].sort((a, b) => FLOOR_OPTIONS.indexOf(a) - FLOOR_OPTIONS.indexOf(b)),
    }));
  };

  const handleCreateProperty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyForm.name.trim() || propertyForm.floors.length === 0) return;
    const created = saveProperty({
      owner_id: activeUser.id,
      name: propertyForm.name.trim(),
      type: propertyForm.type,
      district: propertyForm.district,
      address: propertyForm.address.trim() || `${propertyForm.district}, Kigali`,
      floors: propertyForm.floors,
    });
    setPropertyForm({ ...propertyForm, name: "", address: "" });
    setUnitForm((f) => ({ ...f, property_id: created.id, floor: created.floors[0] ?? "Ground Floor" }));
    setNotice(`${t("props.createdProperty")} · ${created.name}`);
    refresh();
  };

  const handleCreateUnit = (e: React.FormEvent) => {
    e.preventDefault();
    const property = selectedProperty ?? properties[0];
    const rent = Number(unitForm.monthly_rent_rwf);
    const service = Number(unitForm.service_charge_rwf || 0);
    if (!property || !unitForm.unit_code.trim() || !Number.isFinite(rent) || rent <= 0) return;
    saveUnit({
      property_id: property.id,
      property_name: property.name,
      floor: unitForm.floor || property.floors[0] || "Ground Floor",
      unit_code: unitForm.unit_code.trim().toUpperCase(),
      kind: unitForm.kind,
      monthly_rent_rwf: rent,
      service_charge_rwf: Math.max(0, service),
      status: "vacant",
    });
    setUnitForm((f) => ({ ...f, unit_code: "", monthly_rent_rwf: "", service_charge_rwf: "" }));
    setNotice(`${t("props.createdUnit")} · ${unitForm.unit_code.trim().toUpperCase()}`);
    refresh();
  };

  const removeVacantUnit = (unit: UnitRecord) => {
    if (unit.status !== "vacant") return;
    deleteUnit(unit.id);
    refresh();
  };

  return (
    <div>
      <PageHeader
        eyebrow={t("props.eyebrow")}
        title={t("props.title")}
        subtitle={t("props.subtitle")}
        actions={
          <Link href="/owner" className={S3.btnSecondary}>
            <OwnerBuildingIcon size={17} />
            {t("owner3.title")}
          </Link>
        }
      />

      {notice && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-trust/40 bg-accent-soft/40 px-4 py-3 text-xs font-semibold text-emerald-trust">
          <span className="inline-flex items-center gap-2"><Check className="h-4 w-4" />{notice}</span>
          <button type="button" onClick={() => setNotice("")}>×</button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Add property / plaza */}
        <section className="executive-card p-5">
          <h2 className="font-display text-base font-bold text-ink">{t("props.addProperty")}</h2>
          <p className="mt-1 text-xs text-ink-muted">{t("props.floorsHint")}</p>
          <form onSubmit={handleCreateProperty} className="mt-4 space-y-4">
            <Field label={t("props.propertyName")}>
              <input
                required
                className={S3.input}
                value={propertyForm.name}
                onChange={(e) => setPropertyForm({ ...propertyForm, name: e.target.value })}
                placeholder="Kigali Garden Residences / Kigali Trade Market"
              />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t("props.propertyType")}>
                <select
                  className={S3.input}
                  value={propertyForm.type}
                  onChange={(e) => setPropertyForm({ ...propertyForm, type: e.target.value as PropertyType })}
                >
                  <option value="residential">{t("props.residential")}</option>
                  <option value="commercial">{t("props.commercial")}</option>
                </select>
              </Field>
              <Field label={t("props.district")}>
                <select
                  className={S3.input}
                  value={propertyForm.district}
                  onChange={(e) => setPropertyForm({ ...propertyForm, district: e.target.value })}
                >
                  {["Gasabo", "Kicukiro", "Nyarugenge"].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label={t("props.address")}>
              <input
                className={S3.input}
                value={propertyForm.address}
                onChange={(e) => setPropertyForm({ ...propertyForm, address: e.target.value })}
                placeholder="KG 9 Ave, Kacyiru, Kigali"
              />
            </Field>
            <div>
              <span className={S3.label}>{t("props.floors")}</span>
              <div className="flex flex-wrap gap-2">
                {FLOOR_OPTIONS.map((floor) => (
                  <button
                    key={floor}
                    type="button"
                    onClick={() => toggleFloor(floor)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      propertyForm.floors.includes(floor)
                        ? "border-emerald-trust bg-accent-soft/60 text-emerald-trust"
                        : "border-line bg-surface text-ink-muted"
                    }`}
                  >
                    {propertyForm.floors.includes(floor) && <Check className="h-3 w-3" />}
                    {floor}
                  </button>
                ))}
              </div>
            </div>
            <button type="submit" className={S3.btnPrimary}>
              <Plus className="h-4 w-4" />
              {t("props.createProperty")}
            </button>
          </form>
        </section>

        {/* Add unit */}
        <section className="executive-card p-5">
          <h2 className="font-display text-base font-bold text-ink">{t("props.addUnit")}</h2>
          <p className="mt-1 text-xs text-ink-muted">
            {t("props.selectProperty")} · {t("props.selectFloor")}
          </p>
          <form onSubmit={handleCreateUnit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t("props.selectProperty")}>
                <select
                  className={S3.input}
                  value={unitForm.property_id || properties[0]?.id || ""}
                  onChange={(e) => {
                    const prop = properties.find((p) => p.id === e.target.value);
                    setUnitForm({ ...unitForm, property_id: e.target.value, floor: prop?.floors[0] ?? "Ground Floor" });
                  }}
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </Field>
              <Field label={t("props.selectFloor")}>
                <select
                  className={S3.input}
                  value={unitForm.floor}
                  onChange={(e) => setUnitForm({ ...unitForm, floor: e.target.value })}
                >
                  {availableFloors.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t("props.unitCode")}>
                <input
                  required
                  className={`${S3.input} font-mono`}
                  value={unitForm.unit_code}
                  onChange={(e) => setUnitForm({ ...unitForm, unit_code: e.target.value })}
                  placeholder="KG7-CGR-204 / NTP-GF-S12"
                />
              </Field>
              <Field label={t("props.unitKind")}>
                <select
                  className={S3.input}
                  value={unitForm.kind}
                  onChange={(e) => setUnitForm({ ...unitForm, kind: e.target.value as UnitKind })}
                >
                  {KIND_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{t(opt.labelKey)}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t("props.monthlyRent")}>
                <input
                  required
                  type="number"
                  min={1000}
                  className={`${S3.input} font-mono`}
                  value={unitForm.monthly_rent_rwf}
                  onChange={(e) => setUnitForm({ ...unitForm, monthly_rent_rwf: e.target.value })}
                  placeholder="450000"
                />
              </Field>
              <Field label={t("props.serviceCharge")}>
                <input
                  type="number"
                  min={0}
                  className={`${S3.input} font-mono`}
                  value={unitForm.service_charge_rwf}
                  onChange={(e) => setUnitForm({ ...unitForm, service_charge_rwf: e.target.value })}
                  placeholder="15000"
                />
              </Field>
            </div>
            <button type="submit" className={S3.btnDark}>
              <Plus className="h-4 w-4" />
              {t("props.createUnit")}
            </button>
          </form>
        </section>
      </div>

      {/* Configured properties */}
      <section className="mt-6">
        <h2 className="mb-3 font-display text-base font-bold text-ink">{t("props.portfolio")}</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {properties.map((property) => {
            const propUnits = units.filter((u) => u.property_id === property.id);
            const monthly = propUnits.reduce((s, u) => s + u.monthly_rent_rwf, 0);
            return (
              <div key={property.id} className="executive-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
                      <OwnerBuildingIcon size={21} />
                    </span>
                    <div>
                      <h3 className="font-display text-sm font-bold text-ink">{property.name}</h3>
                      <p className="text-[0.7rem] text-ink-muted">{property.address}</p>
                    </div>
                  </div>
                  <Badge tone={property.type === "commercial" ? "gold" : "emerald"}>
                    {property.type === "commercial" ? t("props.commercial") : t("props.residential")}
                  </Badge>
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {property.floors.map((floor) => (
                    <span key={floor} className="rounded-md border border-line bg-surface-muted px-2 py-0.5 font-mono text-[0.62rem] text-ink-muted">
                      {floor}
                    </span>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
                  <div>
                    <p className="font-display text-sm font-bold text-ink">{propUnits.length}</p>
                    <p className="text-[0.62rem] text-ink-muted">{t("owner3.unitsSuffix")}</p>
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold text-emerald-trust">
                      {propUnits.filter((u) => u.status === "occupied").length}
                    </p>
                    <p className="text-[0.62rem] text-ink-muted">{t("owner3.occupied")}</p>
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold text-ink">{formatMoney(monthly)}</p>
                    <p className="text-[0.62rem] text-ink-muted">{t("owner3.kpiExpected")}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUnitForm((f) => ({ ...f, property_id: property.id, floor: property.floors[0] ?? "Ground Floor" }));
                    setFilterProperty(property.name);
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 text-[0.7rem] font-semibold text-emerald-trust hover:underline"
                >
                  <VerifiedSealIcon size={14} />
                  {t("props.selectProperty")} →
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Unit inventory */}
      <section className="executive-card mt-6 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-base font-bold text-ink">{t("props.unitLedger")}</h2>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label={t("owner3.filterBuilding")}
              className={`${S3.input} w-auto !py-2 text-xs`}
              value={filterProperty}
              onChange={(e) => setFilterProperty(e.target.value)}
            >
              <option value="all">{t("owner3.allBuildings")}</option>
              {properties.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
            </select>
            <select
              aria-label={t("owner3.filterFloor")}
              className={`${S3.input} w-auto !py-2 text-xs`}
              value={filterFloor}
              onChange={(e) => setFilterFloor(e.target.value)}
            >
              <option value="all">{t("owner3.allFloors")}</option>
              {FLOOR_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
        </div>
        {filteredUnits.length === 0 ? (
          <div className="mt-4"><EmptyState>{t("props.noUnits")}</EmptyState></div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse">
              <thead>
                <tr className="border-b border-line">
                  <th className={S3.th}>{t("props.unitCode")}</th>
                  <th className={S3.th}>{t("owner3.filterBuilding")}</th>
                  <th className={S3.th}>{t("owner3.filterFloor")}</th>
                  <th className={S3.th}>{t("props.unitKind")}</th>
                  <th className={S3.th}>{t("props.monthlyRent")}</th>
                  <th className={S3.th}>{t("props.serviceCharge")}</th>
                  <th className={S3.th}>{t("owner3.status")}</th>
                  <th className={S3.th}>{t("owner3.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredUnits.map((unit) => (
                  <tr key={unit.id} className="border-b border-line/70 last:border-0">
                    <td className={`${S3.td} font-mono font-semibold`}>{unit.unit_code}</td>
                    <td className={S3.td}>{unit.property_name}</td>
                    <td className={S3.td}>{unit.floor}</td>
                    <td className={S3.td}>{t(KIND_OPTIONS.find((k) => k.value === unit.kind)?.labelKey ?? "props.kindApartment")}</td>
                    <td className={`${S3.td} font-mono`}>{formatMoney(unit.monthly_rent_rwf)}</td>
                    <td className={`${S3.td} font-mono`}>{formatMoney(unit.service_charge_rwf)}</td>
                    <td className={S3.td}>
                      <Badge tone={unit.status === "occupied" ? "emerald" : "neutral"}>
                        {unit.status === "occupied" ? t("owner3.occupied") : t("owner3.vacant")}
                      </Badge>
                    </td>
                    <td className={S3.td}>
                      {unit.status === "vacant" && (
                        <button
                          type="button"
                          onClick={() => removeVacantUnit(unit)}
                          aria-label={`Delete ${unit.unit_code}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-400/40 px-2 py-1 text-[0.68rem] font-semibold text-red-600 hover:bg-red-500/10 dark:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                          {t("owner3.markVacant")}
                        </button>
                      )}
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
