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
  const { demoMode, resetAll } = useReportStore();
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
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand: wordmark "HearMyReport" (24px Instrument Serif 400 in rose-ink) with waveform glyph in rose */}
        <Link href="/report" className="flex items-center gap-2 group shrink-0">
          <svg
            className="w-[18px] h-[18px] text-rose shrink-0"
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
            <span className="font-sans font-bold text-[20px] tracking-[-0.02em] leading-none text-ink">
              HearMyReport
            </span>
            {isDemoActive && (
              <span
                title="Speech uses browser synthesized voice when no speech key is connected."
                className="text-[13px] font-medium px-2 py-0.5 rounded-control bg-paper text-ink-muted border border-line"
              >
                Demo mode
              </span>
            )}
          </div>
        </Link>

        {/* Navigation items */}
        <div className="flex items-center gap-6 sm:gap-8">
          <nav aria-label="Main Navigation" className="flex items-center gap-4 sm:gap-6">
            {navLinks.map((link) => {
              const isActive =
                pathname === link.href ||
                (link.href !== "/report" && pathname.startsWith(link.href));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`py-2 text-[15px] transition-colors duration-150 ${
                    isActive
                      ? "text-rose-ink border-b-2 border-rose font-semibold"
                      : "text-ink-muted hover:text-rose-ink font-medium"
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
              className="h-10 px-3 text-[15px] font-semibold text-rose hover:bg-rose-tint flex items-center gap-1.5 rounded-control border border-rose-line bg-paper transition-all duration-150 cursor-pointer"
            >
              <LogOut className="w-[18px] h-[18px]" strokeWidth={1.5} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
