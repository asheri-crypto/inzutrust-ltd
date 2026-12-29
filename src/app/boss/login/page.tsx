import { Suspense } from "react";
import { BossLoginFlow } from "@/components/BossLoginFlow";

export default function BossLoginPage() {
  return (
    <Suspense fallback={null}>
      <BossLoginFlow />
    </Suspense>
  );
}
