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
        {children}
      </body>
    </html>
  );
}
