import Link from "next/link";
import { hasDatabase } from "@/lib/db";
import { allDevelopers } from "@/lib/developerQueries";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata({
  title: "Dubai developers",
  description: "Developers named in Dubai Land Department project data, with the buildings and projects linked to each.",
  path: "/developers",
});

export default async function Page() {
  const rows = hasDatabase() ? await allDevelopers() : [];
  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold">Developers</h1>
      <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">Only developers DLD names in its data are listed. Where DLD gives a developer id with no name, the building shows the master developer instead. Source: DLD Projects file.</p>
      {rows.length === 0 ? <p className="mt-6 text-sm text-[var(--muted)]">No developers loaded yet.</p> : (
        <ul className="mt-5 grid gap-2 sm:grid-cols-2">
          {rows.map((d) => <li key={d.slug}><Link className="link" href={`/developer/${d.slug}`}>{d.name}</Link> <span className="text-xs text-[var(--muted)]">{d.buildings} buildings</span></li>)}
        </ul>
      )}
    </main>
  );
}
