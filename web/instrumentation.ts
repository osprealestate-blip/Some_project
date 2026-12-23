// Runs once when the server starts. The Node-only part lives in its own file so the edge bundle never sees the database driver.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { warmHomeStats } = await import("./instrumentation-node");
    warmHomeStats();
  }
}
