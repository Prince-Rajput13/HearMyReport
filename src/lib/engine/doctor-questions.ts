import type { TestResult } from "@/types/domain";
import { inferClinicalPanel } from "./panel";

function cleanName(t: TestResult): string {
  return (t.canonicalName || t.name).replace(/\s*\([^)]*\)/g, "").trim();
}

/**
 * Deterministically derives 2-3 neutral, non-diagnostic doctor discussion prompts
 * from the report's critical and abnormal panels (PocketHealth Follow-Up style).
 */
export function buildDoctorQuestions(tests: TestResult[]): string[] {
  if (!tests || tests.length === 0) return [];

  const critical = tests.filter((t) => t.deviationLevel === "CRITICAL");
  const abnormal = tests.filter(
    (t) => (t.status === "HIGH" || t.status === "LOW") && t.deviationLevel !== "CRITICAL"
  );

  const questions: string[] = [];

  // 1. Critical follow-up first
  if (critical.length > 0) {
    const c = critical[0];
    const unit = c.unit ? ` ${c.unit}` : "";
    questions.push(
      `Ask your doctor urgently about your ${cleanName(c)} (${c.value}${unit}), which is flagged for immediate attention.`
    );
  }

  // 2. Group abnormal tests by clinical panel
  const byPanel = new Map<string, TestResult[]>();
  for (const t of abnormal) {
    const panel = t.panel || inferClinicalPanel(t.name, t.canonicalName);
    const list = byPanel.get(panel) || [];
    list.push(t);
    byPanel.set(panel, list);
  }

  const panelGroups = Array.from(byPanel.entries()).sort((a, b) => b[1].length - a[1].length);

  for (const [panel, items] of panelGroups) {
    if (questions.length >= 3) break;

    const formattedItems = items.slice(0, 2).map((t) => {
      const unit = t.unit ? ` ${t.unit}` : "";
      return `${cleanName(t)} (${t.value}${unit})`;
    });

    const directionSummary = items.every((t) => t.status === "LOW")
      ? "below range "
      : items.every((t) => t.status === "HIGH")
      ? "above range "
      : "";

    if (items.length === 1) {
      questions.push(
        `Ask your doctor about your ${directionSummary}${formattedItems[0]} and whether any follow-up check is needed.`
      );
    } else {
      questions.push(
        `Ask about your ${panel.toLowerCase()} results—specifically ${formattedItems.join(" and ")}${items.length > 2 ? ` (and ${items.length - 2} more)` : ""}.`
      );
    }
  }

  if (questions.length === 0) {
    questions.push(
      "Ask your doctor whether any routine repeat screening is recommended based on your health history."
    );
  }

  if (tests.some((t) => (t.status === "HIGH" || t.status === "LOW") && t.ageSensitive) && questions.length < 3) {
    questions.push(
      "Ask how your age and personal medical history factor into these reference intervals."
    );
  }

  return questions.slice(0, 3);
}
