"use client";

import { signOut, useSession } from "@/lib/auth-client";
import { sharedAudioController } from "@/lib/voice/audio-controller";
import { useReportStore } from "@/store/useReportStore";
import { LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";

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
    { href: "/report", label: "Briefing" },
    { href: "/summary", label: "Summary" },
    { href: "/history", label: "History" },
    { href: "/settings", label: "Settings" },
  ];

  const handleSignOut = async () => {
    sharedAudioController.stopAll();
    try {
      await signOut();
    } catch {}
    setDemoMode(false);
    resetAll();
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("reportvoice-client-store");
      } catch {}
    }
    router.push("/login");
  };

  const isUserLoggedIn = Boolean(session?.user);
  const showSignOut = isUserLoggedIn || demoMode;
  const isDemoActive = demoMode || (healthStatus && !healthStatus.geminiConfigured);

  return (
    <header className="w-full bg-cream border-b border-line sticky top-0 z-40">
      <div className="max-w-[1060px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Brand: wordmark "HearMyReport" with a small SVG waveform glyph */}
        <Link href="/report" className="flex items-center gap-2 group focus-visible:outline-teal">
          <svg
            className="w-5 h-5 text-rose shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 12h2" />
            <path d="M6 8v8" />
            <path d="M10 4v16" />
            <path d="M14 7v10" />
            <path d="M18 10v4" />
            <path d="M22 12h-2" />
          </svg>
          <div className="flex items-center gap-2">
            <span className="font-serif font-bold text-xl text-ink">
              HearMyReport
            </span>
            {isDemoActive && (
              <span
                title="Speech uses browser synthesized voice."
                className="text-xs font-medium px-2 py-0.5 rounded-control bg-paper text-ink-muted border border-line"
              >
                Demo mode
              </span>
            )}
          </div>
        </Link>

        {/* Navigation items */}
        <div className="flex items-center gap-6 sm:gap-8">
          <nav aria-label="Main Navigation" className="flex items-center gap-1 sm:gap-6">
            {navLinks.map((link) => {
              const isActive =
                pathname === link.href ||
                (link.href !== "/report" && pathname.startsWith(link.href));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`py-2 text-base font-medium transition-colors focus-visible:outline-teal ${
                    isActive
                      ? "text-ink border-b-2 border-teal font-semibold"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {showSignOut && (
            <button
              type="button"
              onClick={handleSignOut}
              className="text-sm font-medium text-ink-muted hover:text-ink flex items-center gap-1.5 py-1.5 px-3 rounded-control border border-line bg-paper hover:bg-cream transition-colors focus-visible:outline-teal cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
