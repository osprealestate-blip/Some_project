import type { BuildingImage } from "@/lib/queries";
import HeroSkyline from "./HeroSkyline";

const SOURCE_LABEL: Record<BuildingImage["source"], string> = {
  own: "Our own photo", wikimedia: "Wikimedia Commons", mapillary: "Mapillary", map: "Map snapshot", developer: "Developer page",
};

/** Report-or-remove link for developer images. NEXT_PUBLIC_IMAGE_REPORT_EMAIL is set in the deployment (never in git);
 *  without it the link points to the "report an image" note on How it works. */
export function reportImageHref(img: Pick<BuildingImage, "url">, name: string): string {
  const email = process.env.NEXT_PUBLIC_IMAGE_REPORT_EMAIL;
  if (!email) return "/how-it-works#report-image";
  return `mailto:${email}?subject=${encodeURIComponent(`Report or remove image: ${name}`)}&body=${encodeURIComponent(img.url)}`;
}

function Credit({ img, name }: { img: BuildingImage; name: string }) {
  if (img.source === "developer") {
    return (
      <figcaption className="mt-1 text-xs text-[var(--muted)]" data-testid="developer-credit">
        Image: {img.author ?? "developer"} (marketing image, may differ from the finished building).{" "}
        Source: {img.source_url ? <a className="link" href={img.source_url} target="_blank" rel="noopener noreferrer">{SOURCE_LABEL.developer}</a> : SOURCE_LABEL.developer}.{" "}
        <a className="link" href={reportImageHref(img, name)}>Report or remove</a>
      </figcaption>
    );
  }
  return (
    <figcaption className="px-2 pb-1 pt-1.5 text-xs text-[#5b6b80]">
      {img.source === "own" ? "Photo: our own." : <>Photo: {img.author ?? "unknown"}{img.licence ? <>, {img.licence_url ? <a className="link" href={img.licence_url} target="_blank" rel="noopener noreferrer">{img.licence}</a> : img.licence}</> : null}.</>}
      {" "}Source: {img.source_url ? <a className="link" href={img.source_url} target="_blank" rel="noopener noreferrer">{SOURCE_LABEL[img.source]}</a> : SOURCE_LABEL[img.source]}.
    </figcaption>
  );
}

/** Building photos with credit and licence under each. Free-licence, our own or map snapshot only (CLAUDE.md). */
export default function BuildingGallery({ images, name }: { images: BuildingImage[]; name: string }) {
  if (images.length === 0) {
    // Honest fallback: most buildings have no free-licence photo, and we never borrow one from a portal.
    return (
      <figure className="mt-4" data-testid="no-photo">
        <div className="relative aspect-[16/7] overflow-hidden rounded-[28px] bg-gradient-to-b from-[#0f2742] via-[#0e5a78] to-[#0e7490] shadow-[inset_0_1px_0_rgb(255_255_255/0.3)]">
          <HeroSkyline className="absolute inset-x-0 bottom-0 h-3/4 w-full text-white/25" />
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#0f2742]/60 to-transparent" />
          <span className="glass-dark absolute start-3 top-3 rounded-full px-3 py-1 text-xs font-semibold">{name}</span>
        </div>
        <figcaption className="mt-1.5 text-xs text-[var(--muted)]">Building illustration, not a photo of this building. We only show photos we may use, with credit.</figcaption>
      </figure>
    );
  }
  const [main, ...rest] = images;
  return (
    <section aria-label={`Photos of ${name}`} className="mt-4">
      <figure className="glass rounded-[28px] p-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- remote free-licence files; no image optimiser configured */}
        <img src={main.url} alt={main.title ?? `${name}`} loading="lazy" decoding="async" className="aspect-video w-full rounded-[22px] object-cover" />
        <Credit img={main} name={name} />
      </figure>
      {rest.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {rest.map((img) => (
            <li key={img.url}>
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt={img.title ?? `${name}`} loading="lazy" decoding="async" className="aspect-video w-full rounded-md border border-[var(--border)] object-cover" />
                <Credit img={img} name={name} />
              </figure>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
