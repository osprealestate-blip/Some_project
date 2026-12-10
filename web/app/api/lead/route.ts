import { NextResponse } from "next/server";
import { Pool } from "pg";
import { poolConfig } from "@/lib/dbConfig";
import { validateLead } from "@/lib/leads";
import { RateLimiter } from "@/lib/routing";

export const dynamic = "force-dynamic";

const perIp = new RateLimiter(3, 10 * 60_000);   // 3 requests per 10 minutes per address
const overall = new RateLimiter(60, 60 * 60_000); // 60 an hour for the whole site, so a flood cannot fill the table

declare global { var __dpiLeadsPool: Pool | undefined }
// A separate, insert-only login (dpi_leads). The site's normal login is read-only and cannot see this table.
function pool(): Pool {
  return (globalThis.__dpiLeadsPool ??= new Pool({ ...poolConfig(process.env.LEADS_DATABASE_URL ?? "", false), max: 2 }));
}

/** Stores one "check my property" request. Keeps only what the person typed: no IP address, no user agent. */
export async function POST(req: Request) {
  if (!process.env.LEADS_DATABASE_URL) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad_request" }, { status: 400 }); }
  const v = validateLead(body);
  if (!v.ok) return NextResponse.json(v.error === "rejected" ? { ok: true } : { error: v.error }, { status: v.error === "rejected" ? 200 : 400 }); // honeypot looks like success
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!perIp.allow(ip) || !overall.allow("all")) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": "600" } });
  const l = v.lead;
  try {
    await pool().query(
      "insert into leads (property, building_slug, name, contact_kind, contact, note) values ($1,$2,$3,$4,$5,$6)",
      [l.property, l.building_slug, l.name, l.contact_kind, l.contact, l.note],
    );
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
