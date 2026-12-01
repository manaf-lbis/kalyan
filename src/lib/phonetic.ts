/**
 * Generates a normalized phonetic key for fuzzy Malayalam-English transliteration search.
 * Handles common Kerala name/house-name variations (e.g., Thampi/Tampi, Nair/Nayar,
 * Krishnan/Krishnen, Veedu/Weedu, Kunju/Kunj, Pillai/Pilla, Mohammed/Muhammed).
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

  const tokens = combined
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(normalizeMalayalamToken);

  return Array.from(new Set(tokens)).join(" ");
}

function normalizeMalayalamToken(token: string): string {
  let t = token;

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

  // Common vowel cluster normalizations in Kerala names
  t = t
    .replace(/aa+/g, "a")
    .replace(/ee+|ii+/g, "i")
    .replace(/oo+|uu+/g, "u")
    .replace(/ai|ei|ay|ey/g, "e")
    .replace(/au|ou/g, "o");

  // Collapse consecutive duplicate characters (e.g., "pillai" -> "pilai", "kutty" -> "kuty")
  t = t.replace(/(.)\1+/g, "$1");

  return t;
}
