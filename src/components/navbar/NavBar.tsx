"use client";

import { signOut, useSession } from "@/lib/auth-client";
import { useReportStore } from "@/store/useReportStore";
import {
  Clock,
  FileText,
  HeartPulse,
  LogOut,
  MessageSquare,
  Settings,
  User,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const { demoMode, setDemoMode, resetAll } = useReportStore();
  const [healthStatus, setHealthStatus] = useState<{
    geminiConfigured: boolean;
    demoModeReady: boolean;
  } | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => setHealthStatus(data))
      .catch(() => {});
  }, []);

  const navLinks = [
    { href: "/report", label: "Briefing", icon: FileText },
    { href: "/qa", label: "Ask Q&A", icon: MessageSquare },
    { href: "/history", label: "History", icon: Clock },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (e) {}
    setDemoMode(false);
    resetAll();
    router.push("/login");
  };

  const isUserLoggedIn = Boolean(session?.user);
  const showSignOut = isUserLoggedIn || demoMode;

  return (
    <header className="w-full bg-white border-b border-[#E5E7EB] sticky top-0 z-40 shadow-xs">
      {/* Keyless / Demo Mode Notice Banner if GEMINI_API_KEY missing */}
      {healthStatus && !healthStatus.geminiConfigured && (
        <div className="w-full bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-1.5 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-center">
          <span className="text-sm">ℹ️</span>
          <span>
            Gemini API key not configured — running in demo mode with deterministic clinical rules &amp; offline speech.
          </span>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        {/* Brand */}
        <Link href="/report" className="flex items-center gap-2.5 group">
          <div className="w-9 h-9 rounded-xl bg-[#DC2626] flex items-center justify-center text-white shadow-xs group-hover:bg-[#B91C1C] transition-colors">
            <HeartPulse className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-xl text-[#111827] tracking-tight">ReportVoice</span>
              <span className="hidden sm:inline-block text-[10px] uppercase font-bold tracking-wider bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] px-2 py-0.5 rounded-md">
                India Voice
              </span>
            </div>
            <p className="text-[11px] text-[#4B5563] hidden md:block">Voice-First Lab Report Explainer</p>
          </div>
        </Link>

        {/* Links */}
        <nav className="flex items-center gap-1 sm:gap-2">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive = pathname === link.href || (link.href !== "/report" && pathname.startsWith(link.href));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-bold transition-all ${
                  isActive
                    ? "bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]"
                    : "text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6]"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden sm:inline">{link.label}</span>
              </Link>
            );
          })}

          {showSignOut ? (
            <button
              onClick={handleSignOut}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-bold text-[#4B5563] hover:text-[#DC2626] hover:bg-[#FEF2F2] ml-1 transition-colors cursor-pointer"
              title={demoMode && !isUserLoggedIn ? "Exit Demo Mode" : "Sign Out"}
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">
                {demoMode && !isUserLoggedIn ? "Exit Demo" : "Sign Out"}
              </span>
            </button>
          ) : (
            <Link
              href="/login"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-bold text-[#4B5563] hover:text-[#DC2626] hover:bg-[#FEF2F2] ml-1 transition-colors"
            >
              <User className="w-4 h-4" />
              <span className="hidden sm:inline">Sign In</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
