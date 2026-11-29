import type { Metadata } from "next";
import { Source_Sans_3, Literata } from "next/font/google";
import "./globals.css";

const sourceSans = Source_Sans_3({
  weight: ["400", "600", "700"],
  subsets: ["latin"],
  variable: "--font-source-sans",
  display: "swap",
});

const literata = Literata({
  weight: ["400", "600", "700"],
  subsets: ["latin"],
  variable: "--font-literata",
  display: "swap",
});

export const metadata: Metadata = {
  title: "HearMyReport — Lab Report Explainer",
  description: "Voice-first medical lab report explainer web app for adults in India",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`h-full antialiased ${sourceSans.variable} ${literata.variable}`}
    >
      <body className="min-h-full flex flex-col bg-cream text-ink font-sans text-[18px] leading-[1.65]">
        <div className="flex-1 flex flex-col">
          {children}
        </div>
        <footer className="w-full py-4 px-4 text-center text-[14px] text-ink-muted border-t border-line/60 bg-cream">
          This app explains what your report says. It is not a doctor.
        </footer>
      </body>
    </html>
  );
}
