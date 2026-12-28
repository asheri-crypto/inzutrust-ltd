import { Suspense } from "react";
import { KycFlow } from "@/components/KycFlow";

export default function KycPage() {
  return (
    <Suspense fallback={null}>
      <KycFlow />
    </Suspense>
  );
}
