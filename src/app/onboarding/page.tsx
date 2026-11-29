"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { NavBar } from "@/components/navbar/NavBar";
import { AssociateForm } from "@/components/associate/AssociateForm";
import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import { AgeBucket } from "@/types/domain";

const AGE_OPTIONS: Array<{ value: AgeBucket; label: string }> = [
  { value: "18-30", label: "18–30" },
  { value: "31-45", label: "31–45" },
  { value: "46-60", label: "46–60" },
  { value: "61-75", label: "61–75" },
  { value: "76+", label: "76+" },
];

export default function OnboardingPage() {
  const router = useRouter();
  const { data: session, isPending: authPending } = useSession();
  const { ageBucket, setAgeBucket, sessionId, demoMode } = useReportStore();

  const [step, setStep] = useState<1 | 2>(1);
  const [selectedAge, setSelectedAge] = useState<AgeBucket>(ageBucket || "31-45");

  // Step 2 Associate state (Toggle OFF by default)
  const [optInAssociate, setOptInAssociate] = useState(false);
  const [assocName, setAssocName] = useState("");
  const [assocEmail, setAssocEmail] = useState("");
  const [assocPhone, setAssocPhone] = useState("");
  const [shareValues, setShareValues] = useState(false);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Auth Guard: Require sign in OR active demo mode
  useEffect(() => {
    if (!authPending && !session?.user && !demoMode) {
      router.replace("/login");
    }
  }, [session, authPending, demoMode, router]);

  const handleStep1Continue = (e: React.FormEvent) => {
    e.preventDefault();
    setAgeBucket(selectedAge);
    setStep(2);
  };

  const handleFinalSubmit = async (skipAssociate = false) => {
    setErrorMsg(null);

    if (!skipAssociate && optInAssociate) {
      if (!assocName.trim()) {
        setErrorMsg("Please enter your associate's name.");
        return;
      }
      if (!assocEmail.trim() && !assocPhone.trim()) {
        setErrorMsg("Please enter at least an email or mobile phone for your associate.");
        return;
      }
      if (!consentConfirmed) {
        setErrorMsg("Authorization permission is required to save notification details.");
        return;
      }
    }

    setLoading(true);
    setAgeBucket(selectedAge);

    try {
      await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ageBucket: selectedAge,
          sessionId: sessionId || undefined,
          associate: !skipAssociate && optInAssociate
            ? {
                optedIn: true,
                name: assocName.trim(),
                email: assocEmail.trim(),
                phone: assocPhone.trim(),
                shareValues,
                consent: consentConfirmed,
              }
            : undefined,
        }),
      });

      router.push("/report");
    } catch {
      router.push("/report");
    }
  };

  if (authPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <div className="text-ink-muted font-medium">Loading HearMyReport...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink">
      <NavBar />

      <main className="flex-1 max-w-xl mx-auto w-full px-4 sm:px-6 py-12 flex flex-col justify-center">
        {step === 1 ? (
          /* Step 1: Which age group are you in? */
          <div className="bg-paper rounded-panel border border-line p-6 space-y-6">
            <div className="space-y-1.5">
              <span className="text-[13px] font-medium text-ink-muted">Step 1 of 2</span>
              <h1 className="font-sans font-bold text-[30px] tracking-[-0.02em] text-ink leading-tight">
                Which age group are you in?
              </h1>
              <p className="text-[16px] text-ink-muted leading-relaxed pt-1">
                Some reports list different ranges for different ages. This helps me pick the right one. I never store your exact age.
              </p>
            </div>

            {/* One row of five options with no descriptive captions */}
            <div className="grid grid-cols-5 gap-2 sm:gap-3 pt-2">
              {AGE_OPTIONS.map((opt) => {
                const isSelected = selectedAge === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSelectedAge(opt.value)}
                    className={`h-10 px-2 rounded-control text-center font-semibold text-[15px] font-num tabular-nums transition-all duration-150 border cursor-pointer ${
                      isSelected
                        ? "bg-rose-tint text-rose-ink border-rose"
                        : "bg-cream text-ink border-line hover:brightness-92"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-line flex justify-end">
              <button
                type="button"
                onClick={handleStep1Continue}
                className="h-10 px-6 rounded-control bg-rose hover:brightness-92 text-cream font-semibold text-[15px] transition-all duration-150 flex items-center gap-2 cursor-pointer"
              >
                <span>Continue</span>
                <ArrowRight className="w-[18px] h-[18px]" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        ) : (
          /* Step 2: Add someone to notify (optional) */
          <div className="space-y-6">
            <div className="space-y-1">
              <span className="text-[13px] font-medium text-ink-muted">Step 2 of 2</span>
              <h1 className="font-sans font-bold text-[30px] tracking-[-0.02em] text-ink leading-tight">
                Add someone to notify
              </h1>
              <p className="text-[16px] text-ink-muted">
                If a lab test is marked critical, we can notify a caregiver or family member.
              </p>
            </div>

            {errorMsg && (
              <div className="p-4 rounded-control bg-rose-tint border border-rose-line text-rose text-[15px] font-semibold">
                {errorMsg}
              </div>
            )}

            {/* Shared Associate Form */}
            <AssociateForm
              optIn={optInAssociate}
              setOptIn={setOptInAssociate}
              name={assocName}
              setName={setAssocName}
              email={assocEmail}
              setEmail={setAssocEmail}
              phone={assocPhone}
              setPhone={setAssocPhone}
              shareValues={shareValues}
              setShareValues={setShareValues}
              consent={consentConfirmed}
              setConsent={setConsentConfirmed}
            />

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => handleFinalSubmit(true)}
                disabled={loading}
                className="h-10 px-3 text-[15px] font-semibold text-ink-muted hover:text-rose underline cursor-pointer"
              >
                Skip for now
              </button>

              <button
                type="button"
                onClick={() => handleFinalSubmit(false)}
                disabled={loading}
                className="h-10 px-6 rounded-control bg-rose hover:brightness-92 disabled:opacity-50 text-cream font-semibold text-[15px] transition-all duration-150 flex items-center gap-2 cursor-pointer"
              >
                <span>{loading ? "Saving..." : "Save and view my report"}</span>
                <ArrowRight className="w-[18px] h-[18px]" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
