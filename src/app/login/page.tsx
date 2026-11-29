"use client";

import { NavBar } from "@/components/navbar/NavBar";
import { signIn, signUp } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import { ArrowRight, Lock, Mail, User } from "lucide-react";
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

        setDemoMode(false);
        window.location.href = "/onboarding";
      } else {
        const res = await signIn.email({
          email,
          password,
        });

        if (res.error) {
          const msg = res.error.message || "";
          if (msg.toLowerCase().includes("user not found") || msg.toLowerCase().includes("invalid")) {
            setErrorMsg(
              "No account found with this email. If this is your first time, please click 'Create account' to register."
            );
          } else {
            setErrorMsg(msg || "Invalid credentials.");
          }
          setLoading(false);
          return;
        }

        setDemoMode(false);
        window.location.href = "/report";
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Authentication error.");
      setLoading(false);
    }
  };

  const handleContinueDemo = () => {
    setDemoMode(true);
    router.push("/report");
  };

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink">
      <NavBar />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-16 flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 items-center w-full">
          {/* Left: Editorial promise & illustration */}
          <div className="space-y-6">
            <div className="space-y-3">
              <span className="inline-block px-3 py-1 rounded-control bg-rose-tint text-rose text-[13px] font-semibold border border-rose-line">
                Voice-first lab explainer
              </span>
              <h1 className="font-sans font-bold text-[30px] tracking-[-0.02em] text-ink leading-tight">
                Understand your lab report by listening
              </h1>
              <p className="text-[16px] text-ink-muted leading-relaxed">
                HearMyReport turns dense multi-page pathology reports into a calm, spoken medical briefing with every number verified against the original printed page.
              </p>
            </div>

            {/* SVG Report to Soundwave graphic */}
            <div className="p-6 bg-paper rounded-panel border border-line">
              <svg
                viewBox="0 0 380 130"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-full h-auto"
                aria-hidden="true"
              >
                {/* Lab report sheet */}
                <rect x="20" y="20" width="75" height="90" rx="6" fill="#FFFBF5" stroke="#E8DCCD" strokeWidth="2" />
                <line x1="32" y1="36" x2="65" y2="36" stroke="#2B1E26" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="32" y1="48" x2="80" y2="48" stroke="#6B5A62" strokeWidth="1.5" strokeLinecap="round" />
                <line x1="32" y1="58" x2="72" y2="58" stroke="#6B5A62" strokeWidth="1.5" strokeLinecap="round" />
                <line x1="32" y1="68" x2="78" y2="68" stroke="#6B5A62" strokeWidth="1.5" strokeLinecap="round" />
                <line x1="32" y1="80" x2="58" y2="80" stroke="#B8304E" strokeWidth="2" strokeLinecap="round" />
                <rect x="68" y="76" width="16" height="8" rx="3" fill="#F8E3E7" stroke="#B8304E" strokeWidth="1" />

                {/* Transition flow */}
                <path d="M110 65 L145 65" stroke="#1F6F6A" strokeWidth="2" strokeDasharray="4 3" strokeLinecap="round" />
                <circle cx="155" cy="65" r="4" fill="#1F6F6A" />

                {/* Soundwave bars */}
                <g fill="#1F6F6A">
                  <rect x="175" y="55" width="4" height="20" rx="2" />
                  <rect x="187" y="45" width="4" height="40" rx="2" />
                  <rect x="199" y="35" width="4" height="60" rx="2" fill="#B8304E" />
                  <rect x="211" y="48" width="4" height="34" rx="2" />
                  <rect x="223" y="38" width="4" height="54" rx="2" fill="#B8304E" />
                  <rect x="235" y="52" width="4" height="26" rx="2" />
                  <rect x="247" y="40" width="4" height="50" rx="2" />
                  <rect x="259" y="56" width="4" height="18" rx="2" />
                  <rect x="271" y="46" width="4" height="38" rx="2" />
                  <rect x="283" y="58" width="4" height="14" rx="2" />
                  <rect x="295" y="50" width="4" height="30" rx="2" />
                  <rect x="307" y="60" width="4" height="10" rx="2" />
                </g>

                {/* Patient ear indicator */}
                <circle cx="340" cy="65" r="16" fill="#E1EFED" stroke="#1F6F6A" strokeWidth="1.5" />
                <path d="M336 58 C342 58, 345 61, 345 65 C345 69, 341 71, 341 74" stroke="#1F6F6A" strokeWidth="2" strokeLinecap="round" fill="none" />
                <circle cx="341" cy="77" r="1" fill="#1F6F6A" />
              </svg>
              <div className="flex items-center justify-between text-xs text-ink-muted pt-2 border-t border-line mt-2">
                <span>Direct PDF extraction</span>
                <span>Deterministic rules</span>
                <span>Self-hosted speech</span>
              </div>
            </div>
          </div>

          {/* Right: Auth Card */}
          <div className="bg-paper rounded-panel p-6 sm:p-8 border border-line">
            {/* Segmented Auth Mode Switch */}
            <div className="grid grid-cols-2 p-1 bg-cream rounded-control border border-line mb-6">
              <button
                type="button"
                onClick={() => {
                  setIsRegister(false);
                  setErrorMsg(null);
                }}
                className={`py-2 text-xs font-bold rounded-control transition-colors cursor-pointer ${
                  !isRegister
                    ? "bg-paper text-ink border border-line"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRegister(true);
                  setErrorMsg(null);
                }}
                className={`py-2 text-xs font-bold rounded-control transition-colors cursor-pointer ${
                  isRegister
                    ? "bg-paper text-ink border border-line"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Create account
              </button>
            </div>

            <div className="mb-6">
              <h2 className="font-sans text-[20px] font-semibold tracking-[-0.01em] text-ink">
                {isRegister ? "Create an account" : "Sign in to your account"}
              </h2>
              <p className="text-[15px] text-ink-muted mt-1">
                {isRegister
                  ? "First time? Enter your email and choose a password (min 6 characters) to register."
                  : "Sign in with your email to access your reports, voice briefings, and question history."}
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3 mb-5 rounded-control bg-rose-tint border border-rose text-rose text-sm font-medium space-y-2"
              >
                <p>{errorMsg}</p>
                {!isRegister && errorMsg.includes("Create account") && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsRegister(true);
                      setErrorMsg(null);
                    }}
                    className="text-xs font-bold text-rose underline hover:text-rose-ink block cursor-pointer"
                  >
                    Click here to create account with this email →
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {isRegister && (
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">
                    Your name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-ink-muted absolute left-3 top-3" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Ramesh Kumar"
                      className="w-full pl-9 pr-3 py-2.5 rounded-control border border-line bg-cream text-ink text-sm focus:outline-teal focus:bg-paper"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-ink mb-1">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-ink-muted absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-control border border-line bg-cream text-ink text-sm focus:outline-teal focus:bg-paper"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-muted absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full pl-9 pr-3 py-2.5 rounded-control border border-line bg-cream text-ink text-sm focus:outline-teal focus:bg-paper"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-3 h-10 rounded-control bg-rose hover:brightness-92 disabled:opacity-50 text-cream font-semibold text-[15px] transition-all duration-150 cursor-pointer"
              >
                {loading ? "Processing..." : isRegister ? "Create account" : "Sign in"}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-line flex flex-col gap-3 text-center">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setIsRegister(!isRegister);
                }}
                className="text-xs font-bold text-rose hover:underline hover:text-rose-ink cursor-pointer"
              >
                {isRegister
                  ? "Already have an account? Sign in"
                  : "Need an account? Create one"}
              </button>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleContinueDemo}
                  className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-rose transition-colors cursor-pointer"
                >
                  <span>Try the sample report</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
