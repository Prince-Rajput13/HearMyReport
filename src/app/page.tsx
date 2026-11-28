"use client";

import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function HomePage() {
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const { demoMode } = useReportStore();

  useEffect(() => {
    if (isPending) return;
    if (session?.user || demoMode) {
      router.replace("/report");
    } else {
      router.replace("/login");
    }
  }, [session, isPending, demoMode, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA]">
      <div className="animate-pulse text-[#4B5563] font-semibold">Loading ReportVoice...</div>
    </div>
  );
}
