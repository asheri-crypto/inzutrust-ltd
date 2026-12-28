import { redirect } from "next/navigation";

const SECTION_MAP: Record<string, string> = {
  properties: "/owner/properties",
  "lease-screening": "/lease-screening",
  screening: "/lease-screening",
  bank: "/bank",
  reports: "/owner/reports",
  checklist: "/checklist",
  settings: "/settings",
  notifications: "/notifications",
  pay: "/tenant/pay",
  receipts: "/tenant/receipts",
  score: "/tenant/score",
};

export default async function DashboardSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  redirect(SECTION_MAP[section] ?? (section.startsWith("tenant") ? "/tenant" : "/owner"));
}
