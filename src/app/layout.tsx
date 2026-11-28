import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReportVoice — Lab Report Explainer",
  description: "Voice-first medical lab report explainer web app for adults in India",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#FAFAFA] text-[#111827] font-sans">
        {children}
      </body>
    </html>
  );
}
