import {
  PassportIcon,
  ScoreGaugeIcon,
  RentWalletIcon,
  ReceiptSealIcon,
  SettingsIcon,
  OwnerBuildingIcon,
  ScreenLeaseIcon,
  ReportIcon,
  BankLandmarkIcon,
  VerifiedSealIcon,
  BillingIcon,
  type BrandIconComponent,
} from "@/components/Icons";
import type { TranslationKey } from "@/lib/i18n";
import type { Role } from "@/lib/demo-data";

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
    { href: "/dashboard/settings", labelKey: "nav.settings", icon: SettingsIcon },
  ],
  owner: [
    { href: "/dashboard/control-center", labelKey: "nav.controlCenter", icon: OwnerBuildingIcon },
    { href: "/dashboard/properties", labelKey: "nav.properties", icon: OwnerBuildingIcon },
    { href: "/dashboard/screen-leases", labelKey: "nav.screenLeases", icon: ScreenLeaseIcon },
    { href: "/dashboard/rra-bank", labelKey: "nav.rraBank", icon: ReportIcon },
    { href: "/dashboard/settings", labelKey: "nav.settings", icon: SettingsIcon },
  ],
  bank: [
    { href: "/dashboard/verify-applicant", labelKey: "nav.verifyApplicant", icon: VerifiedSealIcon },
    { href: "/dashboard/verified-reports", labelKey: "nav.verifiedReports", icon: ReportIcon },
    { href: "/dashboard/partner-billing", labelKey: "nav.partnerBilling", icon: BillingIcon },
    { href: "/dashboard/settings", labelKey: "nav.settings", icon: SettingsIcon },
  ],
};

export const ROLE_ICON: Record<Role, BrandIconComponent> = {
  tenant: PassportIcon,
  owner: OwnerBuildingIcon,
  bank: BankLandmarkIcon,
};

export function getNavForRole(role: Role): NavItem[] {
  return NAV_BY_ROLE[role];
}

export function getDefaultHref(role: Role): string {
  return NAV_BY_ROLE[role][0].href;
}
