import Link from "next/link";

type Fig = { label: string; value: string };
type Props = {
  name: string;
  slug: string;
  figures: Fig[];
  confidence: { level: "good" | "limited" | "low"; label: string; detail: string };
  links: { href: string; label: string }[];
  cta: string;
  confidenceLabel: string;
};

/** Sticky glass bar on the building page: the five figures people came for, how sure we are, the next step and the page's sections.
 *  Server-rendered, no script. Sits under the site header while the page scrolls. */
export default function BuildingSummaryBar({ name, slug, figures, confidence, links, cta, confidenceLabel }: Props) {
  const tint = confidence.level === "good" ? "tint-good" : confidence.level === "limited" ? "tint-warn" : "tint-neutral";
  return (
    <div data-summary-bar className="glass sticky top-14 z-30 -mx-2 mt-4 rounded-[24px] px-3 py-2 md:top-[4.5rem] md:px-4 print:hidden">
      <div className="flex items-center gap-3">
        <p className="hidden min-w-0 max-w-[10rem] truncate text-sm font-semibold text-[#0f2742] lg:block">{name}</p>
        <dl className="flex min-w-0 flex-1 gap-3 sm:gap-4 overflow-x-auto py-0.5 [scrollbar-width:none]">
          {figures.map((f) => (
            <div key={f.label} className="shrink-0">
              <dt className="text-[11px] text-[#5b6b80]">{f.label}</dt>
              <dd className="text-[15px] font-semibold leading-tight tabular-nums text-[#0f2742]">{f.value}</dd>
            </div>
          ))}
          <div className="shrink-0">
            <dt className="text-[11px] text-[#5b6b80]">{confidenceLabel}</dt>
            <dd><span title={confidence.detail} className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${tint}`}>{confidence.label}</span></dd>
          </div>
        </dl>
        <Link href={`/check-my-property?building=${encodeURIComponent(slug)}`} className="btn-cta shrink-0 px-3 text-[13px] sm:px-4 sm:text-sm">{cta}</Link>
      </div>
      <nav aria-label="On this page" className="mt-1 flex gap-1 overflow-x-auto border-t border-[rgb(15_39_66/0.08)] pt-1.5 text-[13px] [scrollbar-width:none]">
        {links.map((l) => (
          <a key={l.href} href={l.href} className="inline-flex min-h-9 shrink-0 items-center rounded-full px-3 font-medium text-[#0f2742] hover:bg-[#e0f2fe]">{l.label}</a>
        ))}
      </nav>
    </div>
  );
}
