"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Clock, FileText, Settings, ShieldCheck, User } from "lucide-react";
import { useEffect, useState } from "react";

export function NavBar() {
  const pathname = usePathname();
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
    { href: "/report", label: "Report Explainer", icon: FileText },
    { href: "/history", label: "History", icon: Clock },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <header className="w-full bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
      {/* Keyless / Demo Mode Notice Banner if GEMINI_API_KEY missing */}
      {healthStatus && !healthStatus.geminiConfigured && (
        <div className="w-full bg-amber-500 text-slate-950 px-4 py-1.5 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-center">
          <span className="text-base leading-none">ℹ️</span>
          <span>Gemini API key not set — running in text/demo mode with 100% deterministic rules &amp; trace drawer.</span>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-sky-600 flex items-center justify-center text-white font-extrabold shadow-sm group-hover:bg-sky-700 transition-colors">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-xl text-slate-900 tracking-tight">ReportVoice</span>
              <span className="hidden sm:inline-block text-[10px] uppercase font-bold tracking-wider bg-sky-100 text-sky-800 px-2 py-0.5 rounded-md">
                India Voice
              </span>
            </div>
            <p className="text-[11px] text-slate-500 hidden md:block">Voice-First Lab Report Explainer</p>
          </div>
        </Link>

        {/* Links */}
        <nav className="flex items-center gap-1 sm:gap-2">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive = pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-bold transition-colors ${
                  isActive
                    ? "bg-sky-50 text-sky-700 font-extrabold"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden sm:inline">{link.label}</span>
              </Link>
            );
          })}

          <Link
            href="/login"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 ml-1"
          >
            <User className="w-4 h-4" />
            <span className="hidden sm:inline">Account</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
