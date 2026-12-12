/** A name as it should be shown when the source shouted it ("JOHANNESBURG") or left a URL slug ("springs-phase-2").
 *  The pipeline fixes stored building names the same way (pipeline/src/dpi/tidy_names.py, `dpi tidy-names`). */
const ROMAN = new Set(["ii", "iii", "iv", "vii", "viii", "ix", "xii"]);

export function tidyName(name: string): string {
  let n = name.trim().replace(/\s+/g, " ");
  if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(n)) n = n.split("-").map((p) => (/^\d+$/.test(p) ? p : p[0].toUpperCase() + p.slice(1))).join(" ");
  else if (n === n.toUpperCase() && n.length > 4 && /[A-Z]/.test(n)) n = n.split(" ").map((w) => (/^\d+$/.test(w) ? w : w[0] + w.slice(1).toLowerCase())).join(" ");
  return n.split(" ").map((w) => (ROMAN.has(w.toLowerCase()) && w === w[0].toUpperCase() + w.slice(1).toLowerCase() ? w.toUpperCase() : w)).join(" ");
}
