import {
  LayoutDashboard,
  Wallet,
  ReceiptText,
  FileCheck2,
  Settings,
  Building2,
  ShieldCheck,
  ClipboardList,
  CreditCard,
  Landmark,
  FileBarChart2,
  UserSearch,
  ScrollText,
  type LucideIcon,
} from "lucide-react";
import type { TranslationKey } from "@/lib/i18n";
import type { Role } from "@/lib/demo-data";

export interface NavItem {
  href: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
}

export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  tenant: [
    { href: "/dashboard/overview", labelKey: "nav.dashboard", icon: LayoutDashboard },
    { href: "/dashboard/pay-rent", labelKey: "nav.payRent", icon: Wallet },
    { href: "/dashboard/receipts", labelKey: "nav.receipts", icon: ReceiptText },
    { href: "/dashboard/lease", labelKey: "nav.lease", icon: FileCheck2 },
    { href: "/dashboard/settings", labelKey: "nav.settings", icon: Settings },
  ],
  owner: [
    { href: "/dashboard/control-center", labelKey: "nav.controlCenter", icon: Building2 },
    { href: "/dashboard/properties", labelKey: "nav.properties", icon: Landmark },
    { href: "/dashboard/screen-leases", labelKey: "nav.screenLeases", icon: ShieldCheck },
    { href: "/dashboard/rra-bank", labelKey: "nav.rraBank", icon: FileBarChart2 },
    { href: "/dashboard/settings", labelKey: "nav.settings", icon: Settings },
  ],
  bank: [
    { href: "/dashboard/verify-applicant", labelKey: "nav.verifyApplicant", icon: UserSearch },
    { href: "/dashboard/verified-reports", labelKey: "nav.verifiedReports", icon: ScrollText },
    { href: "/dashboard/partner-billing", labelKey: "nav.partnerBilling", icon: CreditCard },
    { href: "/dashboard/settings", labelKey: "nav.settings", icon: Settings },
  ],
};

export const ROLE_ICON: Record<Role, LucideIcon> = {
  tenant: ClipboardList,
  owner: Building2,
  bank: Landmark,
};

export function getNavForRole(role: Role): NavItem[] {
  return NAV_BY_ROLE[role];
}

export function getDefaultHref(role: Role): string {
  return NAV_BY_ROLE[role][0].href;
}
