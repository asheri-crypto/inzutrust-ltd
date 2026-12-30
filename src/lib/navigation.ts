import {
  PassportIcon,
  ScoreGaugeIcon,
  RentWalletIcon,
  ReceiptSealIcon,
  SettingsIcon,
  OwnerBuildingIcon,
  ScreenLeaseIcon,
  ReportIcon,
  VerifiedSealIcon,
  BellIcon,
  type BrandIconComponent,
} from "@/components/Icons";
import type { TranslationKey } from "@/lib/i18n";
export type Role = "tenant" | "owner" | "bank" | "super_admin" | "developer";

export interface NavItem {
  href: string;
  labelKey: TranslationKey;
  icon: BrandIconComponent;
}

export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  tenant: [
    { href: "/tenant", labelKey: "nav.dashboard", icon: PassportIcon },
    { href: "/tenant/score", labelKey: "nav.score", icon: ScoreGaugeIcon },
    { href: "/tenant/pay", labelKey: "nav.payRent", icon: RentWalletIcon },
    { href: "/tenant/receipts", labelKey: "nav.receipts", icon: ReceiptSealIcon },
    { href: "/checklist", labelKey: "nav.checklist", icon: ReceiptSealIcon },
    { href: "/notifications", labelKey: "nav.notifications", icon: BellIcon },
    { href: "/settings", labelKey: "nav.settings", icon: SettingsIcon },
  ],
  owner: [
    { href: "/owner", labelKey: "nav.controlCenter", icon: OwnerBuildingIcon },
    { href: "/owner/properties", labelKey: "nav.properties", icon: OwnerBuildingIcon },
    { href: "/lease-screening", labelKey: "nav.screenLeases", icon: ScreenLeaseIcon },
    { href: "/bank", labelKey: "nav.verifyApplicant", icon: VerifiedSealIcon },
    { href: "/checklist", labelKey: "nav.checklist", icon: ReceiptSealIcon },
    { href: "/owner/reports", labelKey: "nav.rraBank", icon: ReportIcon },
    { href: "/notifications", labelKey: "nav.notifications", icon: BellIcon },
    { href: "/settings", labelKey: "nav.settings", icon: SettingsIcon },
  ],
  bank: [
    { href: "/bank", labelKey: "nav.verifyApplicant", icon: VerifiedSealIcon },
    { href: "/notifications", labelKey: "nav.notifications", icon: BellIcon },
    { href: "/settings", labelKey: "nav.settings", icon: SettingsIcon },
  ],
  // Executive roles have their own dedicated portals and never inherit landlord menus.
  super_admin: [
    { href: "/admin", labelKey: "nav.adminPortal", icon: OwnerBuildingIcon },
    { href: "/dev", labelKey: "nav.devPortal", icon: ScreenLeaseIcon },
  ],
  developer: [
    { href: "/dev", labelKey: "nav.devPortal", icon: ScreenLeaseIcon },
    { href: "/admin", labelKey: "nav.adminPortal", icon: OwnerBuildingIcon },
  ],
};

export const ROLE_ICON: Record<Role, BrandIconComponent> = {
  tenant: PassportIcon,
  owner: OwnerBuildingIcon,
  bank: VerifiedSealIcon,
  super_admin: OwnerBuildingIcon,
  developer: ScreenLeaseIcon,
};

export function getNavForRole(role: Role): NavItem[] {
  return NAV_BY_ROLE[role] ?? NAV_BY_ROLE.tenant;
}

export function getDefaultHref(role: Role): string {
  return getNavForRole(role)[0].href;
}
