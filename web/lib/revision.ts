/** "Date revised" note for a project, only when two DLD Projects snapshots with their own dates disagree.
 *  One snapshot, or the same date twice, means no note. We never say why a date moved. */
export type DateRevision = { earlierDate: string; earlierSourceDate: string; direction: "later" | "earlier" };

const day = (d: string) => d.slice(0, 10);

export function dateRevision(
  now: { date: string | null },
  previous: { date: string | null; sourceDate: string } | null,
): DateRevision | null {
  if (!now.date || !previous?.date) return null;
  if (day(now.date) === day(previous.date)) return null;
  return {
    earlierDate: day(previous.date),
    earlierSourceDate: day(previous.sourceDate),
    direction: day(now.date) > day(previous.date) ? "later" : "earlier",
  };
}

/** Whole months from `date` to `today` when the date has passed, else null. */
export function monthsPast(date: string | null, today: Date): number | null {
  if (!date) return null;
  const d = new Date(`${day(date)}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d >= today) return null;
  return (today.getUTCFullYear() - d.getUTCFullYear()) * 12 + today.getUTCMonth() - d.getUTCMonth() - (today.getUTCDate() < d.getUTCDate() ? 1 : 0);
}
