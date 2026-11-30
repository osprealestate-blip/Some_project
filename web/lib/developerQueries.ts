/** Developers, from the DLD Projects file (developer id) and the DLD Developers register. Company level only.
 *  Every query tolerates migration 0017 not being applied: it returns nothing and the pages show nothing. */
import { query, one } from "./db";
import { MIN_CONFIDENCE } from "./queries";

export const DEVELOPER_SOURCE = "DLD Projects file";

export type BuildingDeveloper = {
  developer: { slug: string; name: string; source: string; date: string | null } | null;
  master: string | null;      // master developer, as filed by DLD
  linkDate: string | null;
};

/** What we can say about who developed the project of a building. Null developer = id not named yet (never guessed). */
export async function buildingDeveloper(projectId: number | null): Promise<BuildingDeveloper | null> {
  if (!projectId) return null;
  try {
    const r = await one<{ slug: string | null; name: string | null; source: string | null; source_date: string | null; master: string | null; link_date: string | null }>(
      `select d.slug, d.name, d.source, d.source_date::text, p.master_developer_name as master, p.developer_link_date::text as link_date
         from projects p left join developers d on d.id = p.developer_id where p.id = $1`, [projectId]);
    if (!r || (!r.slug && !r.master)) return null;
    return { developer: r.slug && r.name ? { slug: r.slug, name: r.name, source: r.source ?? DEVELOPER_SOURCE, date: r.source_date } : null, master: r.master, linkDate: r.link_date };
  } catch { return null; }
}

export type DeveloperRow = { slug: string; name: string; buildings: number };

export async function allDevelopers(): Promise<DeveloperRow[]> {
  try {
    return await query<DeveloperRow>(
      `select d.slug, d.name, count(distinct b.id)::int as buildings
         from developers d join projects p on p.developer_id = d.id join buildings b on b.project_id = p.id
        where d.slug is not null and b.match_confidence >= $1 group by d.slug, d.name order by buildings desc, d.name`, [MIN_CONFIDENCE]);
  } catch { return []; }
}

export type DeveloperPage = {
  slug: string; name: string; name_ar: string | null; source: string; source_date: string | null; dld_id: string;
  projects: { name: string; status: string | null; completion_date: string | null; percent_completed: number | null; buildings: { slug: string; name: string; community: string | null }[] }[];
};

export async function developerBySlug(slug: string): Promise<DeveloperPage | null> {
  try {
    const d = await one<{ id: number; slug: string; name: string; name_ar: string | null; source: string | null; source_date: string | null; dld_id: string }>(
      "select id, slug, name, name_ar, source, source_date::text, dld_id from developers where slug = $1", [slug]);
    if (!d) return null;
    const rows = await query<{ project: string; dld_status: string | null; completion_date: string | null; percent_completed: number | null; slug: string; bname: string; community: string | null }>(
      `select p.name as project, p.dld_status, p.completion_date::text, p.percent_completed::float8 as percent_completed, b.slug, b.name_en as bname,
              coalesce(c.name_common, c.name_official, b.master_community) as community
         from projects p join buildings b on b.project_id = p.id left join communities c on c.id = b.community_id
        where p.developer_id = $1 and b.match_confidence >= $2 order by p.name, b.name_en`, [d.id, MIN_CONFIDENCE]);
    const byProject = new Map<string, DeveloperPage["projects"][number]>();
    for (const r of rows) {
      const p = byProject.get(r.project) ?? { name: r.project, status: r.dld_status, completion_date: r.completion_date, percent_completed: r.percent_completed, buildings: [] };
      p.buildings.push({ slug: r.slug, name: r.bname, community: r.community });
      byProject.set(r.project, p);
    }
    return { slug: d.slug, name: d.name, name_ar: d.name_ar, source: d.source ?? DEVELOPER_SOURCE, source_date: d.source_date, dld_id: d.dld_id, projects: [...byProject.values()] };
  } catch { return null; }
}

export async function developerSlugs(): Promise<string[]> {
  return (await allDevelopers()).map((d) => d.slug);
}
