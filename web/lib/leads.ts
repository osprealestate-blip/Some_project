/** "Check my property" requests and the WhatsApp chat link. Pure functions, so they are unit-tested.
 *  Nothing here invents a figure: the form only collects what the person types. */

export type LeadInput = {
  property: string; building_slug: string | null; name: string | null;
  contact_kind: "whatsapp" | "email"; contact: string; note: string | null;
};
export type LeadResult = { ok: true; lead: LeadInput } | { ok: false; error: string };

const clean = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Digits only, with the country code (e.g. 971501234567). Accepts +971 50 123 4567, 00971..., and local 050... as UAE. */
export function normalisePhone(raw: string): string | null {
  let d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (/^0\d{9}$/.test(d)) d = `971${d.slice(1)}`;
  return /^[1-9]\d{9,14}$/.test(d) ? d : null;
}

export function validateLead(body: unknown): LeadResult {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (b.website) return { ok: false, error: "rejected" };              // honeypot: real people never see this field
  if (b.consent !== true) return { ok: false, error: "consent" };
  const property = clean(b.property, 200);
  if (property.length < 2) return { ok: false, error: "property" };
  const kind = b.contact_kind === "email" ? "email" : "whatsapp";
  const rawContact = clean(b.contact, 120);
  let contact: string | null;
  if (kind === "email") contact = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(rawContact) ? rawContact.toLowerCase() : null;
  else contact = normalisePhone(rawContact);
  if (!contact) return { ok: false, error: "contact" };
  const slug = clean(b.building_slug, 200);
  return { ok: true, lead: { property, building_slug: /^[a-z0-9-]+$/.test(slug) ? slug : null, name: clean(b.name, 80) || null, contact_kind: kind, contact, note: clean(b.note, 500) || null } };
}

/** The owner's WhatsApp number from NEXT_PUBLIC_WHATSAPP_NUMBER, or null when it is not set (the button is then hidden). */
export function whatsappNumber(env: Record<string, string | undefined> = process.env): string | null {
  const raw = env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim();
  return raw ? normalisePhone(raw) : null;
}

/** Click-to-chat link with the building name and page link prefilled. */
export function whatsappLink(number: string, building: string, pageUrl: string): string {
  const text = `Hi, I'm looking at ${building} and would like to check it before I sign. ${pageUrl}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
