"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import { AgeBucket } from "@/types/domain";
import { Check, CheckCircle2, HeartHandshake, Shield, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const AGE_BUCKETS: Array<{ value: AgeBucket; label: string; desc: string }> = [
  { value: "18-30", label: "18 – 30 Years", desc: "Young adult baseline ranges" },
  { value: "31-45", label: "31 – 45 Years", desc: "Early to mid adult ranges" },
  { value: "46-60", label: "46 – 60 Years", desc: "Mid adult & metabolic ranges" },
  { value: "61-75", label: "61 – 75 Years", desc: "Senior physiological ranges" },
  { value: "76+", label: "76+ Years", desc: "Elderly customized ranges" },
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
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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
        }
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMsg(null);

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
      if (data.activeSessionRecomputed) {
        setSuccessMsg("Settings saved! Active report session statuses were recomputed immediately for your new age group.");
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
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA]">
        <div className="animate-pulse text-[#4B5563] font-semibold">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111827]">
      <NavBar />

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-8 sm:py-12 space-y-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#111827] tracking-tight">
            Account &amp; Clinical Settings
          </h1>
          <p className="text-sm text-[#4B5563] mt-1">
            Customize age intervals for clinical reference ranges and manage emergency close associates.
          </p>
        </div>

        {successMsg && (
          <div className="p-4 rounded-2xl bg-[#ECFDF5] border border-emerald-200 text-[#059669] font-semibold text-sm flex items-center gap-2 shadow-2xs">
            <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-8">
          {/* Age Bracket Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E5E7EB] shadow-sm space-y-4">
            <div>
              <h2 className="text-lg font-black text-[#111827] flex items-center gap-2">
                <User className="w-5 h-5 text-[#DC2626]" />
                <span>Reference Range Age Bracket</span>
              </h2>
              <p className="text-xs text-[#4B5563] mt-1">
                Changing your age bucket recomputes statuses across the active report session immediately without re-uploading.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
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
                    {isSelected && <Check className="w-5 h-5 text-[#DC2626] shrink-0" />}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Close Associate Settings Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E5E7EB] shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-[#111827] flex items-center gap-2">
                  <HeartHandshake className="w-5 h-5 text-[#DC2626]" />
                  <span>Close Associate Emergency Alerts</span>
                </h2>
                <p className="text-xs text-[#4B5563] mt-1">
                  Designate a family member or caregiver to receive urgent email, WhatsApp, and SMS alerts if a lab result is critical.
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
              <div className="p-5 rounded-2xl bg-[#FAFAFA] border border-[#E5E7EB] space-y-4 pt-4 animate-in fade-in duration-200">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#374151] mb-1">
                    Associate Full Name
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
                      Indian Mobile Phone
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

                <div className="pt-2 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-[#111827]">Include exact numeric test values in alerts</p>
                    <p className="text-[11px] text-[#6B7280]">
                      If turned off, alerts inform the associate that an urgent result occurred without disclosing numbers.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={shareValues}
                    onChange={(e) => setShareValues(e.target.checked)}
                    className="w-5 h-5 rounded text-[#DC2626] focus:ring-[#DC2626]"
                  />
                </div>

                <div className="pt-2 flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    id="settings-consent"
                    checked={consentConfirmed}
                    onChange={(e) => setConsentConfirmed(e.target.checked)}
                    className="w-5 h-5 mt-0.5 rounded text-[#DC2626] focus:ring-[#DC2626] shrink-0"
                  />
                  <label htmlFor="settings-consent" className="text-xs text-[#374151] font-semibold cursor-pointer">
                    I explicitly authorize ReportVoice to send urgent alerts to this contact if any of my tests are marked critical.
                  </label>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-4 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 text-white font-extrabold text-base shadow-md transition-all active:scale-95 cursor-pointer"
          >
            {saving ? "Saving Changes..." : "Save Settings"}
          </button>
        </form>

        {/* Data Privacy & Retention Policy Box */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E5E7EB] shadow-2xs space-y-3 text-[#4B5563] text-xs leading-relaxed">
          <div className="flex items-center gap-2 text-[#111827] font-extrabold text-sm">
            <Shield className="w-4 h-4 text-[#DC2626]" />
            <span>ReportVoice Privacy &amp; Data Security Lock</span>
          </div>
          <p>
            <strong>1. No PDF or Row Storage in Database:</strong> Uploaded lab report files and parsed table rows are strictly kept in transient memory for 60 minutes and are never written to disk or PostgreSQL storage.
          </p>
          <p>
            <strong>2. De-identified LLM Context:</strong> When generating general explanations, ReportVoice strips all patient names, dates, barcodes, hospital names, and raw lab values. Only the test name, status, and broad age bucket are referenced.
          </p>
          <p>
            <strong>3. Medical Disclaimer:</strong> ReportVoice explains what your printed pathology report states. It does not provide medical diagnoses, clinical evaluations, or treatment advice. Always discuss all lab results directly with your qualified doctor.
          </p>
        </div>
      </main>
    </div>
  );
}
