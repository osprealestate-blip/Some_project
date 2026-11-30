import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasDatabase } from "@/lib/db";
import { developerBySlug } from "@/lib/developerQueries";
import { day } from "@/lib/format";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const d = hasDatabase() ? await developerBySlug(slug) : null;
  return d ? pageMetadata({ title: `${d.name}: buildings and projects`, description: `Buildings and projects in Dubai developed by ${d.name}, from Dubai Land Department data.`, path: `/developer/${d.slug}` }) : { title: "Developer" };
}

export default async function Page({ params }: Params) {
  const { slug } = await params;
  const d = hasDatabase() ? await developerBySlug(slug) : null;
  if (!d) notFound();
  const count = d.projects.reduce((n, p) => n + p.buildings.length, 0);
  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <nav className="text-xs text-[var(--muted)]"><Link className="link" href="/developers">Developers</Link></nav>
      <h1 className="mt-1 text-2xl font-semibold">{d.name}</h1>
      {d.name_ar && d.name_ar !== d.name && <p className="text-sm text-[var(--muted)]" dir="rtl">{d.name_ar}</p>}
      <p className="mt-2 text-sm text-[var(--muted)]">{d.projects.length} projects, {count} buildings on this site. Plain facts only: no score, ranking or verdict.</p>
      <p className="mt-1 text-xs text-[var(--muted)]">Source: {d.source}{d.source_date ? `, ${day(d.source_date)}` : ""}. DLD developer id {d.dld_id}.</p>
      <ul className="mt-5 space-y-4">
        {d.projects.map((p) => (
          <li key={p.name} className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4">
            <div className="font-medium">{p.name}</div>
            <div className="text-xs text-[var(--muted)]">
              {p.status ? `DLD status: ${p.status.replace(/_/g, " ").toLowerCase()}` : ""}
              {p.percent_completed != null ? ` · ${Math.round(p.percent_completed)}% complete per DLD` : ""}
              {p.completion_date ? ` · completion date on file ${day(p.completion_date)}` : ""}
            </div>
            <ul className="mt-2 flex flex-wrap gap-2 text-sm">
              {p.buildings.map((b) => <li key={b.slug}><Link className="link" href={`/building/${b.slug}`}>{b.name}</Link>{b.community ? <span className="text-xs text-[var(--muted)]"> · {b.community}</span> : null}</li>)}
            </ul>
          </li>
        ))}
      </ul>
    </main>
  );
}
