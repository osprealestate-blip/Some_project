/** A name as it should be shown when the source shouted it ("JOHANNESBURG") or left a URL slug ("springs-phase-2").
 *  The pipeline fixes stored building names the same way (pipeline/src/dpi/tidy_names.py, `dpi tidy-names`). */
const ROMAN = new Set(["ii", "iii", "iv", "vii", "viii", "ix", "xii"]);

/** Short words with no vowel that are real words, not initials (same list as the pipeline). */
const NOT_INITIALS = new Set(["st", "nd", "rd", "th", "mr", "mrs", "ms", "dr", "mt", "pl", "sq", "ct", "ft", "ltd", "pvt"]);
const NO_VOWEL = /^[bcdfghjklmnpqrstvwxz]{2,4}$/i;

/** Acronyms that stay in capitals when a whole name is shouted ("DAMAC" must not become "Damac"). Same list as the pipeline. */
const KNOWN_UPPER = new Set(["DAMAC", "DIFC", "DIP", "DSO", "JVC", "JLT", "JBR", "JVT", "JAFZA", "IMPZ", "UAE", "LLC", "FZE", "FZCO", "FZ",
  "DMCC", "DHCC", "DWTC", "DEWA", "RTA", "KHDA", "DHA", "MBR", "MBZ", "MAG", "ICD", "TECOM", "DLRC", "TFG", "OIA"]);

/** In a shouted name: a word that is an initialism and stays in capitals ("L.L.C", "(E)", "A1", known acronyms). */
function keepsCaps(w: string): boolean {
  const core = w.replace(/^[()[\]{},:;]+|[()[\]{},:;]+$/g, "");
  const letters = core.replace(/[^A-Za-z]/g, "");
  return KNOWN_UPPER.has(core.toUpperCase()) || core.includes(".") || letters.length <= 1 || (/\d/.test(core) && letters.length > 0);
}

/** "Tfg" (title-cased initials) -> "TFG". Only a word in plain Title Case is touched; one written in capitals or mixed
 *  case ("DAMAC", "iPhone") was written that way on purpose. */
function fixInitials(w: string): string {
  const core = w.replace(/^[()[\]{},.:;]+|[()[\]{},.:;]+$/g, "");
  if (!core || core !== core[0].toUpperCase() + core.slice(1).toLowerCase()) return w;
  return NO_VOWEL.test(core) && !NOT_INITIALS.has(core.toLowerCase()) ? w.replace(core, core.toUpperCase()) : w;
}

export function tidyName(name: string): string {
  let n = name.trim().replace(/\s+/g, " ");
  if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(n)) n = n.split("-").map((p) => (/^\d+$/.test(p) ? p : p[0].toUpperCase() + p.slice(1))).join(" ");
  else if (n === n.toUpperCase() && (n.length > 4 || KNOWN_UPPER.has(n)) && /[A-Z]/.test(n) && !n.split(" ").every((w) => /^\d+$/.test(w) || keepsCaps(w))) {
    n = n.split(" ").map((w) => (/^\d+$/.test(w) || keepsCaps(w) ? w : w[0] + w.slice(1).toLowerCase())).join(" ");
  }
  return n.split(" ").map(fixInitials).map((w) => (ROMAN.has(w.toLowerCase()) && w === w[0].toUpperCase() + w.slice(1).toLowerCase() ? w.toUpperCase() : w)).join(" ");
}
