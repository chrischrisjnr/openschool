/** Runs once when the server starts (Next.js instrumentation hook). */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DEMO_DATE) {
    const { installDemoClock } = await import("./lib/demo-clock");
    const now = installDemoClock();
    if (now) console.log(`⏰ Demo clock: pretending it is ${new Date(now).toString()}`);
  }
}
