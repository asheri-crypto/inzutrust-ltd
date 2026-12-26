import { DashboardView } from "@/components/DashboardView";

export default async function DashboardSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  return <DashboardView section={section} />;
}
