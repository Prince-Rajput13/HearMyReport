import { AgeBand, AgeBucket, ParsedReferenceRange, TestStatus } from "../../types/domain";

// Parse age ranges from string (e.g. "18-30 yrs: 40-130", "18-40: 30-100; 41-60: 50-130")
export function parseAgeBands(rawText: string): AgeBand[] {
  const bands: AgeBand[] = [];
  // Match patterns like "18-40: 30-100" or "18-30 yrs: 40 - 130" or "41-60 Y: 50-120"
  const bandRegex = /(\d+)\s*(?:-|to)\s*(\d+)\s*(?:yrs?|y|years?)?\s*:\s*([\d.]+)\s*(?:-|to)\s*([\d.]+)/gi;
  let match: RegExpExecArray | null;

  while ((match = bandRegex.exec(rawText)) !== null) {
    const minAge = parseInt(match[1], 10);
    const maxAge = parseInt(match[2], 10);
    const low = parseFloat(match[3]);
    const high = parseFloat(match[4]);
    if (!isNaN(minAge) && !isNaN(maxAge) && !isNaN(low) && !isNaN(high)) {
      bands.push({ minAge, maxAge, low, high });
    }
  }

  // Handle open-ended bands like "60+ yrs: 60-140" or ">60 yrs: 60-140"
  const openBandRegex = /(?:(\d+)\s*\+|>\s*(\d+))\s*(?:yrs?|y|years?)?\s*:\s*([\d.]+)\s*(?:-|to)\s*([\d.]+)/gi;
  while ((match = openBandRegex.exec(rawText)) !== null) {
    const minAge = parseInt(match[1] || match[2], 10);
    const low = parseFloat(match[3]);
    const high = parseFloat(match[4]);
    if (!isNaN(minAge) && !isNaN(low) && !isNaN(high)) {
      bands.push({ minAge, maxAge: 120, low, high });
    }
  }

  return bands;
}

// Convert user AgeBucket ("18-30", "31-45", "46-60", "61-75", "76+") to numeric bounds
export function getBucketAgeSpan(bucket: AgeBucket): { min: number; max: number } {
  switch (bucket) {
    case "18-30":
      return { min: 18, max: 30 };
    case "31-45":
      return { min: 31, max: 45 };
    case "46-60":
      return { min: 46, max: 60 };
    case "61-75":
      return { min: 61, max: 75 };
    case "76+":
      return { min: 76, max: 120 };
  }
}

// Extract all multi-tier bands from raw string (e.g. "Optimal: < 100; Borderline: 100-129")
export function extractAllBands(rawText: string): Array<{ label: string; text: string }> {
  const bands: Array<{ label: string; text: string }> = [];
  const parts = rawText.split(/[;\n\r]+/).map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    const colonIdx = part.indexOf(":");
    if (colonIdx > 0) {
      const label = part.slice(0, colonIdx).trim();
      const text = part.slice(colonIdx + 1).trim();
      if (label && text && !label.toLowerCase().includes("method")) {
        bands.push({ label, text });
      }
    }
  }
  return bands;
}

// Format headline range text concisely (e.g. "optimal under 100", "74 - 106")
export function getHeadlineRangeDisplay(
  parsedRange?: ParsedReferenceRange,
  fallbackRawText?: string
): string {
  if (!parsedRange) return fallbackRawText || "";
  if (parsedRange.headlineRangeText) return parsedRange.headlineRangeText;

  const tier = parsedRange.tierLabel ? `${parsedRange.tierLabel.toLowerCase()} ` : "";

  if (parsedRange.kind === "TWO_SIDED" && parsedRange.low !== undefined && parsedRange.high !== undefined) {
    return `${tier}${parsedRange.low} - ${parsedRange.high}`;
  }
  if (parsedRange.kind === "LESS_THAN" && parsedRange.limit !== undefined) {
    return `${tier}under ${parsedRange.limit}`;
  }
  if (parsedRange.kind === "GREATER_THAN" && parsedRange.limit !== undefined) {
    return `${tier}above ${parsedRange.limit}`;
  }
  if (parsedRange.kind === "QUALITATIVE" && parsedRange.expectedText) {
    return parsedRange.expectedText;
  }
  if (parsedRange.kind === "AGE_BANDED") {
    return "Age-specific";
  }

  if (fallbackRawText && fallbackRawText.length <= 25) {
    return fallbackRawText;
  }
  return fallbackRawText ? fallbackRawText.slice(0, 25) + "..." : "";
}

