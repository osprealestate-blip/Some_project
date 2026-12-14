import LeadForm from "@/components/LeadForm";
import { buildingBySlug } from "@/lib/queries";
import { hasDatabase } from "@/lib/db";
import { getT } from "@/lib/lang";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata({ title: "Check my property", description: "Tell us the building you own or are considering and we will check it for you. No account needed.", path: "/check-my-property" });

export default async function Page({ searchParams }: { searchParams: Promise<{ building?: string }> }) {
  const { building } = await searchParams;
  const { t } = await getT();
  const b = hasDatabase() && building ? await buildingBySlug(building).catch(() => null) : null;
  return (
    <main className="mx-auto max-w-xl p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t("Check my property")}</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">{t("Own or thinking of buying in a Dubai building? Tell us which one and how to reach you. No account, no sign-in.")}</p>
      <div className="mt-6"><LeadForm property={b?.name_en ?? ""} slug={b?.slug ?? null} /></div>
    </main>
  );
}
