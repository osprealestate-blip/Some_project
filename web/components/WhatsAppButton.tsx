import { absoluteUrl } from "@/lib/site";
import { whatsappLink, whatsappNumber } from "@/lib/leads";

/** Click-to-chat on WhatsApp with the building name and page link prefilled. The number comes from
 *  NEXT_PUBLIC_WHATSAPP_NUMBER; without it the button is not shown. It opens WhatsApp only on tap: nothing is sent or tracked from here. */
export default function WhatsAppButton({ name, slug, compact = false }: { name: string; slug: string; compact?: boolean }) {
  const number = whatsappNumber();
  if (!number) return null;
  return (
    <a href={whatsappLink(number, name, absoluteUrl(`/building/${slug}`))} target="_blank" rel="noopener noreferrer"
      className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--accent)] px-4 text-sm font-medium text-[var(--accent)] hover:bg-[var(--grid)] ${compact ? "mt-2 w-full sm:w-auto" : ""}`}>
      {compact ? "Questions? Chat on WhatsApp" : "Ask about this building on WhatsApp"}
    </a>
  );
}