// Detect if a numeric value falls into a named band (e.g. "In the report's deficiency band (under 10)")
export function getMatchedBandDescription(
  value: number | string,
  parsedRange?: ParsedReferenceRange
): string | null {
  if (!parsedRange || !parsedRange.allBands || parsedRange.allBands.length === 0) return null;
  const num = typeof value === "number" ? value : parseFloat(String(value));
  if (isNaN(num)) return null;

  for (const band of parsedRange.allBands) {
    const cleanText = band.text.toLowerCase().trim();
    const lessMatch = cleanText.match(/^(?:<=?|<|less\s+than|up\s+to|under)\s*([\d.]+)/i);
    if (lessMatch) {
      const lim = parseFloat(lessMatch[1]);
      if (!isNaN(lim) && num < lim) {
        return `In the report's ${band.label.toLowerCase()} band (${band.text})`;
      }
    }
    const greaterMatch = cleanText.match(/^(?:>=?|>|greater\s+than|over|above)\s*([\d.]+)/i);
    if (greaterMatch) {
      const lim = parseFloat(greaterMatch[1]);
      if (!isNaN(lim) && num > lim) {
        return `In the report's ${band.label.toLowerCase()} band (${band.text})`;
      }
    }
    const twoMatch = cleanText.match(/^([\d.]+)\s*(?:-|to)\s*([\d.]+)/i);
    if (twoMatch) {
      const l = parseFloat(twoMatch[1]);
      const h = parseFloat(twoMatch[2]);
      if (!isNaN(l) && !isNaN(h) && num >= l && num <= h) {
        return `In the report's ${band.label.toLowerCase()} band (${band.text})`;
      }
    }
  }
  return null;
}

