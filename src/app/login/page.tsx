"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { signIn, signUp } from "@/lib/auth-client";
import { ArrowRight, Lock, Mail, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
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
        router.push("/report");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Authentication error.");
      setLoading(false);
    }
  };

  const handleGuestDemo = () => {
    router.push("/onboarding");
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <NavBar />

      <main className="flex-1 max-w-md mx-auto w-full px-4 py-12 flex flex-col justify-center">
        <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-xl">
          <div className="text-center mb-8">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
              {isRegister ? "Create Your Account" : "Welcome to ReportVoice"}
            </h1>
            <p className="text-sm text-slate-600 mt-2">
              {isRegister
                ? "Securely review and explain your pathology reports."
                : "Sign in with your email to view your lab reports."}
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 mb-6 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm font-semibold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ramesh Kumar"
                    className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-300 text-slate-900 text-base focus:ring-2 focus:ring-sky-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-300 text-slate-900 text-base focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-300 text-slate-900 text-base focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-extrabold text-base shadow-md transition-all active:scale-95"
            >
              {loading ? "Processing..." : isRegister ? "Create Account" : "Sign In"}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-slate-100 flex flex-col gap-3 text-center">
            <button
              onClick={() => setIsRegister(!isRegister)}
              className="text-sm font-bold text-sky-700 hover:text-sky-800"
            >
              {isRegister
                ? "Already have an account? Sign In"
                : "Need an account? Create one"}
            </button>

            <button
              onClick={handleGuestDemo}
              className="w-full py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm border border-slate-300 transition-all active:scale-95 flex items-center justify-center gap-1.5"
            >
              <span>Continue as Demo Guest</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
