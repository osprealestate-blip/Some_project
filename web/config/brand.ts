/** White-label settings. A brokerage buyer changes the name, operator and accent here (and the matching CSS variables at
 *  the top of app/globals.css), nothing else. Components read these values and never hard-code a brand. */
export const BRAND = {
  /** Shown beside the logo mark in the header. */
  name: "Dubai building intelligence",
  shortName: "Dubai building intel",
  /** The operator named on lead forms and the footer, once a brokerage is signed. Empty until then. */
  operator: "",
  /** Hero photo, with its licence line. Only a verified free-licence photo (docs/photos/commons-verified.csv). */
  hero: {
    src: "/hero/burj-khalifa.jpg",
    alt: "Burj Khalifa rising over Downtown Dubai",
    credit: "Burj Khalifa by Laika ac",
    licence: "CC BY-SA 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Burj_Khalifa_(16260269606).jpg",
  },
} as const;