// Parse reference range string into structured ParsedReferenceRange
export function parseReferenceRange(rawRange: string): ParsedReferenceRange {
  const clean = rawRange.trim();
  if (!clean) {
    return {
      kind: "UNSPECIFIED",
      rawText: "",
    };
  }

  const allBands = extractAllBands(clean);

  // 1. Age-banded check
  const ageBands = parseAgeBands(clean);
  if (ageBands.length >= 2) {
    return {
      kind: "AGE_BANDED",
      ageBands,
      allBands: allBands.length > 0 ? allBands : undefined,
      rawText: clean,
    };
  }

  // 2. Multi-tier reference intervals (Indian pathology standard: Desirable, Optimal, Normal, Non-diabetic, Sufficiency, Adult, etc.)
  // Never merge numbers from different tiers. Select headline range ONLY from a preferred tier.
  const tierPatterns = [
    { label: "Optimal", regex: /\bOptimal\s*:\s*([<>]?=?\s*[\d.]+(?:\s*(?:-|to)\s*[\d.]+)?)/i },
    { label: "Desirable", regex: /\bDesirable\s*:\s*([<>]?=?\s*[\d.]+(?:\s*(?:-|to)\s*[\d.]+)?)/i },
    { label: "Normal", regex: /\bNormal\s*:\s*([<>]?=?\s*[\d.]+(?:\s*(?:-|to)\s*[\d.]+)?)/i },
    { label: "Non-diabetic", regex: /\b(?:Non-?diabetic|Target)\s*:\s*([<>]?=?\s*[\d.]+(?:\s*(?:-|to)\s*[\d.]+)?)/i },
    { label: "Sufficiency", regex: /\bSufficiency\s*:\s*([<>]?=?\s*[\d.]+(?:\s*(?:-|to)\s*[\d.]+)?)/i },
    { label: "Adult", regex: /\bAdult(?:s)?\s*:\s*([<>]?=?\s*[\d.]+(?:\s*(?:-|to)\s*[\d.]+)?)/i },
  ];

  for (const tier of tierPatterns) {
    const match = clean.match(tier.regex);
    if (match) {
      const bandText = match[1].trim();
      const lessMatch = bandText.match(/^(?:<=?|less\s+than|up\s+to|upto)\s*([\d.]+)/i);
      if (lessMatch) {
        const limit = parseFloat(lessMatch[1]);
        const isStrict = !bandText.includes("<=") && !bandText.toLowerCase().includes("up to");
        if (!isNaN(limit)) {
          return {
            kind: "LESS_THAN",
            limit,
            isStrict,
            tierLabel: tier.label,
            headlineRangeText: `${tier.label.toLowerCase()} under ${limit}`,
            allBands: allBands.length > 0 ? allBands : undefined,
            rawText: clean,
          };
        }
      }
      const greaterMatch = bandText.match(/^(?:>=?|greater\s+than)\s*([\d.]+)/i);
      if (greaterMatch) {
        const limit = parseFloat(greaterMatch[1]);
        const isStrict = !bandText.includes(">=");
        if (!isNaN(limit)) {
          return {
            kind: "GREATER_THAN",
            limit,
            isStrict,
            tierLabel: tier.label,
            headlineRangeText: `${tier.label.toLowerCase()} above ${limit}`,
            allBands: allBands.length > 0 ? allBands : undefined,
            rawText: clean,
          };
        }
      }
      const twoSidedMatch = bandText.match(/^([\d.]+)\s*(?:-|to)\s*([\d.]+)/i);
      if (twoSidedMatch) {
        const low = parseFloat(twoSidedMatch[1]);
        const high = parseFloat(twoSidedMatch[2]);
        if (!isNaN(low) && !isNaN(high)) {
          return {
            kind: "TWO_SIDED",
            low,
            high,
            tierLabel: tier.label,
            headlineRangeText: `${tier.label.toLowerCase()} ${low} - ${high}`,
            allBands: allBands.length > 0 ? allBands : undefined,
            rawText: clean,
          };
        }
      }
    }
  }

  // 3. One-sided High tier (e.g. "High: >60.0" or "High: > 240")
  const highTierMatch = clean.match(/\bHigh\s*:\s*>([=]?)\s*([\d.]+)/i);
  if (highTierMatch && !clean.toLowerCase().includes("desirable") && !clean.toLowerCase().includes("normal")) {
    const limit = parseFloat(highTierMatch[2]);
    const isStrict = highTierMatch[1] !== "=";
    if (!isNaN(limit)) {
      return {
        kind: "GREATER_THAN",
        limit,
        isStrict,
        tierLabel: "High",
        headlineRangeText: `high above ${limit}`,
        allBands: allBands.length > 0 ? allBands : undefined,
        rawText: clean,
      };
    }
  }

  // 4. Standalone less-than bounds: "< 200", "<= 5.7", "Less than 100", "Up to 5.0", "<1.00"
  const lessThanMatch = clean.match(/^(?:<=?|less\s+than|up\s*to|upto)\s*([\d.]+)/i);
  if (lessThanMatch) {
    const limit = parseFloat(lessThanMatch[1]);
    const isStrict = !clean.startsWith("<=") && !clean.toLowerCase().startsWith("up");
    if (!isNaN(limit)) {
      return {
        kind: "LESS_THAN",
        limit,
        isStrict,
        headlineRangeText: isStrict ? `under ${limit}` : `up to ${limit}`,
        allBands: allBands.length > 0 ? allBands : undefined,
        rawText: clean,
      };
    }
  }

  // 5. Standalone greater-than bounds: "> 40", ">= 60", "Greater than 50", ">60.0"
  const greaterThanMatch = clean.match(/^(?:>=?|greater\s+than)\s*([\d.]+)/i);
  if (greaterThanMatch) {
    const limit = parseFloat(greaterThanMatch[1]);
    const isStrict = !clean.startsWith(">=");
    if (!isNaN(limit)) {
      return {
        kind: "GREATER_THAN",
        limit,
        isStrict,
        headlineRangeText: `above ${limit}`,
        allBands: allBands.length > 0 ? allBands : undefined,
        rawText: clean,
      };
    }
  }

  // 6. Two-sided numeric bounds: "0.7 - 1.2", "11.5 to 16.0", "3.5-5.1", "46 - 174", "150000 - 410000"
  const twoSidedMatch = clean.match(/^([\d.]+)\s*(?:-|to)\s*([\d.]+)/i);
  if (twoSidedMatch) {
    const low = parseFloat(twoSidedMatch[1]);
    const high = parseFloat(twoSidedMatch[2]);
    if (!isNaN(low) && !isNaN(high)) {
      return {
        kind: "TWO_SIDED",
        low,
        high,
        headlineRangeText: `${low} - ${high}`,
        allBands: allBands.length > 0 ? allBands : undefined,
        rawText: clean,
      };
    }
  }

  // 7. Qualitative bounds: "Negative", "Nil", "Non-Reactive", "Normal", "Absent", "Clear"
  const qualRegex = /^(negative|nil|non-reactive|non reactive|normal|absent|clear|positive|reactive)/i;
  const qualMatch = clean.match(qualRegex);
  if (qualMatch) {
    return {
      kind: "QUALITATIVE",
      expectedText: qualMatch[1].toLowerCase(),
      headlineRangeText: qualMatch[1],
      allBands: allBands.length > 0 ? allBands : undefined,
      rawText: clean,
    };
  }

  return {
    kind: "UNSPECIFIED",
    rawText: clean,
  };
}

