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

// Parse reference range string into structured ParsedReferenceRange
export function parseReferenceRange(rawRange: string): ParsedReferenceRange {
  const clean = rawRange.trim();

  // 1. Age-banded check
  const ageBands = parseAgeBands(clean);
  if (ageBands.length >= 2) {
    return {
      kind: "AGE_BANDED",
      ageBands,
      rawText: clean,
    };
  }

  // 2. Categorical multi-line ranges (Indian pathology standard: Desirable, Optimal, Sufficiency, Normal, Adult)
  const catRegex = /\b(Desirable|Optimal|Sufficiency|Normal|Adult)\s*:\s*([<>]?\s*[\d.]+(?:\s*(?:-|to)\s*[\d.]+)?)/i;
  const catMatch = clean.match(catRegex);
  if (catMatch) {
    const bandText = catMatch[2].trim();
    const lessMatch = bandText.match(/^(?:<|<=|less\s+than)\s*([\d.]+)/i);
    if (lessMatch) {
      const limit = parseFloat(lessMatch[1]);
      if (!isNaN(limit)) {
        return {
          kind: "LESS_THAN",
          limit,
          rawText: clean,
        };
      }
    }
    const greaterMatch = bandText.match(/^(?:>|>=|greater\s+than)\s*([\d.]+)/i);
    if (greaterMatch) {
      const limit = parseFloat(greaterMatch[1]);
      if (!isNaN(limit)) {
        return {
          kind: "GREATER_THAN",
          limit,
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
          rawText: clean,
        };
      }
    }
  }

  // 3. Less-than bounds: "< 200", "<= 5.7", "Less than 100"
  const lessThanMatch = clean.match(/^(?:<|<=|less\s+than)\s*([\d.]+)/i);
  if (lessThanMatch) {
    const limit = parseFloat(lessThanMatch[1]);
    if (!isNaN(limit)) {
      return {
        kind: "LESS_THAN",
        limit,
        rawText: clean,
      };
    }
  }

  // 4. Greater-than bounds: "> 40", ">= 60", "Greater than 50"
  const greaterThanMatch = clean.match(/^(?:>|>=|greater\s+than)\s*([\d.]+)/i);
  if (greaterThanMatch) {
    const limit = parseFloat(greaterThanMatch[1]);
    if (!isNaN(limit)) {
      return {
        kind: "GREATER_THAN",
        limit,
        rawText: clean,
      };
    }
  }

  // 5. Two-sided numeric bounds: "0.7 - 1.2", "11.5 to 16.0", "3.5-5.1"
  const twoSidedMatch = clean.match(/^([\d.]+)\s*(?:-|to)\s*([\d.]+)/i);
  if (twoSidedMatch) {
    const low = parseFloat(twoSidedMatch[1]);
    const high = parseFloat(twoSidedMatch[2]);
    if (!isNaN(low) && !isNaN(high)) {
      return {
        kind: "TWO_SIDED",
        low,
        high,
        rawText: clean,
      };
    }
  }

  // 6. Qualitative bounds: "Negative", "Nil", "Non-Reactive", "Normal", "Absent"
  const qualRegex = /^(negative|nil|non-reactive|normal|absent|positive|reactive)/i;
  const qualMatch = clean.match(qualRegex);
  if (qualMatch) {
    return {
      kind: "QUALITATIVE",
      expectedText: qualMatch[1].toLowerCase(),
      rawText: clean,
    };
  }

  return {
    kind: "UNSPECIFIED",
    rawText: clean,
  };
}

