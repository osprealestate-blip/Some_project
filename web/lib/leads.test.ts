import { describe, expect, it } from "vitest";
import { normalisePhone, validateLead, whatsappLink, whatsappNumber } from "./leads";

const base = { property: "Marina Gate 1", contact_kind: "whatsapp", contact: "050 123 4567", consent: true };

describe("normalisePhone", () => {
  it("handles international, 00 and local UAE forms", () => {
    expect(normalisePhone("+971 50 123 4567")).toBe("971501234567");
    expect(normalisePhone("00971501234567")).toBe("971501234567");
    expect(normalisePhone("0501234567")).toBe("971501234567");
  });
  it("rejects junk", () => { expect(normalisePhone("123")).toBeNull(); expect(normalisePhone("abc")).toBeNull(); });
});

describe("validateLead", () => {
  it("accepts a good request and normalises the phone", () => {
    const r = validateLead({ ...base, name: " Sam ", building_slug: "marina-gate-1" });
    expect(r.ok && r.lead).toMatchObject({ contact: "971501234567", name: "Sam", building_slug: "marina-gate-1", note: null });
  });
  it("needs consent, a property and a valid contact", () => {
    expect(validateLead({ ...base, consent: false })).toEqual({ ok: false, error: "consent" });
    expect(validateLead({ ...base, property: " " })).toEqual({ ok: false, error: "property" });
    expect(validateLead({ ...base, contact: "nope" })).toEqual({ ok: false, error: "contact" });
    expect(validateLead({ ...base, contact_kind: "email", contact: "bad" })).toEqual({ ok: false, error: "contact" });
  });
  it("accepts email and lower-cases it", () => {
    const r = validateLead({ ...base, contact_kind: "email", contact: "Sam@Example.com" });
    expect(r.ok && r.lead.contact).toBe("sam@example.com");
  });
  it("rejects the honeypot and drops bad slugs", () => {
    expect(validateLead({ ...base, website: "x" }).ok).toBe(false);
    const r = validateLead({ ...base, building_slug: "../etc" });
    expect(r.ok && r.lead.building_slug).toBeNull();
  });
});

describe("whatsapp", () => {
  it("is off without a number and reads it from the env", () => {
    expect(whatsappNumber({})).toBeNull();
    expect(whatsappNumber({ NEXT_PUBLIC_WHATSAPP_NUMBER: "+971 50 000 0000" })).toBe("971500000000");
  });
  it("prefills the building and link", () => {
    const u = new URL(whatsappLink("971500000000", "Marina Gate 1", "https://x.test/building/marina-gate-1"));
    expect(u.pathname).toBe("/971500000000");
    expect(u.searchParams.get("text")).toContain("Marina Gate 1");
    expect(u.searchParams.get("text")).toContain("https://x.test/building/marina-gate-1");
  });
});

describe("lead consent wording", () => {
  it("names no company, so leads belong to whoever operates the site", async () => {
    const { readFileSync } = await import("node:fs");
    const files = ["components/LeadForm.tsx", "app/check-my-property/page.tsx", "components/WhatsAppButton.tsx", "lib/i18nAr.ts"];
    for (const f of files) expect(readFileSync(new URL(`../${f}`, import.meta.url), "utf8")).not.toMatch(/osp\s*real\s*estate/i);
  });
});
