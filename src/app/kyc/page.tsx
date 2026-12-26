import { Suspense } from "react";
import { KycFlow } from "@/components/KycFlow";

export default function KycPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-muted">
          INZUTRUST LTD · KYC
        </div>
      }
    >
      <KycFlow />
    </Suspense>
  );
}