// Deterministic status evaluator
export function evaluateTestStatus(
  value: number | string,
  numericValue: number | null,
  parsedRange: ParsedReferenceRange,
  ageBucket: AgeBucket,
  reportFlag?: string | null
): { status: TestStatus; ageStraddleNote?: string } {
  // 1. Explicit report critical / abnormal flags (Latin H/L, Greek Capital Eta Η \u0397, HIGH/LOW)
  if (reportFlag) {
    const flagUpper = reportFlag.toUpperCase().trim();
    if (flagUpper === "H" || flagUpper === "HIGH" || flagUpper === "\u0397" || flagUpper === "Η") {
      return { status: "HIGH" };
    }
    if (flagUpper === "L" || flagUpper === "LOW") {
      return { status: "LOW" };
    }
  }

  // 2. Age-banded range evaluation
  if (parsedRange.kind === "AGE_BANDED" && parsedRange.ageBands && parsedRange.ageBands.length > 0) {
    const bucketSpan = getBucketAgeSpan(ageBucket);

    // Find which bands overlap with user's bucket
    const overlappingBands = parsedRange.ageBands.filter(
      (band) => Math.max(band.minAge, bucketSpan.min) <= Math.min(band.maxAge, bucketSpan.max)
    );

    // If bucket straddles boundary across 2+ bands
    if (overlappingBands.length > 1) {
      return {
        status: "UNSPECIFIED",
        ageStraddleNote: `Your age group (${bucketSpan.min} to ${bucketSpan.max}) spans multiple normal ranges printed on the report, so your doctor will interpret it for your specific age.`,
      };
    }

    if (overlappingBands.length === 1 && numericValue !== null) {
      const activeBand = overlappingBands[0];
      if (numericValue < activeBand.low) {
        return { status: "LOW" };
      }
      if (numericValue > activeBand.high) {
        return { status: "HIGH" };
      }
      return { status: "NORMAL" };
    }

    return {
      status: "UNSPECIFIED",
      ageStraddleNote: "Reference ranges for this test vary with age; your doctor will interpret it for your exact age.",
    };
  }

  // 3. Two-sided numeric range
  if (
    parsedRange.kind === "TWO_SIDED" &&
    parsedRange.low !== undefined &&
    parsedRange.high !== undefined &&
    numericValue !== null
  ) {
    if (numericValue < parsedRange.low) {
      return { status: "LOW" };
    }
    if (numericValue > parsedRange.high) {
      return { status: "HIGH" };
    }
    return { status: "NORMAL" };
  }

  // 4. One-sided less-than range (< limit)
  if (parsedRange.kind === "LESS_THAN" && parsedRange.limit !== undefined && numericValue !== null) {
    if (numericValue > parsedRange.limit) {
      return { status: "HIGH" };
    }
    return { status: "NORMAL" };
  }

  // 5. One-sided greater-than range (> limit)
  if (parsedRange.kind === "GREATER_THAN" && parsedRange.limit !== undefined && numericValue !== null) {
    if (numericValue < parsedRange.limit) {
      return { status: "LOW" };
    }
    return { status: "NORMAL" };
  }

  // 6. Qualitative range
  if (parsedRange.kind === "QUALITATIVE" && parsedRange.expectedText) {
    const valStr = String(value).toLowerCase().trim();
    const expected = parsedRange.expectedText.toLowerCase();

    if (valStr === expected) {
      return { status: "NORMAL" };
    }
    // If expected is negative/nil/absent/non-reactive and value is positive/present/1+/reactive
    if (
      (expected === "negative" || expected === "nil" || expected === "absent" || expected === "non-reactive") &&
      (valStr.includes("positive") || valStr.includes("+") || valStr.includes("reactive") || valStr.includes("present"))
    ) {
      return { status: "HIGH" };
    }
    // If expected is positive/present and value is negative/absent
    if (
      (expected === "positive" || expected === "present" || expected === "reactive") &&
      (valStr.includes("negative") || valStr.includes("absent") || valStr.includes("nil") || valStr.includes("non-reactive"))
    ) {
      return { status: "LOW" };
    }
    return { status: "UNSPECIFIED" };
  }

  // Fallback: If report flag is present
  if (reportFlag) {
    const flagUpper = reportFlag.toUpperCase();
    if (flagUpper.includes("H") || flagUpper.includes("\u0397")) return { status: "HIGH" };
    if (flagUpper.includes("L")) return { status: "LOW" };
  }

  return { status: "UNSPECIFIED" };
}
