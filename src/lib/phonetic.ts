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