// Deterministic status evaluator respecting strict/inclusive bounds, tiered intervals & conflict detection
export function evaluateTestStatus(
  value: number | string,
  numericValue: number | null,
  parsedRange: ParsedReferenceRange,
  ageBucket: AgeBucket,
  reportFlag?: string | null
): { status: TestStatus; ageStraddleNote?: string } {
  // Pending results check
  const valStr = String(value ?? "").trim();
  if (
    !valStr ||
    /^(?:pending|result\/?s?\s+to\s+follow|sample\s+received|in\s+process|--|-|n\/a)$/i.test(valStr)
  ) {
    return { status: "RESULT_PENDING" };
  }

  // Parse comparator from value string if present (e.g. "< 148", "> 60")
  const valueComparatorMatch = valStr.match(/^([<>]=?)\s*([\d.]+)/);
  const valueCompOp = valueComparatorMatch ? valueComparatorMatch[1] : null;
  const effectiveNum = numericValue ?? (valueComparatorMatch ? parseFloat(valueComparatorMatch[2]) : null);

  let rangeEvaluatedStatus: TestStatus = "UNSPECIFIED";
  let ageNote: string | undefined;

  // 1. Age-banded range evaluation
  if (parsedRange.kind === "AGE_BANDED" && parsedRange.ageBands && parsedRange.ageBands.length > 0) {
    const bucketSpan = getBucketAgeSpan(ageBucket);
    const overlappingBands = parsedRange.ageBands.filter(
      (band) => Math.max(band.minAge, bucketSpan.min) <= Math.min(band.maxAge, bucketSpan.max)
    );

    if (overlappingBands.length > 1) {
      rangeEvaluatedStatus = "UNSPECIFIED";
      ageNote = `Your age group (${bucketSpan.min} to ${bucketSpan.max}) spans multiple normal ranges printed on the report, so your doctor will interpret it for your specific age.`;
    } else if (overlappingBands.length === 1 && effectiveNum !== null) {
      const activeBand = overlappingBands[0];
      if (effectiveNum < activeBand.low) {
        rangeEvaluatedStatus = "LOW";
      } else if (effectiveNum > activeBand.high) {
        rangeEvaluatedStatus = "HIGH";
      } else {
        rangeEvaluatedStatus = "NORMAL";
      }
    } else {
      rangeEvaluatedStatus = "UNSPECIFIED";
      ageNote = "Reference ranges for this test vary with age; your doctor will interpret it for your exact age.";
    }
  }

  // 2. Multi-tier Vitamin D / Deficiency specific check
  if (rangeEvaluatedStatus === "UNSPECIFIED" && effectiveNum !== null && parsedRange.rawText) {
    const defMatch = parsedRange.rawText.match(/\bDeficiency\s*:\s*<\s*([\d.]+)/i);
    if (defMatch) {
      const defLimit = parseFloat(defMatch[1]);
      if (!isNaN(defLimit) && effectiveNum < defLimit) {
        rangeEvaluatedStatus = "LOW";
      }
    }
  }

  // 3. Two-sided numeric range (inclusive bounds: low <= x <= high is NORMAL)
  if (
    rangeEvaluatedStatus === "UNSPECIFIED" &&
    parsedRange.kind === "TWO_SIDED" &&
    parsedRange.low !== undefined &&
    parsedRange.high !== undefined &&
    effectiveNum !== null
  ) {
    // If value has a "< X" comparator like "< 148" where 148 <= low
    if (valueCompOp && (valueCompOp === "<" || valueCompOp === "<=")) {
      if (effectiveNum <= parsedRange.low) {
        rangeEvaluatedStatus = "LOW";
      } else if (effectiveNum > parsedRange.high) {
        rangeEvaluatedStatus = "HIGH";
      } else {
        rangeEvaluatedStatus = "NORMAL";
      }
    } else if (effectiveNum < parsedRange.low) {
      rangeEvaluatedStatus = "LOW";
    } else if (effectiveNum > parsedRange.high) {
      rangeEvaluatedStatus = "HIGH";
    } else {
      rangeEvaluatedStatus = "NORMAL";
    }
  }

  // 4. One-sided less-than range (< limit or <= limit)
  if (
    rangeEvaluatedStatus === "UNSPECIFIED" &&
    parsedRange.kind === "LESS_THAN" &&
    parsedRange.limit !== undefined &&
    effectiveNum !== null
  ) {
    // Strict inequality: 1.00 against <1.00 is NOT normal (1.00 >= 1.00 is HIGH)
    if (parsedRange.isStrict) {
      if (effectiveNum >= parsedRange.limit) {
        rangeEvaluatedStatus = "HIGH";
      } else {
        rangeEvaluatedStatus = "NORMAL";
      }
    } else {
      // Inclusive inequality: <= limit is NORMAL
      if (effectiveNum > parsedRange.limit) {
        rangeEvaluatedStatus = "HIGH";
      } else {
        rangeEvaluatedStatus = "NORMAL";
      }
    }
  }

  // 5. One-sided greater-than range (> limit or >= limit)
  if (
    rangeEvaluatedStatus === "UNSPECIFIED" &&
    parsedRange.kind === "GREATER_THAN" &&
    parsedRange.limit !== undefined &&
    effectiveNum !== null
  ) {
    // If range tier is explicitly "High: > 60.0", values <= 60.0 are NOT HIGH (they are NORMAL)
    if (parsedRange.tierLabel === "High") {
      if (parsedRange.isStrict) {
        if (effectiveNum > parsedRange.limit) {
          rangeEvaluatedStatus = "HIGH";
        } else {
          rangeEvaluatedStatus = "NORMAL";
        }
      } else {
        if (effectiveNum >= parsedRange.limit) {
          rangeEvaluatedStatus = "HIGH";
        } else {
          rangeEvaluatedStatus = "NORMAL";
        }
      }
    } else {
      // Standard greater than (e.g. minimum desired bound like HDL > 40)
      if (parsedRange.isStrict) {
        if (effectiveNum <= parsedRange.limit) {
          rangeEvaluatedStatus = "LOW";
        } else {
          rangeEvaluatedStatus = "NORMAL";
        }
      } else {
        if (effectiveNum < parsedRange.limit) {
          rangeEvaluatedStatus = "LOW";
        } else {
          rangeEvaluatedStatus = "NORMAL";
        }
      }
    }
  }

  // 6. Qualitative bounds (categorical comparisons vs numeric counts)
  if (rangeEvaluatedStatus === "UNSPECIFIED" && parsedRange.kind === "QUALITATIVE" && parsedRange.expectedText) {
    const cleanVal = valStr.toLowerCase().replace(/['"]/g, "").trim();
    const expected = parsedRange.expectedText.toLowerCase();

    // Check if value is a numeric count range like "1-2", "1-2 /hpf", "0-1"
    const isCountRange = /^(\d+\s*-\s*\d+|\d+)\s*(?:\/.*)?$/.test(cleanVal);
    if (isCountRange) {
      // Counts against categorical expected (e.g. 1-2 vs Absent) evaluate as UNSPECIFIED
      rangeEvaluatedStatus = "UNSPECIFIED";
    } else if (cleanVal === expected) {
      rangeEvaluatedStatus = "NORMAL";
    } else if (
      (expected === "negative" || expected === "nil" || expected === "absent" || expected === "non-reactive" || expected === "non reactive") &&
      (cleanVal.includes("positive") || cleanVal.includes("+") || cleanVal.includes("reactive") || cleanVal.includes("present"))
    ) {
      rangeEvaluatedStatus = "HIGH";
    } else if (
      (expected === "positive" || expected === "present" || expected === "reactive") &&
      (cleanVal.includes("negative") || cleanVal.includes("absent") || cleanVal.includes("nil") || cleanVal.includes("non-reactive") || cleanVal.includes("non reactive"))
    ) {
      rangeEvaluatedStatus = "LOW";
    } else {
      rangeEvaluatedStatus = "UNSPECIFIED";
    }
  }

  // 7. Reconcile printed report flag with evaluated status & detect CONFLICT
  let normalizedReportFlag: "HIGH" | "LOW" | null = null;
  if (reportFlag) {
    const f = reportFlag.toUpperCase().trim();
    if (f === "H" || f === "HIGH" || f === "\u0397" || f === "Η" || f === "*" || f === "CRITICAL" || f === "A") {
      normalizedReportFlag = "HIGH";
    } else if (f === "L" || f === "LOW") {
      normalizedReportFlag = "LOW";
    }
  }

  if (normalizedReportFlag) {
    // If printed flag and calculated range status disagree directly, flag as CONFLICT
    if (
      (normalizedReportFlag === "HIGH" && rangeEvaluatedStatus === "LOW") ||
      (normalizedReportFlag === "LOW" && rangeEvaluatedStatus === "HIGH") ||
      (normalizedReportFlag === "HIGH" && rangeEvaluatedStatus === "NORMAL") ||
      (normalizedReportFlag === "LOW" && rangeEvaluatedStatus === "NORMAL")
    ) {
      return { status: "CONFLICT", ageStraddleNote: ageNote };
    }
    return { status: normalizedReportFlag, ageStraddleNote: ageNote };
  }

  // When no printed flag is present, use rangeEvaluatedStatus
  return { status: rangeEvaluatedStatus, ageStraddleNote: ageNote };
}
