import type { Metadata } from "next";
import { Atkinson_Hyperlegible, Literata } from "next/font/google";
import "./globals.css";

const atkinson = Atkinson_Hyperlegible({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-atkinson",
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
      className={`h-full antialiased ${atkinson.variable} ${literata.variable}`}
    >
      <body className="min-h-full flex flex-col bg-cream text-ink font-sans text-[18px] leading-[1.65]">
        <div className="flex-1 flex flex-col">
          {children}
        </div>
        <footer className="w-full py-5 px-4 text-center text-xs text-ink-muted border-t border-line/60 bg-cream">
          HearMyReport explains what your report says. It is not a doctor and does not give medical advice.
        </footer>
      </body>
    </html>
  );
}
