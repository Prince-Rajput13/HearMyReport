/**
 * Deterministic English Number Parser
 * Converts spoken number words ("seven point one", "one hundred forty two")
 * into normalized numeric strings ("7.1", "142") for digit-by-digit clinical verification.
 */

const ONES: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const SCALES: Record<string, number> = {
  hundred: 100,
  thousand: 1000,
  lakh: 100000,
  million: 1000000,
  crore: 10000000,
};

const ALL_NUM_WORDS = new Set([
  ...Object.keys(ONES),
  ...Object.keys(TENS),
  ...Object.keys(SCALES),
  "point",
  "dot",
  "and",
]);

/**
 * Parses a contiguous array of spoken number tokens into a numeric value.
 * Handles both compound numbers ("one hundred forty two") and digit sequences ("one four two", "seven point one").
 */
export function parseSpokenNumberTokens(tokens: string[]): number | null {
  if (tokens.length === 0) return null;

  // Split on "point" or "dot" for decimal handling
  const pointIdx = tokens.findIndex((t) => t === "point" || t === "dot");
  if (pointIdx !== -1) {
    const wholeTokens = tokens.slice(0, pointIdx);
    const fracTokens = tokens.slice(pointIdx + 1);

    const whole = wholeTokens.length > 0 ? parseWholeTokens(wholeTokens) : 0;
    if (whole === null) return null;

    // Fractional digits are usually spoken digit by digit: "one", "four", etc.
    let fracStr = "";
    for (const ft of fracTokens) {
      if (ft in ONES && ONES[ft] < 10) {
        fracStr += ONES[ft].toString();
      } else if (ft in ONES || ft in TENS) {
        const val = ft in ONES ? ONES[ft] : TENS[ft];
        fracStr += val.toString();
      } else {
        return null;
      }
    }
    return parseFloat(`${whole}.${fracStr}`);
  }

  return parseWholeTokens(tokens);
}

function parseWholeTokens(tokens: string[]): number | null {
  // Check if it's a sequence of individual digits: e.g. ["one", "four", "two"] -> 142
  const allSingleDigits = tokens.every((t) => t in ONES && ONES[t] < 10);
  if (allSingleDigits && tokens.length > 1) {
    const str = tokens.map((t) => ONES[t]).join("");
    return parseInt(str, 10);
  }

  let total = 0;
  let current = 0;

  for (const token of tokens) {
    if (token === "and") continue;

    if (token in ONES) {
      current += ONES[token];
    } else if (token in TENS) {
      current += TENS[token];
    } else if (token === "hundred") {
      current = (current === 0 ? 1 : current) * 100;
    } else if (token === "thousand" || token === "lakh" || token === "million" || token === "crore") {
      const scale = SCALES[token];
      total += (current === 0 ? 1 : current) * scale;
      current = 0;
    } else {
      return null;
    }
  }

  return total + current;
}

/**
 * Replaces all spoken number phrases in a text with their Arabic numeric equivalents.
 * E.g., "Hemoglobin is seven point one grams" -> "Hemoglobin is 7.1 grams"
 *       "Platelet count is one hundred forty two thousand" -> "Platelet count is 142000"
 */
export function normalizeSpokenNumbers(text: string): string {
  // Remove thousands separators inside numbers (e.g. "7,716" -> "7716") so digit checks match uniformly
  const normalizedCommas = text.replace(/(?<=\d),(?=\d{3}\b)/g, "");
  // Clean punctuation attached to words except periods inside numbers
  const words = normalizedCommas.split(/\s+/);
  const result: string[] = [];
  let i = 0;

  while (i < words.length) {
    // Strip trailing punctuation for token check
    const rawWord = words[i];
    const cleanWord = rawWord.toLowerCase().replace(/[^a-z]/g, "");

    if (ALL_NUM_WORDS.has(cleanWord) && cleanWord !== "and") {
      // Collect contiguous number words
      const phraseTokens: string[] = [];
      let j = i;
      while (j < words.length) {
        const nextClean = words[j].toLowerCase().replace(/[^a-z]/g, "");
        if (ALL_NUM_WORDS.has(nextClean)) {
          phraseTokens.push(nextClean);
          j++;
        } else {
          break;
        }
      }

      // Trailing "and" shouldn't be part of number phrase
      if (phraseTokens[phraseTokens.length - 1] === "and") {
        phraseTokens.pop();
        j--;
      }

      const parsedNum = parseSpokenNumberTokens(phraseTokens);
      if (parsedNum !== null && !isNaN(parsedNum)) {
        // Keep trailing punctuation of the last word in phrase
        const lastRaw = words[j - 1];
        const matchTrailing = lastRaw.match(/[^a-zA-Z0-9]+$/);
        const trailingPunct = matchTrailing ? matchTrailing[0] : "";
        result.push(`${parsedNum}${trailingPunct}`);
        i = j;
        continue;
      }
    }

    result.push(rawWord);
    i++;
  }

  return result.join(" ");
}
