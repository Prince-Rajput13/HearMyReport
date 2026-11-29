/**
 * Speech normalizer for clinical text, lab units, symbols, and numeric intervals.
 * Display text retains clinical symbols; spoken text expands them cleanly for TTS.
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

  // 2. Comparison signs with numbers (e.g. "< 148" -> "less than 148")
  res = res.replace(/<=\s*([\d.]+)/g, "less than or equal to $1");
  res = res.replace(/>=\s*([\d.]+)/g, "greater than or equal to $1");
  res = res.replace(/<\s*([\d.]+)/g, "less than $1");
  res = res.replace(/>\s*([\d.]+)/g, "greater than $1");

  // 3. Numeric ranges e.g. "4000 - 10000" or "11.2-14.5" -> "4000 to 10000"
  res = res.replace(/([\d.]+)\s*(?:-|–|—)\s*([\d.]+)/g, "$1 to $2");

  // 4. Lab Units & Symbols
  res = res.replace(/\bcells\s*\/\s*cumm\b/gi, "cells per cubic millimeter");
  res = res.replace(/\bcells\s*\/\s*cmm\b/gi, "cells per cubic millimeter");
  res = res.replace(/\bmill\s*\/\s*cumm\b/gi, "million per cubic millimeter");
  res = res.replace(/\bmill\s*\/\s*cmm\b/gi, "million per cubic millimeter");
  res = res.replace(/\/\s*cumm\b/gi, " per cubic millimeter");
  res = res.replace(/\/\s*cmm\b/gi, " per cubic millimeter");
  res = res.replace(/\bmg\/dL\b/gi, "milligrams per deciliter");
  res = res.replace(/\bmmol\/L\b/gi, "millimoles per liter");
  res = res.replace(/\bµIU\/mL\b/g, "micro international units per milliliter");
  res = res.replace(/\buIU\/mL\b/gi, "micro international units per milliliter");
  res = res.replace(/\bmIU\/mL\b/gi, "milli international units per milliliter");
  res = res.replace(/\bIU\/mL\b/gi, "international units per milliliter");
  res = res.replace(/\bg\/dL\b/gi, "grams per deciliter");
  res = res.replace(/\b10\^3\/uL\b/gi, "thousand per microliter");
  res = res.replace(/\b10\^6\/uL\b/gi, "million per microliter");
  res = res.replace(/\bpg\/mL\b/gi, "picograms per milliliter");
  res = res.replace(/\bng\/mL\b/gi, "nanograms per milliliter");
  res = res.replace(/\bug\/dL\b/gi, "micrograms per deciliter");
  res = res.replace(/\bµg\/dL\b/gi, "micrograms per deciliter");
  res = res.replace(/\bmm\/hr\b/gi, "millimeters per hour");
  res = res.replace(/\bmL\/min\b/gi, "milliliters per minute");
  res = res.replace(/\bU\/L\b/gi, "units per liter");
  // "fL" (femtoliters) matched cleanly when following a number or word boundary (case-sensitive)
  res = res.replace(/(\d)\s*fL\b/g, "$1 femtoliters");
  res = res.replace(/\bfL\b/g, "femtoliters");
  // "%" -> "percent" (e.g. "84.4%" or "84.4 %" -> "84.4 percent")
  res = res.replace(/(\d)\s*%/g, "$1 percent");
  res = res.replace(/%/g, " percent");

  return res.replace(/\s+/g, " ").trim();
}
