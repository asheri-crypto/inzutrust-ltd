import { Suspense } from "react";
import { AdminLoginFlow } from "@/components/AdminLoginFlow";

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <AdminLoginFlow />
    </Suspense>
  );
}
