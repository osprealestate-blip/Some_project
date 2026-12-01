import { NextResponse } from "next/server";
import { hasDatabase } from "@/lib/db";
import { masterIndex } from "@/lib/masterQueries";
import { buildingBySlug, buildingServiceCharge, search } from "@/lib/queries";
import { makeQueryCache } from "@/lib/queryCache";
import { buildAnswer, STARTER_CHIPS, type Answer, type BuildingHit, type Ctx } from "@/lib/chat/answer";
import { classify, communitiesIn, normalise, type Intent } from "@/lib/chat/intent";
import { allow } from "@/lib/chat/rateLimit";

export const dynamic = "force-dynamic";

const MAX_Q = 300;
const PER_VISITOR = { perMinute: 8, perDay: 80 };
const cache = makeQueryCache(10 * 60 * 1000, 4);
const index = () => cache.get("index", () => masterIndex());

/** Intents that may be about one building rather than a community. */
const BUILDING_INTENTS = new Set<Intent>(["price", "service_charge", "area_guide", "unknown", "rent", "yield"]);

/** A building named in the question: the first search hit whose name appears in the text (words of 4+ letters), so a loose match is not shown as fact. */
async function findBuilding(q: string): Promise<BuildingHit | null> {
  const hits = await search(q.slice(0, 80)).catch(() => []);
  const text = normalise(q);
  const hit = hits.find((h) => h.kind === "building" && normalise(h.name).trim().length >= 4 && text.includes(normalise(h.name).trim()));
  return hit ? { slug: hit.slug, name: hit.name, community: hit.community, psf: hit.psf } : null;
}

export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const gate = allow(`ip:${ip}`, PER_VISITOR);
  if (!gate.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(gate.retryAfterSec) } });

  let q = "";
  try {
    const body = (await req.json()) as { q?: unknown };
    q = typeof body.q === "string" ? body.q.trim().slice(0, MAX_Q) : "";
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (q.length < 2) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  // Questions with no data need none: visa, fees, rent rules and refusals work even when the database is down.
  if (!hasDatabase()) {
    const intent = classify(q, 0);
    const noData = new Set<Intent>(["golden_visa", "fees_mortgage", "rent_increase", "refuse_personal", "refuse_advice", "refuse_sensitive"]);
    if (noData.has(intent)) return NextResponse.json({ answer: buildAnswer(intent, { rows: [], periodEnd: null, figures: false, communities: [] }) });
    return NextResponse.json({ answer: unavailable() });
  }

  try {
    const idx = await index();
    const communities = communitiesIn(q, idx.rows.map((r) => r.name));
    const intent = classify(q, communities.length);
    const ctx: Ctx = { rows: idx.rows, periodEnd: idx.periodEnd, figures: idx.figures, communities };
    if (communities.length === 0 && BUILDING_INTENTS.has(intent)) {
      ctx.building = await findBuilding(q);
      if (ctx.building && intent === "service_charge") {
        const b = await buildingBySlug(ctx.building.slug);
        ctx.charge = b ? await buildingServiceCharge(b.id) : null;
      }
    }
    const answer = ctx.building && intent === "unknown" ? buildAnswer("area_guide", ctx) : buildAnswer(intent, ctx);
    return NextResponse.json({ answer });
  } catch {
    return NextResponse.json({ answer: unavailable() });
  }
}

function unavailable(): Answer {
  return { intent: "unknown", text: "I can't reach the data right now. The pages still work.", sources: [], links: [{ label: "Browse communities", href: "/communities" }, { label: "Search the map", href: "/map" }], chips: STARTER_CHIPS.slice(0, 3) };
}
