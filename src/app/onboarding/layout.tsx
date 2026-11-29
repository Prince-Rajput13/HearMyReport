import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Account setup",
};

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
