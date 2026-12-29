import { NextResponse } from "next/server";
import { hasDatabase } from "@/lib/db";
import { parseConditions } from "@/lib/askFilter";
import { matchingBuildings } from "@/lib/askQueries";
import { KIND_LABEL } from "@/lib/buildingKind";
import { nearLabel, NEAR_RADIUS_M, parseFilter, USE_LABEL } from "@/lib/mapFilter";
import { buildingsInMaster, resolveMaster } from "@/lib/masterQueries";
import { buildingsByDeveloper, buildingsByKind, buildingsByUse, buildingsInCommunity, buildingsNear } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Which buildings match a map search: near a kind of place, by developer, or in an area. Slugs only, no personal data. */
export async function GET(req: Request) {
  const f = parseFilter(new URL(req.url).searchParams.get("f"));
  if (!f) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  if (!hasDatabase()) return NextResponse.json({ error: "no_data" }, { status: 503 });
  const headers = { "Cache-Control": "public, s-maxage=3600, max-age=300" };
  try {
    if (f.type === "q") {
      const m = await matchingBuildings(parseConditions(f.value)!);
      // The label is the community's proper name; the browser words the rest from the conditions.
      return NextResponse.json({ label: m.area ?? "", slugs: m.slugs }, { headers });
    }
    if (f.type === "near") {
      const g = await buildingsNear(f.value, NEAR_RADIUS_M[f.value]);
      return NextResponse.json({ label: nearLabel(f.value), slugs: g.slugs, distances: g.distances }, { headers });
    }
    if (f.type === "dev") {
      const g = await buildingsByDeveloper(f.value);
      return NextResponse.json({ label: `Developer: ${f.value}`, slugs: g.slugs }, { headers });
    }
    if (f.type === "use") {
      const g = await buildingsByUse(f.value);
      return NextResponse.json({ label: USE_LABEL[f.value], slugs: g.slugs }, { headers });
    }
    if (f.type === "kind") {
      const g = await buildingsByKind(f.value);
      return NextResponse.json({ label: KIND_LABEL[f.value], slugs: g.slugs }, { headers });
    }
    if (f.type === "master") {
      const name = await resolveMaster(f.value);
      const g = name ? await buildingsInMaster(name) : null;
      return NextResponse.json({ label: g?.name ?? "Community", slugs: g?.slugs ?? [] }, { headers });
    }
    const a = await buildingsInCommunity(f.value);
    return NextResponse.json({ label: a ? a.name : "Area", slugs: a?.slugs ?? [] }, { headers });
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
