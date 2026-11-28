/**
 * Medical Pronunciation Lexicon & Respelling Cache
 * Provides phonetic respellings for complex clinical terms to ensure
 * accurate pronunciation and round-trip STT verification.
 */

export const MEDICAL_LEXICON: Record<string, string> = {
  Creatinine: "kree-AT-uh-neen",
  creatinine: "kree-AT-uh-neen",
  Bilirubin: "bil-ee-ROO-bin",
  bilirubin: "bil-ee-ROO-bin",
  HbA1c: "H B A 1 C",
  hba1c: "H B A 1 C",
  Triglycerides: "try-GLIS-uh-rides",
  triglycerides: "try-GLIS-uh-rides",
  Hemoglobin: "HEE-moh-gloh-bin",
  hemoglobin: "HEE-moh-gloh-bin",
  Platelets: "PLAYT-lits",
  platelets: "PLAYT-lits",
  Albumin: "al-BYOO-min",
  albumin: "al-BYOO-min",
  Cholesterol: "kuh-LES-tuh-rawl",
  cholesterol: "kuh-LES-tuh-rawl",
  Thyroid: "THIGH-royd",
  thyroid: "THIGH-royd",
  Potassium: "poh-TASS-ee-um",
  potassium: "poh-TASS-ee-um",
  Sodium: "SOH-dee-um",
  sodium: "SOH-dee-um",
  Hematocrit: "hee-MAT-uh-krit",
  hematocrit: "hee-MAT-uh-krit",
  Neutrophils: "NOO-truh-fils",
  neutrophils: "NOO-truh-fils",
  Eosinophils: "ee-oh-SIN-uh-fils",
  eosinophils: "ee-oh-SIN-uh-fils",
  Basophils: "BAY-zoh-fils",
  basophils: "BAY-zoh-fils",
  Lymphocytes: "LIM-fuh-sytes",
  lymphocytes: "LIM-fuh-sytes",
  Monocytes: "MAH-nuh-sytes",
  monocytes: "MAH-nuh-sytes",
};

// Winning phonetic respellings learned/verified in memory
export const winningLexiconCache = new Map<string, string>();

/**
 * Applies phonetic respelling from either winning cache or default medical lexicon.
 */
export function applyLexiconRespellings(text: string): { respelledText: string; appliedTerms: string[] } {
  let modified = text;
  const appliedTerms: string[] = [];

  for (const [term, phonetic] of Object.entries(MEDICAL_LEXICON)) {
    const winning = winningLexiconCache.get(term.toLowerCase()) || phonetic;
    const regex = new RegExp(`\\b${term}\\b`, "gi");
    if (regex.test(modified)) {
      modified = modified.replace(regex, winning);
      appliedTerms.push(term);
    }
  }

  return { respelledText: modified, appliedTerms };
}

/**
 * Record a successfully verified respelling into the winning cache.
 */
export function recordWinningRespelling(term: string, phonetic: string): void {
  winningLexiconCache.set(term.toLowerCase(), phonetic);
}
