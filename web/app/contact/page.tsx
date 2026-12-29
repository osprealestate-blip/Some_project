import Link from "next/link";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Contact", description: "How to ask a question, report a wrong figure or have your details deleted.", path: "/contact" });

export default function Page() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8 text-sm leading-relaxed sm:px-6">
      <h1 className="text-2xl font-semibold">Contact</h1>
      <p className="mt-3">To ask about a property, report a wrong figure or place, or have your details deleted, send the form below. Choose WhatsApp or email for the reply.</p>
      <p className="mt-4"><Link href="/check-my-property" className="inline-flex min-h-11 items-center rounded-full border border-[var(--accent)] px-4 font-semibold">Open the contact form</Link></p>
      <p className="mt-4 text-[var(--muted)]">This site is not a brokerage listing service and is not part of Dubai Land Department. It does not sell or rent property through this page.</p>
      <p className="mt-2"><Link className="link" href="/privacy">Privacy</Link></p>
    </main>
  );
}
