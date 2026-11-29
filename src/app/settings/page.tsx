"use client";

import { AssociateForm } from "@/components/associate/AssociateForm";
import { NavBar } from "@/components/navbar/NavBar";
import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import { AgeBucket } from "@/types/domain";
import { Check, CheckCircle2, Shield, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const AGE_BUCKETS: Array<{ value: AgeBucket; label: string; desc: string }> = [
  { value: "18-30", label: "18 – 30 years", desc: "Young adult baseline ranges" },
  { value: "31-45", label: "31 – 45 years", desc: "Early to mid adult ranges" },
  { value: "46-60", label: "46 – 60 years", desc: "Mid adult & metabolic ranges" },
  { value: "61-75", label: "61 – 75 years", desc: "Senior physiological ranges" },
  { value: "76+", label: "76+ years", desc: "Elderly customized ranges" },
];

export default function SettingsPage() {
  const router = useRouter();
  const { data: session, isPending: authPending } = useSession();
  const { ageBucket, setAgeBucket, sessionId, demoMode } = useReportStore();

  const [selectedAge, setSelectedAge] = useState<AgeBucket>(ageBucket);
  const [optInAssociate, setOptInAssociate] = useState(false);
  const [assocName, setAssocName] = useState("");
  const [assocEmail, setAssocEmail] = useState("");
  const [assocPhone, setAssocPhone] = useState("");
  const [shareValues, setShareValues] = useState(false);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [assocVerifiedAt, setAssocVerifiedAt] = useState<string | null>(null);
  const [assocUnsubscribedAt, setAssocUnsubscribedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Auth Guard: Require sign in OR active demo mode
  useEffect(() => {
    if (!authPending && !session?.user && !demoMode) {
      router.replace("/login");
    }
  }, [session, authPending, demoMode, router]);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data.ageBucket) setSelectedAge(data.ageBucket);
        if (data.associate) {
          setOptInAssociate(data.associate.optedIn);
          setAssocName(data.associate.name || "");
          setAssocEmail(data.associate.email || "");
          setAssocPhone(data.associate.phone || "");
          setShareValues(data.associate.shareValues ?? false);
          setConsentConfirmed(Boolean(data.associate.consentConfirmedAt));
          setAssocVerifiedAt(data.associate.verifiedAt || null);
          setAssocUnsubscribedAt(data.associate.unsubscribedAt || null);
        }
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    setAgeBucket(selectedAge);

    try {
      const res = await fetch("/api/settings", {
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

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to save settings.");
      } else if (data.activeSessionRecomputed) {
        setSuccessMsg("Settings saved. Active report statuses were recomputed immediately for your age group.");
      } else {
        setSuccessMsg("Settings saved successfully.");
      }
    } catch (e) {
      setSuccessMsg("Settings saved locally.");
    }
    setSaving(false);
  };

  if (authPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <div className="text-ink-muted text-sm">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink">
      <NavBar />

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        <div>
          <h1 className="font-sans font-bold text-[30px] tracking-[-0.02em] text-ink leading-tight">
            Account and clinical settings
          </h1>
          <p className="text-[13px] text-ink-muted mt-1">
            Choose your age interval for clinical reference ranges and manage emergency close associates.
          </p>
        </div>

        {successMsg && (
          <div className="p-4 rounded-panel bg-teal-tint border border-teal text-teal font-medium text-[15px] flex items-center gap-2">
            <CheckCircle2 className="w-[18px] h-[18px] text-teal shrink-0" strokeWidth={1.5} />
            <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-panel bg-rose-tint border border-rose-line text-rose font-medium text-[15px] flex items-center gap-2">
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-6">
          {/* Age Bracket Card */}
          <div className="bg-paper rounded-panel p-6 border border-line space-y-4">
            <div>
              <h2 className="font-sans text-[20px] font-semibold tracking-[-0.01em] text-ink flex items-center gap-2">
                <User className="w-[18px] h-[18px] text-rose" strokeWidth={1.5} />
                <span>Reference range age bracket</span>
              </h2>
              <p className="text-[13px] text-ink-muted mt-1">
                Changing your age bucket recomputes statuses across the active report session immediately without re-uploading.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {AGE_BUCKETS.map((bucket) => {
                const isSelected = selectedAge === bucket.value;
                return (
                  <div
                    key={bucket.value}
                    onClick={() => setSelectedAge(bucket.value)}
                    className={`p-4 rounded-control border transition-colors cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? "border-teal bg-teal-tint"
                        : "border-line hover:border-ink-muted bg-paper"
                    }`}
                  >
                    <div>
                      <p className="font-bold text-sm text-ink">{bucket.label}</p>
                      <p className="text-xs text-ink-muted mt-0.5">{bucket.desc}</p>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-teal shrink-0" />}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Close Associate Shared Component */}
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
            verifiedAt={assocVerifiedAt}
            unsubscribedAt={assocUnsubscribedAt}
            showVerificationStatus={true}
          />

          <button
            type="submit"
            disabled={saving}
            className="w-full h-10 rounded-control bg-rose hover:brightness-92 disabled:opacity-50 text-cream font-semibold text-[15px] transition-all duration-150 cursor-pointer"
          >
            {saving ? "Saving changes..." : "Save settings"}
          </button>
        </form>

        {/* Data Privacy & Retention Policy Box */}
        <div className="bg-paper rounded-panel p-6 border border-line space-y-3 text-ink-muted text-xs leading-relaxed">
          <div className="flex items-center gap-2 text-ink font-bold text-sm">
            <Shield className="w-4 h-4 text-teal" />
            <span>HearMyReport privacy and safety policy</span>
          </div>
          <p>
            <strong className="text-ink">1. Private PDF & report persistence:</strong> Uploaded lab report PDFs and their structured findings are stored securely and privately under your own account so you can revisit, replay, and download them at any time. You can delete individual reports or your entire history at any time.
          </p>
          <p>
            <strong className="text-ink">2. De-identified LLM context:</strong> When generating general explanations, HearMyReport strips all patient names, dates, barcodes, hospital names, and raw lab values. Only the test name, status, and broad age bucket are referenced.
          </p>
          <p>
            <strong className="text-ink">3. Medical disclaimer:</strong> HearMyReport explains what your printed pathology report states. It does not provide medical diagnoses, clinical evaluations, or treatment advice. Always discuss all lab results directly with your qualified doctor.
          </p>
        </div>
      </main>
    </div>
  );
}
