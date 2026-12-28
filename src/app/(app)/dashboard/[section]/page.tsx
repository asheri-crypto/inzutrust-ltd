import { redirect } from "next/navigation";

export default async function DashboardSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  redirect(section.startsWith("owner") ? "/owner" : "/tenant");
}
