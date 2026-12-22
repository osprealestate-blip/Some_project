"use client";

import { useState } from "react";
import { BRAND } from "@/config/brand";
import { useT } from "./LangProvider";

/** Consent line. Neutral on purpose: it names no company, so the request belongs to whoever operates the site. */
export const CONSENT = "I agree that the operator of this site may contact me about this property using the details above. Only what I type here is kept, it is used only to reply about this property, and it is not sold. I can ask for it to be deleted at any time.";

/** Short "check my property" request. Stores only what is typed here (see /api/lead); no account, no sign-in. */
export type Recap = { label: string; value: string }[];

export default function LeadForm({ property = "", slug = null, recap = [] }: { property?: string; slug?: string | null; recap?: Recap }) {
  const t = useT();
  const [kind, setKind] = useState<"whatsapp" | "email">("whatsapp");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(null);
    setState("busy");
    try {
      const res = await fetch("/api/lead", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          property: f.get("property"), building_slug: slug, name: f.get("name"), contact_kind: kind,
          contact: f.get("contact"), note: f.get("note"), consent: f.get("consent") === "on", website: f.get("website"),
        }),
      });
      if (res.ok) return setState("done");
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setState("idle");
      setError(({
        consent: t("Please tick the box so we may contact you."), property: t("Tell us which building or address."),
        contact: kind === "email" ? t("Check the email address.") : t("Check the WhatsApp number (with country code, e.g. +971 50 123 4567)."),
        rate_limited: t("Too many requests from here. Please try again in a few minutes."), unavailable: t("Requests are not open yet."),
      } as Record<string, string>)[j.error ?? ""] ?? t("Something went wrong. Please try again."));
    } catch {
      setState("idle");
      setError(t("Something went wrong. Please try again."));
    }
  }

  if (state === "done") return <p role="status" className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4 text-sm">{kind === "email" ? t("Thank you. We will contact you on the email address you gave.") : t("Thank you. We will contact you on the WhatsApp number you gave.")}</p>;

  const input = "mt-1 min-h-12 w-full rounded-[18px] border border-[rgb(15_39_66/0.25)] bg-white px-4 text-base text-[#0f2742]";
  return (
    <form onSubmit={submit} className="space-y-3">
      {recap.length > 0 && (
        <div className="glass rounded-[24px] p-4">
          <p className="text-sm font-semibold text-[#0f2742]">{property}</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-4">
            {recap.map((r) => (
              <div key={r.label}><dt className="text-[11px] text-[#5b6b80]">{r.label}</dt><dd className="font-semibold tabular-nums text-[#0f2742]">{r.value}</dd></div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-[#5b6b80]">{t("Figures from registered DLD sales and rents. Estimate, not a valuation or financial advice.")}</p>
        </div>
      )}
      <div className="rounded-[24px] bg-[#e0f2fe] p-4 text-sm text-[#0f2742]">
        <p className="font-semibold">{t("What happens next")}</p>
        <p className="mt-1">{BRAND.operator ? t("{op} will contact you once, on the channel you choose, about this property only.", { op: BRAND.operator }) : t("The operator of this site will contact you once, on the channel you choose, about this property only.")} {t("The check compares this building with its recent registered sales and rents. It is free and has no obligation.")}</p>
      </div>
      <label className="block text-sm">{t("Building or address")}
        <input name="property" required minLength={2} maxLength={200} defaultValue={property} className={input} />
      </label>
      <label className="block text-sm">{t("Your name")} <span className="text-[var(--muted)]">({t("optional")})</span>
        <input name="name" maxLength={80} autoComplete="given-name" className={input} />
      </label>
      <fieldset className="text-sm">
        <legend>{t("How should we reach you?")}</legend>
        <div className="mt-1 flex gap-2">
          {(["whatsapp", "email"] as const).map((k) => (
            <label key={k} className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg border px-3 ${kind === k ? "border-[var(--accent)] bg-[var(--grid)] font-medium" : "border-[var(--border)]"}`}>
              <input type="radio" name="kind" className="sr-only" checked={kind === k} onChange={() => setKind(k)} />
              {k === "whatsapp" ? "WhatsApp" : t("Email")}
            </label>
          ))}
        </div>
        <input name="contact" required maxLength={120} type={kind === "email" ? "email" : "tel"} autoComplete={kind === "email" ? "email" : "tel"}
          placeholder={kind === "email" ? "you@example.com" : "+971 50 123 4567"} aria-label={kind === "email" ? t("Email address") : t("WhatsApp number")} className={input} />
      </fieldset>
      <label className="block text-sm">{t("Anything we should know?")} <span className="text-[var(--muted)]">({t("optional")})</span>
        <textarea name="note" maxLength={500} rows={3} className={`${input} py-2`} />
      </label>
      {/* Honeypot: hidden from people, filled in by simple bots. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" required className="mt-1 h-5 w-5 shrink-0" />
        <span>{t(CONSENT)}</span>
      </label>
      {error && <p role="alert" className="text-sm text-[var(--warn)]">{error}</p>}
      <button type="submit" disabled={state === "busy"} className="btn-cta w-full min-h-12 disabled:opacity-100 disabled:brightness-90">
        {state === "busy" ? t("Sending…") : t("Send my request")}
      </button>
    </form>
  );
}
