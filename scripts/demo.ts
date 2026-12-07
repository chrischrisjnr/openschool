/**
 * `npm run demo` — a fresh demo school, frozen on a school morning.
 *
 * Resets the database, seeds Wattle Creek Primary and starts the app with the
 * demo clock set to Monday 23 November 2026, 9:05 am (Melbourne), so the
 * calendar, rolls, excursions and the Colour Run all line up nicely.
 * Override with DEMO_DATE=... if you like.
 */
import { spawn, spawnSync } from "node:child_process";

const env = {
  ...process.env,
  DEMO_DATE: process.env.DEMO_DATE ?? "2026-11-23T09:05:00+11:00",
  DEMO_MODE: "true",
  NEXT_TELEMETRY_DISABLED: "1",
};
const npx = process.platform === "win32" ? "npx.cmd" : "npx";

const seed = spawnSync(npx, ["tsx", "scripts/seed.ts", "--reset"], { stdio: "inherit", env });
if (seed.status !== 0) process.exit(seed.status ?? 1);

const port = process.env.PORT ?? "3000";
const prod = process.argv.includes("--prod");
const args = prod ? ["next", "start", "-p", port] : ["next", "dev", "-p", port];
console.log(`\n🏫 Open Schools demo → http://localhost:${port}\n`);
const app = spawn(npx, args, { stdio: "inherit", env });
app.on("exit", (code) => process.exit(code ?? 0));
