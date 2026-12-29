import { homeStats } from "@/lib/homeStats";

/** Warm the homepage counts as soon as the server starts, so the first visitor after a deploy does not wait for them. */
export function warmHomeStats() {
  void homeStats();
  setTimeout(() => void homeStats(), 30_000); // a second try if the database was still busy at start
}
