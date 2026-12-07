/**
 * Demo clock — for demos, screenshots and tests only.
 *
 * The demo school's data (term dates, excursions, the Colour Run…) is laid
 * out around a normal school day. Set DEMO_DATE to an ISO timestamp, e.g.
 *
 *   DEMO_DATE=2026-11-23T09:05:00+11:00
 *
 * and the server behaves as if that is "now" (time keeps ticking forward from
 * there). The root layout applies the same shift in the browser so relative
 * times ("5 min ago", "Yesterday") agree on both sides.
 *
 * Never set DEMO_DATE for a real school.
 */

const PATCHED = Symbol.for("openschools.demoClock");

type DateCtor = DateConstructor & { [PATCHED]?: true };

/** Shifts the global Date by `offsetMs`. Idempotent. */
export function shiftClock(offsetMs: number): void {
  const Real = globalThis.Date as DateCtor;
  if (Real[PATCHED] || !offsetMs) return;
  class DemoDate extends Real {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(Real.now() + offsetMs);
      else super(...(args as [string | number | Date]));
    }
    static now() {
      return Real.now() + offsetMs;
    }
  }
  (DemoDate as unknown as DateCtor)[PATCHED] = true;
  globalThis.Date = DemoDate as unknown as DateConstructor;
}

/** Applies DEMO_DATE (if set) to this process. Returns the demo "now", or null. */
export function installDemoClock(): number | null {
  const raw = process.env.DEMO_DATE;
  if (!raw) return null;
  const target = Date.parse(raw);
  if (Number.isNaN(target)) {
    console.warn(`Ignoring invalid DEMO_DATE "${raw}"`);
    return null;
  }
  const g = globalThis as { __openSchoolsDemoOffset?: number };
  g.__openSchoolsDemoOffset ??= target - Date.now();
  shiftClock(g.__openSchoolsDemoOffset);
  return Date.now();
}

/**
 * Inline script for <head>: shifts the browser's clock to match the server's
 * demo time. `serverNow` is the (demo) time the page was rendered.
 */
export function browserClockScript(serverNow: number): string {
  return `(function(){var R=Date,o=${serverNow}-R.now();if(Math.abs(o)<6e4)return;function D(){var a=[].slice.call(arguments);return a.length?new (Function.prototype.bind.apply(R,[null].concat(a)))():new R(R.now()+o)}D.prototype=R.prototype;D.now=function(){return R.now()+o};D.parse=R.parse;D.UTC=R.UTC;window.Date=D})();`;
}
