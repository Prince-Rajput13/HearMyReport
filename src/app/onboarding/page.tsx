"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import { AgeBucket } from "@/types/domain";
import { ArrowRight, CheckCircle, HeartHandshake, Shield, UserCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const AGE_BUCKETS: Array<{ value: AgeBucket; label: string; desc: string }> = [
  { value: "18-30", label: "18 – 30 Years", desc: "Young adult baseline ranges" },
  { value: "31-45", label: "31 – 45 Years", desc: "Early to mid adult ranges" },
  { value: "46-60", label: "46 – 60 Years", desc: "Mid adult & metabolic ranges" },
  { value: "61-75", label: "61 – 75 Years", desc: "Senior physiological ranges" },
  { value: "76+", label: "76+ Years", desc: "Elderly customized ranges" },
];

export default function OnboardingPage() {
  const router = useRouter();
  const { data: session, isPending: authPending } = useSession();
  const { ageBucket, setAgeBucket, sessionId, demoMode } = useReportStore();

  const [selectedAge, setSelectedAge] = useState<AgeBucket>(ageBucket || "31-45");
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (optInAssociate) {
      if (!assocName.trim()) {
        setErrorMsg("Please enter your associate's name.");
        return;
      }
      if (!assocEmail.trim() && !assocPhone.trim()) {
        setErrorMsg("Please enter at least an email or mobile phone for your associate.");
        return;
      }
      if (!consentConfirmed) {
        setErrorMsg("Please check the permission box to authorize urgent notifications.");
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
          associate: optInAssociate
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
    } catch (err) {
      // Proceed even if server offline
      router.push("/report");
    }
  };

  if (authPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA]">
        <div className="animate-pulse text-[#4B5563] font-semibold">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111827]">
      <NavBar />

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-8 sm:py-12">
        <div className="bg-white rounded-3xl p-6 sm:p-10 border border-[#E5E7EB] shadow-xl">
          <div className="text-center mb-8">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] mx-auto flex items-center justify-center mb-3 shadow-2xs">
              <UserCheck className="w-6 h-6" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#111827] tracking-tight">
              Personalize Your Lab Interpretation
            </h1>
            <p className="text-sm text-[#4B5563] mt-2">
              Select your age group to ground clinical reference intervals accurately. Exact birth dates are never stored.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 mb-6 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-sm font-semibold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Step 1: Age Bucket Selection */}
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-[#374151] mb-3">
                Select Your Age Group
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {AGE_BUCKETS.map((bucket) => {
                  const isSelected = selectedAge === bucket.value;
                  return (
                    <div
                      key={bucket.value}
                      onClick={() => setSelectedAge(bucket.value)}
                      className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between ${
                        isSelected
                          ? "border-[#DC2626] bg-[#FEF2F2] shadow-xs"
                          : "border-[#E5E7EB] hover:border-[#D1D5DB] bg-white"
                      }`}
                    >
                      <div>
                        <p className="font-extrabold text-base text-[#111827]">{bucket.label}</p>
                        <p className="text-xs text-[#6B7280] mt-0.5">{bucket.desc}</p>
                      </div>
                      {isSelected && <CheckCircle className="w-5 h-5 text-[#DC2626] shrink-0" />}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Optional Close Associate Opt-in */}
            <div className="pt-6 border-t border-[#E5E7EB]">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <h3 className="font-extrabold text-base text-[#111827] flex items-center gap-2">
                    <HeartHandshake className="w-5 h-5 text-[#DC2626]" />
                    <span>Close Associate Alert (Optional)</span>
                  </h3>
                  <p className="text-xs text-[#4B5563] mt-1">
                    Designate a trusted family member or caregiver to be notified immediately if a lab result is flagged as critical.
                  </p>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                  <input
                    type="checkbox"
                    checked={optInAssociate}
                    onChange={(e) => setOptInAssociate(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-[#D1D5DB] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#D1D5DB] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#DC2626]"></div>
                </label>
              </div>

              {optInAssociate && (
                <div className="p-5 rounded-2xl bg-[#FAFAFA] border border-[#E5E7EB] space-y-4 animate-in fade-in duration-200">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#374151] mb-1">
                      Associate Name *
                    </label>
                    <input
                      type="text"
                      value={assocName}
                      onChange={(e) => setAssocName(e.target.value)}
                      placeholder="e.g. Priya Sharma"
                      className="w-full px-4 py-2.5 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] text-sm focus:ring-2 focus:ring-[#DC2626] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#374151] mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={assocEmail}
                        onChange={(e) => setAssocEmail(e.target.value)}
                        placeholder="associate@example.com"
                        className="w-full px-4 py-2.5 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] text-sm focus:ring-2 focus:ring-[#DC2626] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#374151] mb-1">
                        Indian Mobile Phone (WhatsApp / SMS)
                      </label>
                      <input
                        type="tel"
                        value={assocPhone}
                        onChange={(e) => setAssocPhone(e.target.value)}
                        placeholder="9876543210"
                        className="w-full px-4 py-2.5 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] text-sm focus:ring-2 focus:ring-[#DC2626] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Privacy Toggle: Share numeric values */}
                  <div className="pt-2 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-[#111827]">Share numeric lab values in alerts</p>
                      <p className="text-[11px] text-[#6B7280]">
                        When off, alerts only indicate that a test is critical without revealing numbers.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={shareValues}
                      onChange={(e) => setShareValues(e.target.checked)}
                      className="w-5 h-5 rounded text-[#DC2626] focus:ring-[#DC2626]"
                    />
                  </div>

                  {/* Mandatory Explicit Consent Checkbox */}
                  <div className="pt-2 flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      id="consent"
                      checked={consentConfirmed}
                      onChange={(e) => setConsentConfirmed(e.target.checked)}
                      className="w-5 h-5 mt-0.5 rounded text-[#DC2626] focus:ring-[#DC2626] shrink-0"
                    />
                    <label htmlFor="consent" className="text-xs text-[#374151] font-semibold cursor-pointer">
                      I explicitly authorize ReportVoice to send urgent notification alerts to this contact if any of my lab tests are marked critical.
                    </label>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 text-white font-extrabold text-lg shadow-md transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
            >
              <span>Continue to Report Explainer</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
