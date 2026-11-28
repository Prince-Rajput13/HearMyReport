"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { signIn, signUp } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import { ArrowRight, HeartPulse, Lock, Mail, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const { setDemoMode } = useReportStore();
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password.length < 6) {
      setErrorMsg("Password must be at least 6 characters long.");
      return;
    }

    setLoading(true);

    try {
      if (isRegister) {
        const res = await signUp.email({
          email,
          password,
          name: name || "Patient",
        });

        if (res.error) {
          setErrorMsg(res.error.message || "Failed to create account.");
          setLoading(false);
          return;
        }

        // New users go to onboarding to configure their age bracket
        setDemoMode(false);
        router.push("/onboarding");
      } else {
        const res = await signIn.email({
          email,
          password,
        });

        if (res.error) {
          setErrorMsg(res.error.message || "Invalid credentials.");
          setLoading(false);
          return;
        }

        setDemoMode(false);
        // Returning users with age bucket go straight to report
        router.push("/report");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Authentication error.");
      setLoading(false);
    }
  };

  const handleContinueDemo = () => {
    setDemoMode(true);
    router.push("/onboarding");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111827]">
      <NavBar />

      <main className="flex-1 max-w-md mx-auto w-full px-4 py-12 flex flex-col justify-center">
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-[#E5E7EB] shadow-xl">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] mx-auto flex items-center justify-center mb-3.5 shadow-2xs">
              <HeartPulse className="w-6 h-6" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#111827] tracking-tight">
              {isRegister ? "Create Your Account" : "Sign in to ReportVoice"}
            </h1>
            <p className="text-sm text-[#4B5563] mt-2">
              {isRegister
                ? "Securely review and explain your pathology lab reports."
                : "Sign in with your email to view your lab reports."}
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 mb-6 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-sm font-semibold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#374151] mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-5 h-5 text-[#9CA3AF] absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ramesh Kumar"
                    className="w-full pl-11 pr-4 py-3 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] text-[#111827] text-base focus:ring-2 focus:ring-[#DC2626] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#374151] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-5 h-5 text-[#9CA3AF] absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full pl-11 pr-4 py-3 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] text-[#111827] text-base focus:ring-2 focus:ring-[#DC2626] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#374151]">
                  Password
                </label>
                <span className="text-[11px] text-[#6B7280]">Min 6 characters</span>
              </div>
              <div className="relative">
                <Lock className="w-5 h-5 text-[#9CA3AF] absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full pl-11 pr-4 py-3 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] text-[#111827] text-base focus:ring-2 focus:ring-[#DC2626] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-4 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 text-white font-extrabold text-base shadow-md transition-all active:scale-95 cursor-pointer"
            >
              {loading ? "Processing..." : isRegister ? "Create Account" : "Sign In"}
            </button>
          </form>

          {/* Toggle and Demo mode */}
          <div className="mt-6 pt-6 border-t border-[#E5E7EB] flex flex-col gap-3.5 text-center">
            <button
              type="button"
              onClick={() => setIsRegister(!isRegister)}
              className="text-sm font-bold text-[#DC2626] hover:text-[#B91C1C] cursor-pointer"
            >
              {isRegister
                ? "Already have an account? Sign In"
                : "Need an account? Create one"}
            </button>

            {/* Clearly Labeled "Continue in Demo Mode" Button */}
            <button
              type="button"
              onClick={handleContinueDemo}
              className="w-full py-3.5 rounded-2xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111827] font-extrabold text-sm border border-[#E5E7EB] transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
            >
              <span>Continue in Demo Mode</span>
              <ArrowRight className="w-4 h-4 text-[#DC2626]" />
            </button>

            <p className="text-[11px] text-[#6B7280] leading-tight">
              Demo mode loads bundled synthetic reports with zero keys or database needed.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
