/**
 * Generates normalized phonetic + consonant-skeleton keys for fuzzy
 * Malayalam-English transliteration search across names, house names
 * (veettuperu), places, and remarks.
 */
export function buildPhoneticKey(
  name: string,
  address = "",
  remarks = ""
): string {
  const combined = `${name} ${address} ${remarks}`
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");

  const rawTokens = combined.split(/[^a-z0-9]+/).filter(Boolean);
  const expanded = new Set<string>();

  for (const token of rawTokens) {
    const norm = normalizeMalayalamToken(token);
    if (norm) expanded.add(norm);

    const skeleton = buildConsonantSkeleton(norm);
    if (skeleton.length >= 2) expanded.add(skeleton);
  }

  return Array.from(expanded).join(" ");
}

export function normalizeMalayalamToken(token: string): string {
  let t = token
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

  if (!t) return "";

  // Common Malayalam-English digraphs and aspirated consonant normalizations
  t = t
    .replace(/zh/g, "l")
    .replace(/ph/g, "f")
    .replace(/bh/g, "b")
    .replace(/dh/g, "d")
    .replace(/th/g, "t")
    .replace(/kh/g, "k")
    .replace(/gh/g, "g")
    .replace(/sh/g, "s")
    .replace(/ch/g, "c")
    .replace(/qu/g, "k")
    .replace(/q/g, "k")
    .replace(/w/g, "v")
    .replace(/z/g, "s");

  // Common vowel cluster normalizations in Kerala names & house names
  t = t
    .replace(/aa+/g, "a")
    .replace(/ee+|ii+/g, "i")
    .replace(/oo+|uu+/g, "u")
    .replace(/ai|ei|ay|ey/g, "e")
    .replace(/au|ou/g, "o");

  // Collapse consecutive duplicate characters
  t = t.replace(/(.)\1+/g, "$1");

  return t;
}

/**
 * Strips interior vowels to match heavy spelling variants
 * (e.g., Mohammed / Muhammed -> mhmd, Palakkad / Palghat -> plkd).
 */
export function buildConsonantSkeleton(normalizedToken: string): string {
  if (normalizedToken.length <= 2) return normalizedToken;
  const first = normalizedToken[0];
  const rest = normalizedToken.slice(1).replace(/[aeiou]/g, "");
  return `${first}${rest}`;
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance with early-exit maxDist.
 * Counts insertions, deletions, substitutions, and adjacent transpositions.
 */
export function damerauLevenshtein(
  a: string,
  b: string,
  maxDist = 3
): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  const dp: number[][] = Array.from({ length: la + 1 }, () =>
    new Array<number>(lb + 1).fill(0)
  );

  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );

      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }

      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }

  return dp[la][lb];
}

/**
 * Dice bigram similarity in [0, 1] for partial/typo-tolerant matching.
 */
export function bigramSimilarity(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const mapA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    mapA.set(bg, (mapA.get(bg) ?? 0) + 1);
  }
  let intersection = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = mapA.get(bg) ?? 0;
    if (count > 0) {
      intersection++;
      mapA.set(bg, count - 1);
    }
  }
  return (2 * intersection) / (a.length - 1 + (b.length - 1));
}

/**
 * Ordered subsequence similarity in [0, 1] (e.g., "shs" -> "sihas", "ambla" -> "ambalappuzha").
 */
export function subsequenceSimilarity(query: string, target: string): number {
  if (query.length < 2 || target.length < query.length) return 0;
  let qi = 0;
  for (let ti = 0; ti < target.length && qi < query.length; ti++) {
    if (target[ti] === query[qi]) qi++;
  }
  if (qi < query.length) return 0;
  const density = query.length / target.length;
  const startBonus = target[0] === query[0] ? 0.15 : 0;
  return Math.min(0.65, 0.35 + density * 0.35 + startBonus);
}

/**
 * Computes fuzzy token similarity in [0, 1], tolerating up to 2–3 spelling mistakes
 * as well as Malayalam-English phonetic, consonant-skeleton, and subsequence variations.
 */
export function fuzzyTokenSimilarity(
  queryToken: string,
  targetToken: string
): number {
  if (!queryToken || !targetToken) return 0;
  if (targetToken === queryToken) return 1;
  if (targetToken.startsWith(queryToken)) return 0.92;
  if (targetToken.includes(queryToken)) return 0.85;

  const normQ = normalizeMalayalamToken(queryToken);
  const normT = normalizeMalayalamToken(targetToken);
  if (normQ && normT) {
    if (normT === normQ) return 0.86;
    if (normT.startsWith(normQ)) return 0.8;
    if (normT.includes(normQ)) return 0.74;

    const skelQ = buildConsonantSkeleton(normQ);
    const skelT = buildConsonantSkeleton(normT);
    if (skelQ.length >= 2 && skelT.length >= 2) {
      if (skelT === skelQ) return 0.76;
      if (skelT.startsWith(skelQ) || skelT.includes(skelQ)) return 0.68;
    }

    // Allow up to 1 typo for 3-char, 2 typos for 4-6 char, 3 typos for 7+ char
    const maxAllowed = normQ.length >= 7 ? 3 : normQ.length >= 4 ? 2 : 1;
    const dist = damerauLevenshtein(normQ, normT, maxAllowed);
    if (dist <= maxAllowed) {
      const maxLen = Math.max(normQ.length, normT.length);
      return Math.max(0.45, 0.78 - (dist / maxLen) * 0.45);
    }

    // Check raw tokens too in case phonetic collapse shifted length
    const rawDist = damerauLevenshtein(queryToken, targetToken, maxAllowed);
    if (rawDist <= maxAllowed) {
      const maxLen = Math.max(queryToken.length, targetToken.length);
      return Math.max(0.42, 0.75 - (rawDist / maxLen) * 0.45);
    }

    // Bigram similarity fallback for longer words with extra/missing letters
    if (normQ.length >= 3 && normT.length >= 3) {
      const bg = bigramSimilarity(normQ, normT);
      if (bg >= 0.35) return bg * 0.65;
    }

    // Ordered subsequence fallback for abbreviated / skipped-letter queries
    const sub = subsequenceSimilarity(normQ, normT);
    if (sub > 0) return sub;
  }

  return 0;
}
