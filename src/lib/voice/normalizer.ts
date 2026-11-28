/**
 * Minimal, proven TTS text normalizer.
 * Only normalizes clinical tokens, lab units, and numeric intervals for crisp speech synthesis.
 */
export function normalizeForSpeech(text: string): string {
  let res = text;

  // 1. Clinical Acronyms
  res = res.replace(/\bHbA1c\b/gi, "H b A 1 c");
  res = res.replace(/\bhs-CRP\b/gi, "high sensitivity C R P");
  res = res.replace(/\bCRP\b/g, "C R P");
  res = res.replace(/\bSGPT\b/g, "S G P T");
  res = res.replace(/\bSGOT\b/g, "S G O T");
  res = res.replace(/\beGFR\b/g, "e G F R");
  res = res.replace(/\bALP\b/g, "A L P");
  res = res.replace(/\bTSH\b/g, "T S H");
  res = res.replace(/\bCBC\b/g, "C B C");
  res = res.replace(/\bLFT\b/g, "L F T");
  res = res.replace(/\bKFT\b/g, "K F T");
  res = res.replace(/\bWBC\b/g, "W B C");
  res = res.replace(/\bRBC\b/g, "R B C");
  res = res.replace(/\bPCV\b/g, "P C V");
  res = res.replace(/\bMCV\b/g, "M C V");
  res = res.replace(/\bMCH\b/g, "M C H");
  res = res.replace(/\bMCHC\b/g, "M C H C");

  // 2. Comparison signs with numbers
  res = res.replace(/<=\s*([\d.]+)/g, "less than or equal to $1");
  res = res.replace(/>=\s*([\d.]+)/g, "greater than or equal to $1");
  res = res.replace(/<\s*([\d.]+)/g, "less than $1");
  res = res.replace(/>\s*([\d.]+)/g, "greater than $1");

  // 3. Numeric ranges e.g. "11.2-14.5" or "0.7 - 1.2"
  res = res.replace(/([\d.]+)\s*(?:-|to)\s*([\d.]+)/g, "$1 to $2");

  // 4. Lab Units
  res = res.replace(/\bmg\/dL\b/gi, "milligrams per deciliter");
  res = res.replace(/\bmmol\/L\b/gi, "millimoles per liter");
  res = res.replace(/\buIU\/mL\b/gi, "micro international units per milliliter");
  res = res.replace(/\bµIU\/mL\b/gi, "micro international units per milliliter");
  res = res.replace(/\bg\/dL\b/gi, "grams per deciliter");
  res = res.replace(/\b10\^3\/uL\b/gi, "thousand per microliter");
  res = res.replace(/\bmill\/cumm\b/gi, "million per cubic millimeter");
  res = res.replace(/\/cumm\b/gi, "per cubic millimeter");
  res = res.replace(/\bpg\/mL\b/gi, "picograms per milliliter");
  res = res.replace(/\bng\/mL\b/gi, "nanograms per milliliter");
  res = res.replace(/\bug\/dL\b/gi, "micrograms per deciliter");
  res = res.replace(/\bµg\/dL\b/gi, "micrograms per deciliter");
  res = res.replace(/\bmm\/hr\b/gi, "millimeters per hour");
  res = res.replace(/\bmL\/min\b/gi, "milliliters per minute");
  res = res.replace(/\bU\/L\b/gi, "units per liter");

  return res.trim();
}
