import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "HearMyReport — Lab Report Explainer",
    template: "%s | HearMyReport",
  },
  description: "Voice-first medical lab report explainer web app for adults in India",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`h-full antialiased ${plusJakarta.variable}`}>
      <body className="min-h-full flex flex-col bg-cream text-ink font-sans text-[15px] leading-[1.6]">
        <div
          className="w-full h-[3px] bg-rose fixed top-0 left-0 z-50 pointer-events-none"
          aria-hidden="true"
        />
        <div className="flex-1 flex flex-col">{children}</div>
        <footer className="w-full py-4 px-4 text-center text-[13px] text-ink-muted border-t border-line/60 bg-cream">
          This app explains what your report says. It is not a doctor.
        </footer>
      </body>
    </html>
  );
}
