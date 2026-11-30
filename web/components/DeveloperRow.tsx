import Link from "next/link";
import { day } from "@/lib/format";
import type { BuildingDeveloper } from "@/lib/developerQueries";

/** "Developer" only when DLD names the project's developer; the master developer is always labelled as such. */
export default function DeveloperRow({ info }: { info: BuildingDeveloper }) {
  const { developer, master, linkDate } = info;
  return (
    <p className="mt-1 text-sm text-[var(--muted)]" data-testid="developer-row">
      {developer && <>Developer: <Link className="link" href={`/developer/${developer.slug}`}>{developer.name}</Link></>}
      {developer && master && master !== developer.name && developer.name !== master ? " · " : ""}
      {master && !(developer && developer.name === master) && <>Master developer: {master}</>}
      <span className="block text-xs">
        Source: {developer?.source ?? "DLD Projects file"}{(developer?.date ?? linkDate) ? `, ${day(developer?.date ?? linkDate)}` : ""}.
        {!developer && " Project developer not named in DLD data yet."}
      </span>
    </p>
  );
}
