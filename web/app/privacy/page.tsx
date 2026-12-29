import Link from "next/link";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Privacy", description: "What this site keeps about visitors, and what it does not.", path: "/privacy" });

const SECTIONS: { title: string; items: string[] }[] = [
  { title: "If you send the contact form", items: [
    "We keep what you type: the property, your WhatsApp number or email, and your first name and note if you give them, with the time you sent it.",
    "It is used only to reply to you. It is not sold.",
    "Your internet address is not saved with your request. It is held briefly in memory to stop repeated automatic submissions.",
    "You can ask for your request to be deleted at any time, using the same form.",
  ] },
  { title: "If you only browse", items: [
    "No account and no login.",
    "Your language and currency choices are kept in cookies. Saved buildings and map settings are kept in your own browser.",
    "Map tiles come from OpenFreeMap, so your browser connects to it and it sees your internet address.",
    "Like any web server, ours may keep short technical logs.",
  ] },
  { title: "The property data", items: [
    "Prices and rents are Dubai Land Department open data. The site shows no owner, tenant or unit-level personal details.",
  ] },
];

export default function Page() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8 text-sm leading-relaxed sm:px-6">
      <h1 className="text-2xl font-semibold">Privacy</h1>
      {SECTIONS.map((s) => (
        <section key={s.title} className="mt-6">
          <h2 className="font-semibold">{s.title}</h2>
          <ul className="mt-2 list-disc space-y-1 ps-5">{s.items.map((i) => <li key={i}>{i}</li>)}</ul>
        </section>
      ))}
      <p className="mt-6"><Link className="link" href="/contact">Contact</Link></p>
    </main>
  );
}
