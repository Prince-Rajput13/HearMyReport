"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { useReportStore } from "@/store/useReportStore";
import { AgeBucket } from "@/types/domain";
import { Check, CheckCircle2, HeartHandshake, Shield, Sparkles, User } from "lucide-react";
import { useEffect, useState } from "react";

const AGE_BUCKETS: Array<{ value: AgeBucket; label: string; desc: string }> = [
  { value: "18-30", label: "18 – 30 Years", desc: "Young adult baseline ranges" },
  { value: "31-45", label: "31 – 45 Years", desc: "Early to mid adult ranges" },
  { value: "46-60", label: "46 – 60 Years", desc: "Mid adult & metabolic ranges" },
  { value: "61-75", label: "61 – 75 Years", desc: "Senior physiological ranges" },
  { value: "76+", label: "76+ Years", desc: "Elderly customized ranges" },
];

export default function SettingsPage() {
  const { ageBucket, setAgeBucket, sessionId } = useReportStore();

  const [selectedAge, setSelectedAge] = useState<AgeBucket>(ageBucket);
  const [optInAssociate, setOptInAssociate] = useState(false);
  const [assocName, setAssocName] = useState("");
  const [assocEmail, setAssocEmail] = useState("");
  const [assocPhone, setAssocPhone] = useState("");
  const [shareValues, setShareValues] = useState(false);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <NavBar />

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-8 sm:py-12 space-y-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
            Account &amp; Clinical Settings
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Customize age intervals for clinical reference ranges and manage emergency close associates.
          </p>
        </div>

        {successMsg && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-semibold text-sm flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-8">
          {/* Age Bracket Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-4">
            <div>
              <h2 className="text-lg font-black text-slate-950 flex items-center gap-2">
                <User className="w-5 h-5 text-sky-600" />
                <span>Reference Range Age Bracket</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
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
                        ? "border-sky-600 bg-sky-50 shadow-sm"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div>
                      <p className="font-extrabold text-base text-slate-900">{bucket.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{bucket.desc}</p>
                    </div>
                    {isSelected && <Check className="w-5 h-5 text-sky-600 shrink-0" />}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Close Associate Settings Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-slate-950 flex items-center gap-2">
                  <HeartHandshake className="w-5 h-5 text-sky-600" />
                  <span>Close Associate Emergency Alerts</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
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
                <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-sky-600"></div>
              </label>
            </div>

            {optInAssociate && (
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 pt-4 animate-in fade-in duration-200">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Associate Full Name
                  </label>
                  <input
                    type="text"
                    value={assocName}
                    onChange={(e) => setAssocName(e.target.value)}
                    placeholder="e.g. Priya Sharma"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={assocEmail}
                      onChange={(e) => setAssocEmail(e.target.value)}
                      placeholder="associate@example.com"
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Indian Mobile Phone
                    </label>
                    <input
                      type="tel"
                      value={assocPhone}
                      onChange={(e) => setAssocPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Include exact numeric test values in alerts</p>
                    <p className="text-[11px] text-slate-500">
                      If turned off, alerts inform the associate that an urgent result occurred without disclosing numbers.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={shareValues}
                    onChange={(e) => setShareValues(e.target.checked)}
                    className="w-5 h-5 rounded text-sky-600 focus:ring-sky-500"
                  />
                </div>

                <div className="pt-2 flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    id="settings-consent"
                    checked={consentConfirmed}
                    onChange={(e) => setConsentConfirmed(e.target.checked)}
                    className="w-5 h-5 mt-0.5 rounded text-sky-600 focus:ring-sky-500 shrink-0"
                  />
                  <label htmlFor="settings-consent" className="text-xs text-slate-700 font-semibold cursor-pointer">
                    I explicitly authorize ReportVoice to send urgent alerts to this contact if any of my tests are marked critical.
                  </label>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-4 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-extrabold text-base shadow-lg transition-all active:scale-95"
          >
            {saving ? "Saving Changes..." : "Save Settings"}
          </button>
        </form>

        {/* Data Privacy & Retention Policy Box */}
        <div className="bg-slate-100 rounded-3xl p-6 sm:p-8 border border-slate-200 space-y-3 text-slate-700 text-xs leading-relaxed">
          <div className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
            <Shield className="w-4 h-4 text-sky-700" />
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
