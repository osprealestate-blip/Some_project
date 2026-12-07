import type { BuildingImage } from "@/lib/queries";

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
    <figcaption className="mt-1 text-xs text-[var(--muted)]">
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
      <p className="mt-3 text-xs text-[var(--muted)]" data-testid="no-photo">
        No free-licence photo of this building yet. We only show photos we may use, with credit.
      </p>
    );
  }
  const [main, ...rest] = images;
  return (
    <section aria-label={`Photos of ${name}`} className="mt-4">
      <figure>
        {/* eslint-disable-next-line @next/next/no-img-element -- remote free-licence files; no image optimiser configured */}
        <img src={main.url} alt={main.title ?? `${name}`} loading="lazy" decoding="async" className="aspect-video w-full rounded-lg border border-[var(--border)] object-cover" />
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
